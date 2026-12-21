'use client';

import { Save } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { answerOf } from '@/components/ui/answer-of';
import { Card } from '@/components/ui/card';
import { SelectField, TextAreaField, TextField } from '@/components/ui/fields';
import { PillButton } from '@/components/ui/pill-button';
import { useChangedFields } from '@/components/ui/use-changed-fields';
import { useSendForm } from '@/components/ui/use-send-form';
import { invoiceNumber } from '@/lib/invoice-number';
import { formatPercent } from '@/lib/percent';
import { updateSettingsAction } from '@/server/settings/actions';
import type { BusinessSettings } from '@/server/settings/service';

type SettingsFormProps = {
  settings: BusinessSettings;
  /** Every time zone that can be chosen. */
  zones: readonly string[];
  /** The zone used while none is chosen here. */
  defaultZone: string;
  /** Today in the business's time zone, as 2026-12-22: the year of the number shown. */
  today: string;
  /** The logo card: its own form, shown among these cards. */
  children: ReactNode;
};

/** Settings, in cards; one Save keeps every changed field. */
export function SettingsForm({ settings, zones, defaultZone, today, children }: SettingsFormProps) {
  const formId = useId();
  const [saved, setSaved] = useState(false);
  const fields = useChangedFields(JSON.stringify(settings));
  const { submit, pending, refusal, errors } = useSendForm(
    (form) => answerOf(() => updateSettingsAction(fields.onlyChanged(form))),
    () => {
      setSaved(true);
      fields.clear();
    },
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-medium">Settings</h1>
        {saved && !refusal ? (
          <p role="status" className="text-sm text-teal-deep">
            Saved.
          </p>
        ) : null}
        <PillButton type="submit" form={formId} variant="primary" icon={Save} disabled={pending}>
          Save
        </PillButton>
      </div>
      {refusal && !refusal.fieldErrors ? (
        <p role="alert" className="text-sm text-danger">
          {refusal.error}
        </p>
      ) : null}

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <form
          id={formId}
          key={fields.formKey}
          onSubmit={submit}
          onInput={(event) => {
            setSaved(false);
            fields.noteChange((event.target as { name?: string }).name ?? '');
          }}
          className="flex flex-col gap-4"
        >
          <Card title="Business">
            <div className="flex flex-col gap-5">
              <TextField
                label="Business name"
                name="businessName"
                defaultValue={settings.businessName}
                maxLength={200}
                required
                error={errors.businessName}
              />
              <TextAreaField
                label="Address"
                name="address"
                defaultValue={settings.address ?? ''}
                rows={3}
                maxLength={500}
                error={errors.address}
              />
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField
                  label="Phone"
                  name="phone"
                  type="tel"
                  defaultValue={settings.phone ?? ''}
                  maxLength={50}
                  error={errors.phone}
                />
                <TextField
                  label="Email"
                  name="email"
                  type="email"
                  defaultValue={settings.email ?? ''}
                  maxLength={254}
                  error={errors.email}
                />
              </div>
              <TextField
                label="Tax or registration number"
                name="taxNumber"
                defaultValue={settings.taxNumber ?? ''}
                maxLength={100}
                error={errors.taxNumber}
              />
            </div>
          </Card>

          <Card title="Money">
            <div className="grid gap-5 sm:grid-cols-3">
              <TextField
                label="Currency code"
                name="currencyCode"
                defaultValue={settings.currencyCode ?? ''}
                maxLength={10}
                autoComplete="off"
                hint="Three letters, like USD."
                error={errors.currencyCode}
              />
              <TextField
                label="Currency symbol"
                name="currencySymbol"
                defaultValue={settings.currencySymbol ?? ''}
                maxLength={5}
                autoComplete="off"
                error={errors.currencySymbol}
              />
              <TextField
                label="Default tax %"
                name="defaultTaxRate"
                defaultValue={formatPercent(settings.defaultTaxRate)}
                inputMode="decimal"
                maxLength={6}
                autoComplete="off"
                error={errors.defaultTaxRate}
              />
            </div>
          </Card>

          <Card title="Invoices">
            <div className="flex flex-col gap-5">
              <InvoiceNumberFields settings={settings} today={today} errors={errors} />
              <TextAreaField
                label="Payment instructions"
                name="paymentInstructions"
                defaultValue={settings.paymentInstructions ?? ''}
                rows={3}
                maxLength={2000}
                hint="Printed on every invoice: how to pay you."
                error={errors.paymentInstructions}
              />
            </div>
          </Card>

          <Card title="Time zone">
            <SelectField
              label="Business time zone"
              name="timeZone"
              options={[
                { value: '', label: `Default: ${defaultZone}` },
                ...zones.map((zone) => ({ value: zone, label: zone })),
              ]}
              defaultValue={settings.timeZone ?? ''}
              hint="Decides what “today” and “overdue” mean for everyone."
              error={errors.timeZone}
            />
          </Card>
        </form>

        <div className="flex flex-col gap-4">{children}</div>
      </div>
    </>
  );
}

/**
 * The prefix and the next count, and the number an invoice dated today would
 * get with them, as they are typed. It starts again from what is stored
 * whenever the form is rebuilt.
 */
function InvoiceNumberFields({
  settings,
  today,
  errors,
}: {
  settings: BusinessSettings;
  today: string;
  errors: Record<string, string>;
}) {
  const [prefix, setPrefix] = useState(settings.invoicePrefix);
  const [count, setCount] = useState(String(settings.nextInvoiceNumber));
  // The numbers Settings accepts: 1 to 999999.
  const next = /^\d{1,6}$/.test(count.trim()) && Number(count) >= 1 ? Number(count) : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Invoice number prefix"
          name="invoicePrefix"
          defaultValue={settings.invoicePrefix}
          onChange={(event) => setPrefix(event.target.value)}
          maxLength={10}
          autoComplete="off"
          hint="Optional. Put in front of every number, as in RT-2026-1363."
          error={errors.invoicePrefix}
        />
        <TextField
          label="Next invoice number"
          name="nextInvoiceNumber"
          defaultValue={String(settings.nextInvoiceNumber)}
          onChange={(event) => setCount(event.target.value)}
          inputMode="numeric"
          maxLength={7}
          autoComplete="off"
          hint="It keeps counting from year to year. The year is the invoice's date's."
          error={errors.nextInvoiceNumber}
        />
      </div>
      {next !== null ? (
        <p className="text-sm text-ink-soft" aria-live="polite">
          Next number:{' '}
          <span className="font-medium text-ink">
            {invoiceNumber(prefix.trim(), today, next)}
          </span>
        </p>
      ) : null}
    </div>
  );
}
