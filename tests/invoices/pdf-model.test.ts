import { expect, it } from 'vitest';
import { invoicePdfModel, pdfMissesLetters } from '@/server/invoices/pdf-model';
import type { InvoiceDetail } from '@/server/invoices/service';
import type { BusinessSettings } from '@/server/settings/service';

const settings: BusinessSettings = {
  businessName: 'Rapid Tech',
  address: 'House 12, Road 4\nDhanmondi, Dhaka',
  phone: '+880 1700 000000',
  email: 'hello@rapidtech.test',
  taxNumber: 'BIN 000123',
  currencyCode: 'USD',
  currencySymbol: '$',
  invoicePrefix: 'INV-',
  nextInvoiceNumber: 2,
  defaultTaxRate: 750,
  paymentInstructions: 'Bank transfer to 0123456789.',
  timeZone: null,
  hasLogo: false,
};

const invoice: InvoiceDetail = {
  id: 'i1',
  number: 'INV-0001',
  status: 'sent',
  statusShown: 'partly_paid',
  clientId: 'c1',
  clientName: 'Acme Trading',
  clientAddress: '1 Market Street',
  contact: { name: 'Nadia Islam', email: 'nadia@acme.test', phone: null },
  projectId: 'p1',
  projectName: 'Website',
  issueDate: '2026-12-01',
  dueDate: '2026-12-15',
  subtotal: 200149,
  discount: 10000,
  taxRate: 750,
  tax: 14261,
  total: 204410,
  paid: 50000,
  balance: 154410,
  notes: 'Thank you!',
  sentAt: new Date('2026-12-01T10:00:00Z'),
  voidedAt: null,
  lines: [
    { id: 'l1', description: 'Design', quantity: 1500, unitPrice: 99, amount: 149 },
    { id: 'l2', description: 'Build', quantity: 2000, unitPrice: 100000, amount: 200000 },
  ],
  payments: [
    {
      id: 'p1',
      date: '2026-12-05',
      amount: 50000,
      method: 'bank_transfer',
      reference: 'TX-1',
      note: null,
      createdByName: 'Boss',
    },
  ],
};

it('the PDF model uses the stored totals', () => {
  const model = invoicePdfModel(invoice, settings);
  expect(model.totals).toEqual([
    { label: 'Subtotal', value: '$2,001.49' },
    { label: 'Discount', value: '-$100.00' },
    { label: 'Tax 7.5 %', value: '$142.61' },
    { label: 'Total', value: '$2,044.10' },
  ]);
  expect(model.lines).toEqual([
    { description: 'Design', quantity: '1.5', unitPrice: '$0.99', amount: '$1.49' },
    { description: 'Build', quantity: '2', unitPrice: '$1,000.00', amount: '$2,000.00' },
  ]);
});

it('the model carries the business, the client and the dates', () => {
  const model = invoicePdfModel(invoice, settings);
  expect(model.number).toBe('INV-0001');
  expect(model.business).toEqual({
    name: 'Rapid Tech',
    lines: ['House 12, Road 4', 'Dhanmondi, Dhaka', '+880 1700 000000', 'hello@rapidtech.test', 'BIN 000123'],
  });
  expect(model.billTo).toEqual({
    name: 'Acme Trading',
    lines: ['1 Market Street', 'Nadia Islam', 'nadia@acme.test'],
  });
  expect(model.facts).toEqual([
    { label: 'Issued', value: '1 Dec 2026' },
    { label: 'Due', value: '15 Dec 2026' },
    { label: 'Project', value: 'Website' },
  ]);
  expect(model.paymentInstructions).toBe('Bank transfer to 0123456789.');
  expect(model.notes).toBe('Thank you!');
  expect(model.mark).toBeNull();
});

it('a draft says DRAFT where the number goes, and a void invoice is marked VOID', () => {
  expect(invoicePdfModel({ ...invoice, number: null, status: 'draft' }, settings)).toEqual(
    expect.objectContaining({ number: 'DRAFT', mark: 'DRAFT' }),
  );
  expect(invoicePdfModel({ ...invoice, status: 'void' }, settings)).toEqual(
    expect.objectContaining({ number: 'INV-0001', mark: 'VOID' }),
  );
});

it('the taka sign prints; a symbol neither font has is written as the currency code', () => {
  const taka = { ...settings, currencyCode: 'BDT', currencySymbol: '৳' };
  expect(invoicePdfModel(invoice, taka).totals.at(-1)).toEqual({
    label: 'Total',
    value: '৳2,044.10',
  });
  const euro = { ...settings, currencyCode: 'EUR', currencySymbol: '€' };
  expect(invoicePdfModel(invoice, euro).totals.at(-1)?.value).toBe('€2,044.10');
  // A coin emoji: in no font the PDF has.
  const coin = { ...settings, currencyCode: 'BDT', currencySymbol: '\u{1fa99}' };
  expect(invoicePdfModel(invoice, coin).totals.at(-1)?.value).toBe('BDT 2,044.10');
  const none = { ...settings, currencyCode: null, currencySymbol: '\u{1fa99}' };
  expect(invoicePdfModel(invoice, none).totals.at(-1)?.value).toBe('2,044.10');
});

it('the model shows the payments and the balance due', () => {
  const model = invoicePdfModel(invoice, settings);
  expect(model.payments).toEqual([
    { date: '5 Dec 2026', method: 'Bank transfer', amount: '$500.00' },
  ]);
  expect(model.balance).toEqual([
    { label: 'Paid', value: '$500.00' },
    { label: 'Balance due', value: '$1,544.10' },
  ]);
  // No discount, no tax and nothing paid: only what applies is printed.
  const plain = invoicePdfModel(
    { ...invoice, discount: 0, taxRate: 0, tax: 0, subtotal: 204410, paid: 0, payments: [] },
    settings,
  );
  expect(plain.totals.map((line) => line.label)).toEqual(['Subtotal', 'Total']);
  expect(plain.payments).toEqual([]);
  expect(plain.balance).toEqual([{ label: 'Balance due', value: '$2,044.10' }]);
});

it('Bengali prints as typed, mixed with English', () => {
  const bengali: InvoiceDetail = {
    ...invoice,
    clientName: 'রহিম ট্রেডার্স',
    lines: [{ ...invoice.lines[0], description: 'লোগো design, ২টি কপি।' }],
  };
  const dhaka = { ...settings, businessName: 'র‍্যাপিড টেক', address: 'Dhaka ১২০৫' };
  const model = invoicePdfModel(bengali, dhaka);
  expect(model.billTo.name).toBe('রহিম ট্রেডার্স');
  expect(model.lines[0].description).toBe('লোগো design, ২টি কপি।');
  // The joiner in র‍্যা stays: it chooses how the letters join.
  expect(model.business.name).toBe('র\u200d্যাপিড টেক');
  expect(model.business.lines[0]).toBe('Dhaka ১২০৫');
  expect(pdfMissesLetters(bengali, dhaka)).toBe(false);
});

it('letters neither font has come out as ?, never as other letters, and are pointed out', () => {
  const strange: InvoiceDetail = {
    ...invoice,
    clientName: 'Bright \u6f22 Ltd',
    // An emoji drawn in colour (it ends in a variation selector) and a bell character.
    lines: [{ ...invoice.lines[0], description: 'Logo \u{1f3a8}\ufe0f design\u0007' }],
  };
  const model = invoicePdfModel(strange, settings);
  expect(model.billTo.name).toBe('Bright ? Ltd');
  expect(model.lines[0].description).toBe('Logo ? design?');
  expect(pdfMissesLetters(strange, settings)).toBe(true);
  expect(pdfMissesLetters(invoice, settings)).toBe(false);

  // The font has typographic marks and accented letters: these stay as typed.
  const typographic = { ...invoice, notes: 'It\u2019s \u201cfine\u201d \u2013 \u20ac5\u2026 cafe\u0301' };
  expect(invoicePdfModel(typographic, settings).notes).toBe(
    'It\u2019s \u201cfine\u201d \u2013 \u20ac5\u2026 caf\u00e9',
  );
  expect(pdfMissesLetters(typographic, settings)).toBe(false);
});
