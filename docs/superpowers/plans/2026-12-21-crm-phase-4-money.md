# Rapid Tech CRM — Phase 4: Money Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Settings (business details, logo, currency, invoice numbering, tax, payment instructions, time zone), invoices with line items, numbering on first send, payments, voiding, a server-made PDF, money totals for admins on Home, the client and the project, and proof that no money reaches a member by any route.

**Architecture:** A one-row `settings` table and three money tables (`invoices`, `invoice_lines`, `payments`). An invoice stores its own subtotal, tax and total, recomputed in the same transaction by one pure function whenever its lines change; what was paid is always summed from its payments, so Partly paid and Paid are never set by hand. The settings row is locked while a number is taken, so two sends never share a number. Every invoice and settings service refuses anyone but an admin (`ForbiddenError`); pages use `requireAdmin` (a member gets not-found), and the timeline leaves money lines out for members in SQL.

**Tech Stack:** As Phase 3, plus `@react-pdf/renderer` (on Next.js's built-in server-external list) for the PDF.

**Spec:** `docs/superpowers/specs/2026-12-20-rapid-tech-crm-design.md` — sections 5, 6, 7.1 (menu), 7.3 (Home: Money), 7.6 and 7.7 (client and project: totals, Invoices tab), 7.11, 7.13, 7.14, 7.15 (Settings), 8 rules 1–5 and 7, 14 calls 4, 10, 12, 13.

## Global Constraints

- Money is admin-only everywhere: no invoice, payment, money total, currency-bearing amount or money timeline line reaches a member — not in a page, a data response, an action's answer, search, the PDF address, or hidden by styling. Members get not-found on every `/invoices` and `/settings` address.
- Amounts are whole numbers of the smallest unit (`bigint`, two decimal places, at most `MAX_MONEY_MINOR`). One currency for the business, from Settings.
- An invoice's number is given when it is first marked as Sent: `prefix + the next number padded to 4 digits` (INV-0001), taken from Settings, which then moves on by one. A number is never reused or changed, voided invoices included; two invoices sent at the same moment never share one.
- Status: Draft → Sent → Partly paid → Paid; Sent, Partly paid and Paid are worked out from the payments, never set by hand. Overdue is shown when the due date has passed and a balance remains. Void is final.
- Editing: a Draft is edited freely or deleted; a Sent invoice is edited while it has no payments, then only its notes; a Sent invoice is never deleted, only voided, and only with no payments. A payment is never edited: an admin deletes it and records it again. A payment never takes the paid amount past the total.
- Totals: invoiced = totals of Sent, Partly paid and Paid invoices; paid = their payments; outstanding = invoiced − paid; overdue = the balance of those past due; received this month = payments dated this month. Drafts and void invoices count toward none.
- Dates are plain `YYYY-MM-DD`; today and this month use the business time zone: Settings' zone, else `BUSINESS_TIME_ZONE`, else the machine's.
- A client with projects or invoices cannot be deleted. Deleting a project keeps its invoices, unlinked from it.
- Conventions as before: services own the rules and take the `Viewer` first; actions are thin (`requireViewer` → `runAction` → `redrawApp`); `src/server` imports nothing from `next/*` except actions, viewer and redraw; every page and action checks first; every session-reading page has `loading.tsx`; zod schemas without `.default()`; lines wrapped by hand at 100 columns; commits with explicit file lists; browser tests find things by role.

## Review Focus

1. Two invoices marked as Sent at the same moment get two different, consecutive numbers, and Settings' next number moves on by exactly two. → Task 4, `two invoices sent at the same moment get consecutive numbers`.
2. Two payments recorded at the same moment that each fit the balance but together exceed it: one is kept, the other is refused with the balance due. → Task 4, `two payments at once never pay past the total`.
3. Setting Settings' next number to one already given (or lower) is refused, so no number is reused. → Task 4, `the next number cannot go back to one already used`.
4. Rounding and odd amounts: a quantity of 1.5 at 0.99, tax of 7.5 %, a discount equal to the subtotal (allowed) or above it (refused), the largest total the CRM holds. Totals are exact and the same on the screen, in the totals and in the PDF model. → Task 3, `invoiceTotals` cases; Task 7, `the PDF model uses the stored totals`.
5. A member reaches no money by any route: `/invoices…`, the PDF address, `/settings`, search by number, Home, the client and project pages, the timeline, action answers. → Task 8, both sweeps.

---

### Task 1: Settings: the table, the service, and today from Settings

**Files:**
- Create: `src/db/schema/settings.ts` (export from `src/db/schema/index.ts`); migration from `pnpm db:generate`, applied to crm_dev with `pnpm db:migrate`
- Create: `src/server/settings/schema.ts`, `src/server/settings/service.ts`, `src/server/settings/forms.ts`, `src/server/settings/actions.ts`, `src/lib/currency.ts`
- Modify: `src/server/today.ts`, every page that calls `businessTimeZone()` or `businessToday()`, `e2e/helpers.ts` (`e2eToday`)
- Test: `tests/settings/service.test.ts`, `tests/settings/forms.test.ts`, `tests/lib/currency.test.ts`, the existing today test

**Interfaces:**
- Produces: table `settings` — one row (`id smallint primary key`, check `id = 1`): `businessName text not null`, `address`, `phone`, `email`, `taxNumber`, `currencyCode`, `currencySymbol`, `invoicePrefix text not null`, `nextInvoiceNumber integer not null` (check ≥ 1), `defaultTaxRate integer not null` (basis points, 0–10000), `paymentInstructions`, `timeZone`, `logo bytea`, `logoType text`, `updatedAt`. Defaults: `'Rapid Tech'`, prefix `'INV-'`, next `1`, tax `0`, everything else null.
- Produces: `getSettings(viewer): Promise<BusinessSettings>` (admin; the row without the logo bytes, plus `hasLogo`), `updateSettings(viewer, input: SettingsInput): Promise<void>` (admin; only the fields sent), `setLogo(viewer, file: { type: string; bytes: Uint8Array }): Promise<void>`, `removeLogo(viewer)`, `readLogo(viewer): Promise<{ type: string; bytes: Uint8Array } | null>` (admin).
- Produces: `businessTimeZone(): Promise<string>`, `businessToday(now?: Date): Promise<string>`, `defaultTimeZone(): string` (the environment's or the machine's) in `src/server/today.ts`.
- Produces: `formatAmount(minor: number, currency: { code: string | null; symbol: string | null }): string` in `src/lib/currency.ts` — `৳1,500.00` with a symbol, `BDT 1,500.00` with only a code, `1,500.00` with neither.

- [ ] **Step 1: Write the failing tests.** Service: `a member can neither read nor change the settings` (ForbiddenError on all five), `the first read creates the row with its defaults`, `saving changes only the fields sent`, `values that are not allowed are refused under their field` (currency code `'TAKA'` → `currencyCode` 'Enter a 3-letter currency code, like USD.'; tax `'101'` → `defaultTaxRate` 'Enter a tax percentage from 0 to 100, like 5 or 7.5.'; next number `'0'` → `nextInvoiceNumber` 'Enter a whole number of 1 or more.'; time zone `'Mars/Base'` → `timeZone` 'Choose a time zone from the list.'; prefix longer than 10 → `invoicePrefix`), `a logo must be a PNG or JPEG of 500 KB or less` (a GIF's bytes and a 600 KB PNG refused with 'Choose a PNG or JPEG image of 500 KB or less.'; the type is read from the bytes, not the name). Today: `today follows the Settings time zone when one is set` (`2026-12-21T20:00Z` is `2026-12-22` in `Asia/Dhaka` and `2026-12-21` in `America/New_York`). Currency: the three shapes above. Forms: `settingsFromForm` sends only the fields present.
- [ ] **Step 2: Run** `pnpm vitest run tests/settings tests/lib/currency.test.ts` — Expected: FAIL (modules missing).
- [ ] **Step 3: Implement.** Schema text rules: `businessName` requiredText(200, 'Enter the business name.'); `address` optionalText(500); `phone` optionalText(50); `email` optionalEmail(); `taxNumber` optionalText(100); `currencyCode` trimmed and upper-cased, blank → null, `/^[A-Z]{3}$/`; `currencySymbol` optionalText(5); `invoicePrefix` trimmed, ≤ 10; `nextInvoiceNumber` text of digits 1–999999; `defaultTaxRate` a percentage text with up to two decimals → basis points; `paymentInstructions` optionalText(2000); `timeZone` blank → null, else one of `Intl.supportedValuesOf('timeZone')`. `getSettings`/`today.ts` create the row with `insert … on conflict do nothing`. `businessTimeZone()` reads only the `timeZone` column, memoised per request with React `cache`, and falls back to `defaultTimeZone()`. Every page that read the time zone or today awaits them; `e2eToday()` becomes `todayIn(defaultTimeZone())` (the browser tests never set a Settings zone).
- [ ] **Step 4: Run** the tests, `pnpm typecheck`, `pnpm lint`, `pnpm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: settings: business details, currency, numbering and time zone`.

### Task 2: The Settings screen

**Files:**
- Create: `src/app/(app)/settings/page.tsx`, `loading.tsx`, `settings-form.tsx`, `logo-card.tsx`, `src/app/(app)/settings/logo/route.ts`
- Modify: `src/components/shell/menu.ts` (Admin: Team, Settings)
- Test: `e2e/settings.spec.ts`, `tests/shell/menu.test.ts`, `e2e/shell.spec.ts`

**Interfaces:**
- Consumes: Task 1's service and actions: `updateSettingsAction(form)`, `setLogoAction(form)` (field `logo`), `removeLogoAction()`.
- Produces: `/settings` (admin; member → not-found) with cards Business (name, address, phone, email, tax or registration number), Money (currency code, currency symbol, default tax %), Invoices (prefix, next number, payment instructions), Time zone (a select of every zone, first option `Default: <zone>`), Logo (preview, Upload, Remove). `/settings/logo` returns the logo to an admin (`Cache-Control: private, no-store`), 404 to anyone else or when there is none.

- [ ] **Step 1: Write the failing tests.** Menu: the admin's Admin section is Team, Settings; a member has none. Browser: `an admin keeps the business details, currency and numbering` (fill, Save, `Saved.`, reload keeps them), `a refused value is explained under its field` (next number 0), `a logo is shown once uploaded and can be removed` (upload `e2e/files/logo.png`, preview `img` named 'Business logo'; Remove → 'No logo yet.'), `a member gets not-found at /settings and /settings/logo`.
- [ ] **Step 2: Run** `pnpm vitest run tests/shell` and `pnpm exec playwright test e2e/settings.spec.ts e2e/shell.spec.ts --project=desktop` — Expected: FAIL.
- [ ] **Step 3: Implement.** One form for the text fields with `useChangedFields` (only changed fields are sent); the logo is its own small form (a 500 KB file stays under the Server Actions body limit — check `serverActions.bodySizeLimit` in the docs and raise it only if needed).
- [ ] **Step 4: Run** the same — Expected: PASS; `pnpm test`.
- [ ] **Step 5: Commit** `feat: the Settings screen`.

### Task 3: Invoices: tables, totals and drafts

**Files:**
- Create: `src/db/schema/money.ts`; modify `src/db/schema/work.ts` (activity kinds `invoice_created`, `invoice_sent`, `invoice_voided`, `payment_recorded`, `payment_deleted`; `activity.invoiceId` → invoices, on delete cascade); migration
- Create: `src/lib/invoice-math.ts`, `src/lib/invoice-status.ts`, `src/server/invoices/schema.ts`, `service.ts`, `forms.ts`, `actions.ts`
- Modify: `src/server/activity/record.ts`, `service.ts` (members never get money kinds — in the SQL), `src/lib/activity-text.ts`, `src/server/clients/service.ts` (the delete rule)
- Test: `tests/lib/invoice-math.test.ts`, `tests/lib/invoice-status.test.ts`, `tests/invoices/drafts.test.ts`, `tests/invoices/forms.test.ts`, `tests/activity/*`

**Interfaces:**
- Produces: `invoices` (`id`, `number text unique`, `sequence integer unique` — both null until sent, `clientId` → clients **on delete restrict**, `projectId` → projects on delete set null, `status invoice_status ('draft','sent','void')`, `issueDate date`, `dueDate date` (check ≥ issue), `subtotal`, `discount`, `taxRate` (basis points), `tax`, `total` (all `bigint` minor except the rate), `notes`, `sentAt`, `voidedAt`, `createdById`, `createdAt`, `updatedAt`); `invoice_lines` (`id`, `invoiceId` on delete cascade, `position`, `description`, `quantity` integer thousandths, `unitPrice`, `amount`); `payments` (`id`, `invoiceId` **on delete restrict**, `date`, `amount` (check > 0), `method payment_method ('cash','bank_transfer','card','mobile_payment','other')`, `reference`, `note`, `createdById`, `createdAt`).
- Produces: `lineAmount(quantity: number, unitPrice: number): number` (half-up, BigInt inside), `invoiceTotals(lines, discount, taxRate): { subtotal; discount; tax; total }`, `parseQuantity`/`formatQuantity` (up to 3 decimals, 0 < q ≤ 1,000,000), `parseRate`/`formatRate` (basis points).
- Produces: `InvoiceStatusShown = 'draft' | 'sent' | 'partly_paid' | 'paid' | 'void'`, `statusShown({ status, total, paid })`, `isOverdue({ status, dueDate, total, paid }, today)`, labels and badge tones.
- Produces: `createInvoice(viewer, input) → { id }`, `updateInvoice(viewer, id, input)`, `deleteInvoice(viewer, id)`, `getInvoice(viewer, id): InvoiceDetail` (lines, payments, paid, balance, status shown, client name, address and main contact, project name), `listInvoices(viewer, filter: { status?: InvoiceStatusShown | 'overdue' | 'all'; clientId?; projectId?; search? }, today): InvoiceSummary[]`. All refuse a member with `ForbiddenError`.

- [ ] **Step 1: Write the failing tests.** Math: `1.5 × 0.99 = 1.49` (148.5 minor rounds half-up to 149), tax 7.5 % of 1,000.00 = 75.00, half-up at .5, a discount equal to the subtotal gives 0 tax and 0 total, the largest amount. Drafts: `a member can do nothing with invoices` (every function ForbiddenError), `a draft is created with its lines and stored totals`, `a draft is edited freely and deleted` (lines replaced in order), `a project must belong to the invoice's client` ('Choose a project of this client.' under `projectId`), `the due date cannot be before the issue date`, `a discount above the subtotal is refused` (`discount` 'The discount cannot be more than the subtotal.'), `a line needs a description, a quantity and a price` (errors under `lines.0.description` etc.), `a client with an invoice cannot be deleted` ('This client has invoices, so it cannot be deleted. Set it to Inactive instead.'), `deleting a project keeps its invoices`. Activity: `a member's timeline has no invoice lines; an admin's has them`.
- [ ] **Step 2: Run** `pnpm vitest run tests/lib tests/invoices tests/activity` — Expected: FAIL.
- [ ] **Step 3: Implement.** Lines arrive as JSON in one form field `lines` (`[{ description, quantity, unitPrice }]`, 0–100 lines); a draft may have none. The service recomputes the stored totals with `invoiceTotals` in the same transaction as every change of lines, discount or rate. The client delete rule checks invoices after projects. New activity lines carry `clientId`, `projectId` and `invoiceId`; `describeActivity` words: `created a draft invoice for {client}`, `marked invoice {number} as sent`, `voided invoice {number}`, `recorded a payment on {number}`, `deleted a payment on {number}` (no amount in the words).
- [ ] **Step 4: Run** the same, then `pnpm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: invoices with line items, stored totals and drafts`.

### Task 4: Sending, numbers, payments, voiding and the totals

**Files:**
- Modify: `src/server/invoices/service.ts`, `actions.ts`, `forms.ts`, `src/server/settings/service.ts` (the next-number rule)
- Create: `src/server/invoices/totals.ts`
- Test: `tests/invoices/sending.test.ts`, `tests/invoices/payments.test.ts`, `tests/invoices/totals.test.ts`

**Interfaces:**
- Produces: `markInvoiceSent(viewer, id): Promise<{ number: string }>`, `recordPayment(viewer, invoiceId, input: PaymentInput) → { id }`, `deletePayment(viewer, paymentId)`, `voidInvoice(viewer, id)`.
- Produces: `moneyTotals(viewer, scope: { clientId?; projectId? }, today): { invoiced; paid; outstanding; overdue }`, `receivedThisMonth(viewer, today, timeZone): number`.

- [ ] **Step 1: Write the failing tests.** `sending gives the next number and moves Settings on` (INV-0001, next 2; the prefix in use at that moment), `a draft with no amount cannot be sent` ('Add a line with an amount before sending it.'), `sending twice keeps the first number`, `two invoices sent at the same moment get consecutive numbers`, `the next number cannot go back to one already used` ('Numbers up to 7 are already used: choose 8 or more.' under `nextInvoiceNumber`), `payments move the status: Sent, Partly paid, Paid, and back when one is deleted`, `a payment needs a sent invoice, a date that is not in the future and an amount within the balance` (messages: 'Mark the invoice as sent before recording a payment.', 'A payment cannot be dated in the future.', 'This is more than the balance due (1,500.00).'), `two payments at once never pay past the total`, `a sent invoice with payments takes only a change of notes` ('This invoice has payments, so only its notes can change.'), `a sent invoice cannot be deleted, and is voided only without payments` ('Only a draft can be deleted. Void a sent invoice instead.', 'Delete its payments first: only an invoice with no payments can be voided.', 'This invoice is void.'), `voiding keeps the number and is final`, `the totals leave out drafts and void invoices` (invoiced, paid, outstanding, overdue; received this month counts payments dated this month only, in the business time zone).
- [ ] **Step 2: Run** `pnpm vitest run tests/invoices` — Expected: FAIL.
- [ ] **Step 3: Implement.** `markInvoiceSent` locks the invoice, then the settings row `FOR UPDATE`, takes the number, moves the next number on, all in one transaction. `recordPayment` locks the invoice, sums its payments inside the lock, and refuses past the balance. Totals are SQL sums over the stored `total` and the payments.
- [ ] **Step 4: Run** the same, then `pnpm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: sending invoices, payments, voiding and money totals`.

### Task 5: The Invoices screens

**Files:**
- Create: `src/app/(app)/invoices/page.tsx`, `loading.tsx`, `filter.ts`, `invoice-list.tsx`, `invoice-form.tsx` (lines editor), `invoice-detail.tsx`, `payment-dialog.tsx`, `new/page.tsx`, `new/loading.tsx`, `[id]/page.tsx`, `[id]/loading.tsx`
- Modify: `src/components/shell/menu.ts` (section Money: Invoices, admins only; + New: Invoice, admins only)
- Test: `e2e/invoices.spec.ts`, `tests/invoices/filter.test.ts`, `tests/shell/menu.test.ts`

**Interfaces:**
- Consumes: Tasks 3–4 actions, `getSettings` (currency, default tax), `formatAmount`.
- Produces: `/invoices?status=&client=` — totals card (Invoiced, Paid, Outstanding, Overdue for the filter), cards (number or `Draft`, client, total, status badge, due or Overdue). `/invoices/new?client=&project=` — issue date today, due date 14 days later, tax from Settings, one empty line, `Create invoice`. `/invoices/[id]` — action bar (Save, Mark as sent, Record payment, Download PDF, Void, Delete), header (number or `Draft invoice`, status, Client and Project links, Issued, Due), the form (a Sent invoice with payments: everything but Notes disabled), a Totals card (Subtotal, Discount, Tax 7.5 %, Total, Paid, Balance due), a Payments card (each with Delete after a confirmation).

- [ ] **Step 1: Write the failing tests.** `an admin creates a draft with two lines and sees its totals`, `mark as sent gives it a number`, `part payments make it Partly paid, then Paid; deleting one moves it back`, `a payment above the balance is refused and explained`, `a draft is deleted; a sent invoice without payments is voided after a confirmation`, `the list filters by status and client and adds up what it shows`, `New invoice from + New and from a client`, `a member has no Money menu, no Invoice in + New, and gets not-found at every invoice address`.
- [ ] **Step 2: Run** `pnpm exec playwright test e2e/invoices.spec.ts --project=desktop` — Expected: FAIL.
- [ ] **Step 3: Implement** following the Leads and Projects screens (`ListDetail`, `useSendForm`, `answerOf`, `ConfirmDialog`, dialogs closed on leaving the page). An invoice form sends all its fields (lines go as one JSON field; one admin edits money at a time).
- [ ] **Step 4: Run** the same, `pnpm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: the Invoices screens`.

### Task 6: Money on the client, the project, Home, search and the timeline

**Files:**
- Modify: `src/app/(app)/clients/[id]/page.tsx`, `client-detail.tsx`, `src/app/(app)/clients/filter.ts` (tab `invoices`, admins only), `src/app/(app)/projects/[id]/page.tsx`, `project-detail.tsx`, `src/app/(app)/projects/filter.ts`, `src/app/(app)/home/page.tsx`, `src/server/search/service.ts`, `src/app/(app)/search/page.tsx`, `src/components/activity/*` (invoice lines link to the invoice)
- Test: `e2e/clients.spec.ts`, `e2e/projects.spec.ts`, `e2e/home.spec.ts`, `e2e/search.spec.ts`, `tests/search/service.test.ts`

**Interfaces:**
- Consumes: `moneyTotals`, `receivedThisMonth`, `listInvoices({ clientId | projectId })`.
- Produces: an admin's client Summary shows Invoiced, Paid and Due; the project Summary shows Budget, Invoiced and Paid; both get an Invoices tab (admins) with `New invoice` (`/invoices/new?client=` or `?project=`); a member's tabs and data are unchanged (`?tab=invoices` shows Summary). Home's Money card (admins): Outstanding, Overdue, Received this month, each opening `/invoices` with its filter. Search: an `Invoices` group (admins) by number.

- [ ] **Step 1: Write the failing tests** for each of the above, and `a member's client page, project page and Home show no money` (no Money card, no Invoices tab, no amounts).
- [ ] **Step 2: Run** them — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** them, `pnpm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: money on the client, project, Home and search`.

### Task 7: The invoice PDF

**Files:**
- Modify: `package.json` (`pnpm add @react-pdf/renderer`)
- Create: `src/server/invoices/pdf-model.ts`, `src/server/invoices/pdf.tsx`, `src/app/(app)/invoices/[id]/pdf/route.ts`
- Test: `tests/invoices/pdf.test.ts`, `e2e/invoices.spec.ts`

**Interfaces:**
- Produces: `invoicePdfModel(invoice: InvoiceDetail, settings: BusinessSettings): PdfModel` (every string the page prints, amounts already formatted), `renderInvoicePdf(viewer, id): Promise<{ filename: string; bytes: Uint8Array }>`; `GET /invoices/[id]/pdf` — admin: `200 application/pdf`, `Content-Disposition: attachment; filename="INV-0001.pdf"` (`draft-invoice.pdf` for a draft), `Cache-Control: private, no-store`; member or unknown id: 404; signed out: the sign-in page.

- [ ] **Step 1: Write the failing tests.** `the PDF model uses the stored totals` (the same strings as `formatAmount` of the stored values), `a draft says DRAFT where the number goes`, `a symbol the PDF font cannot print is written as the currency code` (`৳` → `BDT 1,500.00`; `$` stays), `the model shows the payments and the balance due`, `the PDF is a PDF` (bytes start with `%PDF`). Browser: `Download PDF gives the admin a PDF file named after the number`, `a member's PDF address is not found`.
- [ ] **Step 2: Run** `pnpm vitest run tests/invoices/pdf.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** The page: the business block (the logo from Settings, else the Rapid Tech mark, beside the business name, address, phone, email, tax number), `INVOICE` and the number or `DRAFT`, issue and due dates, the client block (name, address, main contact), the lines table, the totals, the payments received, the balance due, payment instructions, notes. Built-in Helvetica (Latin-1): a symbol outside it prints as the code.
- [ ] **Step 4: Run** the tests and the browser tests — Expected: PASS; `pnpm test`.
- [ ] **Step 5: Commit** `feat: the invoice PDF`.

### Task 8: The money sweep, README and the full check

**Files:**
- Modify: `tests/money/member-sees-no-money.test.ts`, `e2e/money.spec.ts`, `README.md`

- [ ] **Step 1: Extend the sweeps.** Service sweep: every invoice, settings and totals function refuses a member (ForbiddenError, for reads too); a member's search, timeline and Home data carry no invoice and no amount; the trace value `8,642,097.53` is an invoice total and a payment. Browser sweep: a member visits `/invoices`, `/invoices/new`, `/invoices/{id}`, `/settings`, the client and project pages (every tab), Home, `/search?q=INV`; the PDF and logo addresses answer 404 to a member; no response body matches the trace.
- [ ] **Step 2: Run** them — Expected: PASS (they guard what Tasks 1–7 built; any failure is a leak to fix first).
- [ ] **Step 3: README:** a "Phase 4: Money" section — Settings first (currency, numbering), drafts and sending, the editing, payment and voiding rules, the totals, the PDF, members never see money.
- [ ] **Step 4: Full check:** `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm e2e` (both sizes), `NEXT_DIST_DIR=.next/check pnpm build` — Expected: every command exits 0.
- [ ] **Step 5: Commit** `test: the money sweeps cover invoices and settings` and `docs: what phase 4 adds and how it behaves`.
