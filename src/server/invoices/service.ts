import { and, asc, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import {
  activity,
  clients,
  contacts,
  invoiceLines,
  invoices,
  payments,
  projects,
  settings,
  user,
} from '@/db/schema';
import { invoiceTotals, lineAmount } from '@/lib/invoice-math';
import { invoiceNumber } from '@/lib/invoice-number';
import {
  isOverdue,
  statusShown,
  type InvoiceStatusShown,
  type StoredInvoiceStatus,
} from '@/lib/invoice-status';
import { formatMoney, MAX_MONEY_MINOR } from '@/lib/money';
import type { PaymentMethod } from '@/lib/payments';
import { recordActivity } from '@/server/activity/record';
import { assertAdmin } from '@/server/auth/permissions';
import type { Viewer } from '@/server/auth/viewer';
import { NotFoundError, RuleError } from '@/server/result';
import { ensureSettingsRow } from '@/server/settings/row';
import { asId, asPlainText, assertSignedIn, cleanSearch, type Transaction } from '@/server/shared';
import { businessToday } from '@/server/today';
import { paidByInvoice, paidOf } from './paid';
import {
  invoiceSchema,
  paymentSchema,
  refuseField,
  type InvoiceInput,
  type PaymentInput,
} from './schema';

export type { InvoiceInput, PaymentInput } from './schema';

// Invoices and their payments. Admins only: everyone else is refused here,
// whatever page or action asked.

const CHOOSE_CLIENT = 'Choose a client.';
const CHOOSE_PROJECT = 'Choose a project of this client.';
const DUE_BEFORE_ISSUE = 'The due date cannot be before the issue date.';
const DATE_STAYS_IN_YEAR = (number: string, year: string) =>
  `Its number, ${number}, carries ${year}, so its date stays in ${year}. ` +
  'To date it in another year, void it and make a new invoice.';
const DISCOUNT_TOO_BIG = 'The discount cannot be more than the subtotal.';
const TOO_MUCH = 'This invoice comes to more than the CRM can hold.';
const IS_VOID = 'This invoice is void.';
const HAS_PAYMENTS = 'This invoice has payments, so only its notes can change.';
const ONLY_DRAFT_DELETED = 'Only a draft can be deleted. Void a sent invoice instead.';
const NOTHING_TO_SEND = 'Add a line with an amount before sending it.';
const SEND_FIRST = 'Mark the invoice as sent before recording a payment.';
const VOID_SENT_ONLY = 'Delete a draft instead: only a sent invoice can be voided.';
const VOID_UNPAID_ONLY = 'Delete its payments first: only an invoice with no payments can be voided.';

export type InvoiceLine = {
  id: string;
  description: string;
  /** In thousandths: 1.5 is 1500. */
  quantity: number;
  unitPrice: number;
  amount: number;
};

export type InvoicePayment = {
  id: string;
  date: string;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  note: string | null;
  createdByName: string;
};

export type InvoiceDetail = {
  id: string;
  /** Given when it is first marked as sent. */
  number: string | null;
  status: StoredInvoiceStatus;
  statusShown: InvoiceStatusShown;
  clientId: string;
  clientName: string;
  clientAddress: string | null;
  /** The client's main contact, if it has one. */
  contact: { name: string; email: string | null; phone: string | null } | null;
  projectId: string | null;
  projectName: string | null;
  issueDate: string;
  dueDate: string;
  subtotal: number;
  discount: number;
  /** In hundredths of a percent: 750 is 7.5 %. */
  taxRate: number;
  tax: number;
  total: number;
  paid: number;
  balance: number;
  notes: string | null;
  sentAt: Date | null;
  voidedAt: Date | null;
  lines: InvoiceLine[];
  payments: InvoicePayment[];
};

export type InvoiceSummary = {
  id: string;
  number: string | null;
  status: StoredInvoiceStatus;
  statusShown: InvoiceStatusShown;
  overdue: boolean;
  clientId: string;
  clientName: string;
  projectId: string | null;
  projectName: string | null;
  issueDate: string;
  dueDate: string;
  total: number;
  paid: number;
  balance: number;
};

/** What the list can show: one status, the overdue ones, or the unpaid ones (still owed). */
export type InvoiceListStatus = InvoiceStatusShown | 'overdue' | 'unpaid';

export type InvoiceFilter = {
  status?: InvoiceListStatus;
  clientId?: string;
  projectId?: string;
  search?: string;
};

function assertMayHandleMoney(viewer: Viewer): void {
  assertSignedIn(viewer);
  assertAdmin(viewer);
}

/** An id chosen in a form, refused under its field when it is not one. */
function chosenId(value: string, field: string, message: string): string {
  try {
    return asId(value.trim());
  } catch {
    return refuseField(field, message);
  }
}

/** The stored totals for these lines, refused when they cannot be kept. */
function checkedTotals(lines: readonly { quantity: number; unitPrice: number }[], discount: number, taxRate: number) {
  const subtotal = lines.reduce((sum, line) => sum + lineAmount(line.quantity, line.unitPrice), 0);
  if (subtotal > MAX_MONEY_MINOR) throw new RuleError(TOO_MUCH);
  if (discount > subtotal) refuseField('discount', DISCOUNT_TOO_BIG);
  const totals = invoiceTotals(lines, discount, taxRate);
  if (totals.total > MAX_MONEY_MINOR) throw new RuleError(TOO_MUCH);
  return totals;
}

/**
 * The client, held so that it cannot be deleted while its invoice is being
 * written (a delete waits, then finds the invoice and refuses).
 */
async function holdClient(tx: Transaction, clientId: string): Promise<{ name: string }> {
  const [client] = await tx
    .select({ name: clients.name })
    .from(clients)
    .where(eq(clients.id, clientId))
    .for('share');
  if (!client) refuseField('clientId', CHOOSE_CLIENT);
  return client;
}

async function assertProjectOfClient(tx: Transaction, projectId: string, clientId: string) {
  const [project] = await tx
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.clientId, clientId)))
    .for('share');
  if (!project) refuseField('projectId', CHOOSE_PROJECT);
}

async function lockInvoice(tx: Transaction, invoiceId: string) {
  const [current] = await tx
    .select({
      status: invoices.status,
      number: invoices.number,
      clientId: invoices.clientId,
      projectId: invoices.projectId,
      issueDate: invoices.issueDate,
      dueDate: invoices.dueDate,
      subtotal: invoices.subtotal,
      discount: invoices.discount,
      taxRate: invoices.taxRate,
      total: invoices.total,
      notes: invoices.notes,
    })
    .from(invoices)
    .where(eq(invoices.id, invoiceId))
    .for('update');
  if (!current) throw new NotFoundError();
  return current;
}

async function writeLines(
  tx: Transaction,
  invoiceId: string,
  lines: readonly { description: string; quantity: number; unitPrice: number }[],
): Promise<void> {
  if (lines.length === 0) return;
  await tx.insert(invoiceLines).values(
    lines.map((line, position) => ({
      invoiceId,
      position,
      description: line.description,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      amount: lineAmount(line.quantity, line.unitPrice),
    })),
  );
}

/** A new draft, with its lines and its totals worked out. */
export async function createInvoice(
  viewer: Viewer,
  input: InvoiceInput,
): Promise<{ id: string }> {
  assertMayHandleMoney(viewer);
  const invoice = invoiceSchema.parse(input);
  const clientId = chosenId(invoice.clientId, 'clientId', CHOOSE_CLIENT);
  const projectId = invoice.projectId
    ? chosenId(invoice.projectId, 'projectId', CHOOSE_PROJECT)
    : null;
  if (invoice.dueDate < invoice.issueDate) refuseField('dueDate', DUE_BEFORE_ISSUE);
  const totals = checkedTotals(invoice.lines, invoice.discount ?? 0, invoice.taxRate ?? 0);

  return db.transaction(async (tx) => {
    const client = await holdClient(tx, clientId);
    if (projectId) await assertProjectOfClient(tx, projectId, clientId);

    const [created] = await tx
      .insert(invoices)
      .values({
        clientId,
        projectId,
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        taxRate: invoice.taxRate ?? 0,
        notes: invoice.notes ?? null,
        ...totals,
        createdById: viewer.id,
      })
      .returning({ id: invoices.id });
    await writeLines(tx, created.id, invoice.lines);

    await recordActivity(tx, {
      kind: 'invoice_created',
      actorId: viewer.id,
      clientId,
      projectId,
      invoiceId: created.id,
      detail: { client: client.name },
    });
    return created;
  });
}

/**
 * Changes what is given and leaves the rest. A draft changes freely; a sent
 * invoice only while it has no payments, then only its notes; a void one never.
 */
export async function updateInvoice(
  viewer: Viewer,
  id: string,
  input: Partial<InvoiceInput>,
): Promise<void> {
  assertMayHandleMoney(viewer);
  const invoiceId = asId(id);
  const changes = invoiceSchema.partial().parse(input);

  await db.transaction(async (tx) => {
    const current = await lockInvoice(tx, invoiceId);
    if (current.status === 'void') throw new RuleError(IS_VOID);
    const changing = Object.entries(changes).filter(([, value]) => value !== undefined);
    if (
      current.status === 'sent' &&
      changing.some(([field]) => field !== 'notes') &&
      (await paidOf(tx, invoiceId)) > 0
    ) {
      throw new RuleError(HAS_PAYMENTS);
    }

    const clientId =
      changes.clientId === undefined
        ? current.clientId
        : chosenId(changes.clientId, 'clientId', CHOOSE_CLIENT);
    const projectId =
      changes.projectId === undefined
        ? current.projectId
        : changes.projectId && chosenId(changes.projectId, 'projectId', CHOOSE_PROJECT);
    const issueDate = changes.issueDate ?? current.issueDate;
    const dueDate = changes.dueDate ?? current.dueDate;
    // A sent invoice's number carries the year it was dated in (see
    // invoiceNumber), and a number never changes: the date stays in that year.
    const year = current.issueDate.slice(0, 4);
    if (current.status === 'sent' && current.number && issueDate.slice(0, 4) !== year) {
      refuseField('issueDate', DATE_STAYS_IN_YEAR(current.number, year));
    }
    if (dueDate < issueDate) refuseField('dueDate', DUE_BEFORE_ISSUE);

    const clientMoves = clientId !== current.clientId;
    if (clientMoves) await holdClient(tx, clientId);
    if (projectId && (clientMoves || projectId !== current.projectId)) {
      await assertProjectOfClient(tx, projectId, clientId);
    }

    const lines =
      changes.lines ??
      (await tx
        .select({ quantity: invoiceLines.quantity, unitPrice: invoiceLines.unitPrice })
        .from(invoiceLines)
        .where(eq(invoiceLines.invoiceId, invoiceId)));
    const taxRate = changes.taxRate ?? current.taxRate;
    const totals = checkedTotals(lines, changes.discount ?? current.discount, taxRate);

    await tx
      .update(invoices)
      .set({
        clientId,
        projectId,
        issueDate,
        dueDate,
        taxRate,
        ...totals,
        ...(changes.notes !== undefined && { notes: changes.notes }),
        updatedAt: new Date(),
      })
      .where(eq(invoices.id, invoiceId));
    if (changes.lines) {
      await tx.delete(invoiceLines).where(eq(invoiceLines.invoiceId, invoiceId));
      await writeLines(tx, invoiceId, changes.lines);
    }
    // Its timeline lines follow it to its new client or project.
    if (clientMoves || projectId !== current.projectId) {
      await tx
        .update(activity)
        .set({ clientId, projectId })
        .where(eq(activity.invoiceId, invoiceId));
    }
  });
}

/** Deletes a draft, its lines and its timeline lines. Anything sent is voided instead. */
export async function deleteInvoice(viewer: Viewer, id: string): Promise<void> {
  assertMayHandleMoney(viewer);
  const invoiceId = asId(id);
  await db.transaction(async (tx) => {
    const current = await lockInvoice(tx, invoiceId);
    if (current.status !== 'draft') throw new RuleError(ONLY_DRAFT_DELETED);
    await tx.delete(invoices).where(eq(invoices.id, invoiceId));
  });
}

/**
 * Marks a draft as sent and gives it its number: the prefix and the next
 * count from Settings, with the year it is dated (see invoiceNumber). The
 * count moves on by one and keeps going from year to year. Settings is held
 * meanwhile, so two invoices sent at the same moment take two counts one
 * after the other. Sent already: its number.
 */
export async function markInvoiceSent(viewer: Viewer, id: string): Promise<{ number: string }> {
  assertMayHandleMoney(viewer);
  const invoiceId = asId(id);

  return db.transaction(async (tx) => {
    const current = await lockInvoice(tx, invoiceId);
    if (current.status === 'void') throw new RuleError(IS_VOID);
    if (current.status === 'sent' && current.number) return { number: current.number };
    if (current.subtotal <= 0) throw new RuleError(NOTHING_TO_SEND);

    await ensureSettingsRow(tx);
    const [numbering] = await tx
      .select({ prefix: settings.invoicePrefix, next: settings.nextInvoiceNumber })
      .from(settings)
      .where(eq(settings.id, 1))
      .for('update');
    const number = invoiceNumber(numbering.prefix, current.issueDate, numbering.next);

    await tx
      .update(settings)
      .set({ nextInvoiceNumber: numbering.next + 1 })
      .where(eq(settings.id, 1));
    const now = new Date();
    await tx
      .update(invoices)
      .set({ status: 'sent', number, sequence: numbering.next, sentAt: now, updatedAt: now })
      .where(eq(invoices.id, invoiceId));

    await recordActivity(tx, {
      kind: 'invoice_sent',
      actorId: viewer.id,
      clientId: current.clientId,
      projectId: current.projectId,
      invoiceId,
      detail: { number },
    });
    return { number };
  });
}

/** Voids a sent invoice with no payments. Its number stays taken; nothing changes it again. */
export async function voidInvoice(viewer: Viewer, id: string): Promise<void> {
  assertMayHandleMoney(viewer);
  const invoiceId = asId(id);

  await db.transaction(async (tx) => {
    const current = await lockInvoice(tx, invoiceId);
    if (current.status === 'void') throw new RuleError(IS_VOID);
    if (current.status === 'draft') throw new RuleError(VOID_SENT_ONLY);
    if ((await paidOf(tx, invoiceId)) > 0) throw new RuleError(VOID_UNPAID_ONLY);

    const now = new Date();
    await tx
      .update(invoices)
      .set({ status: 'void', voidedAt: now, updatedAt: now })
      .where(eq(invoices.id, invoiceId));
    await recordActivity(tx, {
      kind: 'invoice_voided',
      actorId: viewer.id,
      clientId: current.clientId,
      projectId: current.projectId,
      invoiceId,
      detail: { number: current.number },
    });
  });
}

/**
 * Records a payment on a sent invoice. The invoice is held while its payments
 * are added up, so two payments at once can never pay more than its total.
 */
export async function recordPayment(
  viewer: Viewer,
  id: string,
  input: PaymentInput,
): Promise<{ id: string }> {
  assertMayHandleMoney(viewer);
  const invoiceId = asId(id);
  const payment = paymentSchema.parse(input);
  if (payment.date > (await businessToday())) {
    refuseField('date', 'A payment cannot be dated in the future.');
  }

  return db.transaction(async (tx) => {
    const current = await lockInvoice(tx, invoiceId);
    if (current.status === 'void') throw new RuleError(IS_VOID);
    if (current.status === 'draft') throw new RuleError(SEND_FIRST);
    const balance = current.total - (await paidOf(tx, invoiceId));
    if (payment.amount > balance) {
      refuseField('amount', `This is more than the balance due (${formatMoney(balance)}).`);
    }

    const [created] = await tx
      .insert(payments)
      .values({
        invoiceId,
        date: payment.date,
        amount: payment.amount,
        method: payment.method,
        reference: payment.reference ?? null,
        note: payment.note ?? null,
        createdById: viewer.id,
      })
      .returning({ id: payments.id });
    await recordActivity(tx, {
      kind: 'payment_recorded',
      actorId: viewer.id,
      clientId: current.clientId,
      projectId: current.projectId,
      invoiceId,
      detail: { number: current.number },
    });
    return created;
  });
}

/** Deletes a payment (one recorded wrongly is deleted and recorded again). */
export async function deletePayment(viewer: Viewer, id: string): Promise<void> {
  assertMayHandleMoney(viewer);
  const paymentId = asId(id);

  await db.transaction(async (tx) => {
    const [found] = await tx
      .select({ invoiceId: payments.invoiceId })
      .from(payments)
      .where(eq(payments.id, paymentId));
    if (!found) throw new NotFoundError();
    // The invoice first, as everything else that changes its payments does.
    const current = await lockInvoice(tx, found.invoiceId);
    const deleted = await tx
      .delete(payments)
      .where(eq(payments.id, paymentId))
      .returning({ id: payments.id });
    if (deleted.length === 0) throw new NotFoundError();

    await recordActivity(tx, {
      kind: 'payment_deleted',
      actorId: viewer.id,
      clientId: current.clientId,
      projectId: current.projectId,
      invoiceId: found.invoiceId,
      detail: { number: current.number },
    });
  });
}

/** One invoice with its lines and payments. */
export async function getInvoice(viewer: Viewer, id: string): Promise<InvoiceDetail> {
  assertMayHandleMoney(viewer);
  const invoiceId = asId(id);
  const paid = paidByInvoice();

  const [row] = await db
    .select({
      id: invoices.id,
      number: invoices.number,
      status: invoices.status,
      clientId: invoices.clientId,
      clientName: clients.name,
      clientAddress: clients.address,
      projectId: invoices.projectId,
      projectName: projects.name,
      issueDate: invoices.issueDate,
      dueDate: invoices.dueDate,
      subtotal: invoices.subtotal,
      discount: invoices.discount,
      taxRate: invoices.taxRate,
      tax: invoices.tax,
      total: invoices.total,
      paid: paid.amount,
      notes: invoices.notes,
      sentAt: invoices.sentAt,
      voidedAt: invoices.voidedAt,
    })
    .from(invoices)
    .innerJoin(clients, eq(clients.id, invoices.clientId))
    .leftJoin(projects, eq(projects.id, invoices.projectId))
    .leftJoin(paid.table, eq(paid.table.invoiceId, invoices.id))
    .where(eq(invoices.id, invoiceId));
  if (!row) throw new NotFoundError();

  const [lines, paymentRows, [contact]] = await Promise.all([
    db
      .select({
        id: invoiceLines.id,
        description: invoiceLines.description,
        quantity: invoiceLines.quantity,
        unitPrice: invoiceLines.unitPrice,
        amount: invoiceLines.amount,
      })
      .from(invoiceLines)
      .where(eq(invoiceLines.invoiceId, invoiceId))
      .orderBy(asc(invoiceLines.position)),
    db
      .select({
        id: payments.id,
        date: payments.date,
        amount: payments.amount,
        method: payments.method,
        reference: payments.reference,
        note: payments.note,
        createdByName: user.name,
      })
      .from(payments)
      .innerJoin(user, eq(user.id, payments.createdById))
      .where(eq(payments.invoiceId, invoiceId))
      .orderBy(asc(payments.date), asc(payments.createdAt)),
    db
      .select({ name: contacts.name, email: contacts.email, phone: contacts.phone })
      .from(contacts)
      .where(and(eq(contacts.clientId, row.clientId), eq(contacts.isPrimary, true)))
      .limit(1),
  ]);

  return {
    ...row,
    statusShown: statusShown(row),
    balance: row.total - row.paid,
    contact: contact ?? null,
    lines,
    payments: paymentRows,
  };
}

/** The invoices that match, drafts first, then the newest numbers. */
export async function listInvoices(
  viewer: Viewer,
  filter: InvoiceFilter,
  today: string,
): Promise<InvoiceSummary[]> {
  assertMayHandleMoney(viewer);
  const paid = paidByInvoice();
  const conditions: SQL[] = [];

  const search = cleanSearch(filter.search);
  if (search) {
    const pattern = `%${asPlainText(search)}%`;
    conditions.push(or(ilike(invoices.number, pattern), ilike(clients.name, pattern))!);
  }
  if (filter.clientId !== undefined) conditions.push(eq(invoices.clientId, asId(filter.clientId)));
  if (filter.projectId !== undefined) {
    conditions.push(eq(invoices.projectId, asId(filter.projectId)));
  }
  const status = filter.status && statusCondition(filter.status, paid.amount, today);
  if (status) conditions.push(status);

  const rows = await db
    .select({
      id: invoices.id,
      number: invoices.number,
      status: invoices.status,
      clientId: invoices.clientId,
      clientName: clients.name,
      projectId: invoices.projectId,
      projectName: projects.name,
      issueDate: invoices.issueDate,
      dueDate: invoices.dueDate,
      total: invoices.total,
      paid: paid.amount,
    })
    .from(invoices)
    .innerJoin(clients, eq(clients.id, invoices.clientId))
    .leftJoin(projects, eq(projects.id, invoices.projectId))
    .leftJoin(paid.table, eq(paid.table.invoiceId, invoices.id))
    .where(and(...conditions))
    // Drafts have no number yet, and come first.
    .orderBy(sql`${invoices.sequence} desc nulls first`, desc(invoices.createdAt));

  return rows.map((row) => ({
    ...row,
    statusShown: statusShown(row),
    overdue: isOverdue(row, today),
    balance: row.total - row.paid,
  }));
}

function statusCondition(status: InvoiceListStatus, paid: SQL, today: string): SQL | undefined {
  const sent = eq(invoices.status, 'sent');
  switch (status) {
    case 'draft':
    case 'void':
      return eq(invoices.status, status);
    case 'sent':
      return and(sent, sql`${paid} = 0`);
    case 'partly_paid':
      return and(sent, sql`${paid} > 0 and ${paid} < ${invoices.total}`);
    case 'paid':
      return and(sent, sql`${paid} > 0 and ${paid} >= ${invoices.total}`);
    case 'overdue':
      return and(sent, sql`${paid} < ${invoices.total} and ${invoices.dueDate} < ${today}`);
    case 'unpaid':
      return and(sent, sql`${paid} < ${invoices.total}`);
  }
}
