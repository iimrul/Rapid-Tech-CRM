import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  Document,
  Font,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from '@react-pdf/renderer';
import type { Viewer } from '@/server/auth/viewer';
import { getSettings, readLogo } from '@/server/settings/service';
import { bengaliFontSource } from './bengali-font';
import { invoicePdfModel, type PdfModel } from './pdf-model';
import { getInvoice } from './service';

// The invoice as a PDF, made on the server. Admins only: getInvoice refuses
// anyone else. What it prints comes from invoicePdfModel; this only lays it out.

const INK = '#141414';
const SOFT = '#5e5e66';
const LINE = '#d9d9dd';
const LIME = '#e6f86c';

// Helvetica is built into every PDF reader. What it lacks (Bengali, ৳) is
// printed in Hind Siliguri: the PDF picks the font letter by letter, the
// first in the list that has it, so English stays in Helvetica. The model
// sends no letter that neither has (see pdf-model.ts).
Font.register({
  family: 'HindSiliguri',
  fonts: [
    { src: bengaliFontSource('regular'), fontWeight: 400 },
    { src: bengaliFontSource('bold'), fontWeight: 700 },
  ],
});

const REGULAR = { fontFamily: ['Helvetica', 'HindSiliguri'], fontWeight: 400 };
const BOLD = { fontFamily: ['Helvetica-Bold', 'HindSiliguri'], fontWeight: 700 };

/** Used when Settings has no logo of its own. */
const MARK = path.join(process.cwd(), 'src/components/brand/rapid-tech-mark.png');

const styles = StyleSheet.create({
  page: { padding: 40, ...REGULAR, fontSize: 10, color: INK, lineHeight: 1.35 },
  header: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 28 },
  business: { flexDirection: 'row', gap: 12, maxWidth: '55%' },
  logo: { width: 44, height: 44, objectFit: 'contain' },
  businessName: { ...BOLD, fontSize: 13, marginBottom: 2 },
  soft: { color: SOFT },
  titleBlock: { alignItems: 'flex-end' },
  // Its own line height: the page's 1.35 is worked out from the page's 10 pt
  // text, and would put the number over the title.
  title: { ...BOLD, fontSize: 22, letterSpacing: 2, lineHeight: 1.2 },
  number: { fontSize: 12, marginTop: 2 },
  mark: {
    marginTop: 6,
    paddingVertical: 2,
    paddingHorizontal: 8,
    backgroundColor: LIME,
    borderRadius: 8,
    ...BOLD,
    fontSize: 9,
    letterSpacing: 1,
  },
  fact: { flexDirection: 'row', gap: 6, marginTop: 2 },
  sectionLabel: { fontSize: 8, color: SOFT, letterSpacing: 1, marginBottom: 3 },
  billTo: { marginBottom: 22 },
  strong: { ...BOLD },
  table: { borderTopWidth: 1, borderColor: INK },
  row: { flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 1, borderColor: LINE },
  headRow: { flexDirection: 'row', paddingVertical: 5, borderBottomWidth: 1, borderColor: INK },
  description: { flex: 1, paddingRight: 8 },
  quantity: { width: 50, textAlign: 'right' },
  price: { width: 90, textAlign: 'right' },
  amount: { width: 95, textAlign: 'right' },
  sums: { marginTop: 12, marginLeft: 'auto', width: 235 },
  sum: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  total: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    marginTop: 2,
    borderTopWidth: 1,
    borderColor: INK,
    ...BOLD,
  },
  block: { marginTop: 22 },
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 40,
    right: 40,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 8,
    color: SOFT,
  },
});

type Picture = { data: Buffer; format: 'png' | 'jpg' };

function InvoiceDocument({ model, logo }: { model: PdfModel; logo: Picture }) {
  return (
    <Document title={`Invoice ${model.number}`} author={model.business.name}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View style={styles.business}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- a PDF picture, which has no alt text */}
            <Image src={logo} style={styles.logo} />
            <View>
              <Text style={styles.businessName}>{model.business.name}</Text>
              {model.business.lines.map((line, index) => (
                <Text key={index} style={styles.soft}>
                  {line}
                </Text>
              ))}
            </View>
          </View>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>INVOICE</Text>
            <Text style={styles.number}>{model.number}</Text>
            {model.mark ? <Text style={styles.mark}>{model.mark}</Text> : null}
            {model.facts.map((fact) => (
              <View key={fact.label} style={styles.fact}>
                <Text style={styles.soft}>{fact.label}</Text>
                <Text>{fact.value}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.billTo}>
          <Text style={styles.sectionLabel}>BILL TO</Text>
          <Text style={styles.strong}>{model.billTo.name}</Text>
          {model.billTo.lines.map((line, index) => (
            <Text key={index}>{line}</Text>
          ))}
        </View>

        <View style={styles.table}>
          <View style={styles.headRow} fixed>
            <Text style={[styles.description, styles.strong]}>Description</Text>
            <Text style={[styles.quantity, styles.strong]}>Qty</Text>
            <Text style={[styles.price, styles.strong]}>Price</Text>
            <Text style={[styles.amount, styles.strong]}>Amount</Text>
          </View>
          {model.lines.map((line, index) => (
            <View key={index} style={styles.row} wrap={false}>
              <Text style={styles.description}>{line.description}</Text>
              <Text style={styles.quantity}>{line.quantity}</Text>
              <Text style={styles.price}>{line.unitPrice}</Text>
              <Text style={styles.amount}>{line.amount}</Text>
            </View>
          ))}
        </View>

        <View style={styles.sums} wrap={false}>
          {model.totals.map((line) =>
            line.label === 'Total' ? (
              <View key={line.label} style={styles.total}>
                <Text>{line.label}</Text>
                <Text>{line.value}</Text>
              </View>
            ) : (
              <View key={line.label} style={styles.sum}>
                <Text style={styles.soft}>{line.label}</Text>
                <Text>{line.value}</Text>
              </View>
            ),
          )}
          {model.balance.map((line) => (
            <View key={line.label} style={line.label === 'Balance due' ? styles.total : styles.sum}>
              <Text style={line.label === 'Balance due' ? undefined : styles.soft}>{line.label}</Text>
              <Text>{line.value}</Text>
            </View>
          ))}
        </View>

        {model.payments.length > 0 ? (
          <View style={styles.block} wrap={false}>
            <Text style={styles.sectionLabel}>PAYMENTS RECEIVED</Text>
            {model.payments.map((payment, index) => (
              <View key={index} style={styles.sum}>
                <Text>
                  {payment.date} · {payment.method}
                </Text>
                <Text>{payment.amount}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {model.paymentInstructions ? (
          <View style={styles.block} wrap={false}>
            <Text style={styles.sectionLabel}>HOW TO PAY</Text>
            <Text>{model.paymentInstructions}</Text>
          </View>
        ) : null}
        {model.notes ? (
          <View style={styles.block} wrap={false}>
            <Text style={styles.sectionLabel}>NOTES</Text>
            <Text>{model.notes}</Text>
          </View>
        ) : null}

        <View style={styles.footer} fixed>
          <Text>
            {model.business.name} · {model.number}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

/** The invoice as a PDF file, named after its number. Admins only. */
export async function renderInvoicePdf(
  viewer: Viewer,
  id: string,
): Promise<{ filename: string; bytes: Uint8Array }> {
  const invoice = await getInvoice(viewer, id);
  const [settings, logo] = await Promise.all([getSettings(viewer), readLogo(viewer)]);
  const picture: Picture = logo
    ? { data: Buffer.from(logo.bytes), format: logo.type === 'image/png' ? 'png' : 'jpg' }
    : { data: await readFile(MARK), format: 'png' };

  const bytes = await renderToBuffer(
    <InvoiceDocument model={invoicePdfModel(invoice, settings)} logo={picture} />,
  );
  // Only plain characters in the name, whatever the prefix in Settings holds.
  const name = (invoice.number ?? 'draft-invoice').replace(/[^A-Za-z0-9._-]+/g, '-');
  return { filename: `${name}.pdf`, bytes: new Uint8Array(bytes) };
}
