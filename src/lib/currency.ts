import { formatMoney } from './money';

/** The business's one currency, from Settings. Either part may be missing. */
export type Currency = { code: string | null; symbol: string | null };

/** An amount as people read it: with the currency symbol, else its code, else alone. */
export function formatAmount(minor: number, currency: Currency): string {
  const amount = formatMoney(minor);
  if (currency.symbol) return `${currency.symbol}${amount}`;
  if (currency.code) return `${currency.code} ${amount}`;
  return amount;
}
