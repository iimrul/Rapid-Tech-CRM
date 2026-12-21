export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'card', 'mobile_payment', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  card: 'Card',
  mobile_payment: 'Mobile payment',
  other: 'Other',
};
