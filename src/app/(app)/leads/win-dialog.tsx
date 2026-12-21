'use client';

import { useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { SelectField, TextField } from '@/components/ui/fields';
import { PillButton } from '@/components/ui/pill-button';
import { useSendForm } from '@/components/ui/use-send-form';
import type { Choice } from '@/lib/person-choices';
import { winLeadAction } from '@/server/leads/actions';

type WonLead = {
  id: string;
  contactName: string;
  company: string | null;
  email: string | null;
  phone: string | null;
};

type WinDialogProps = {
  lead: WonLead;
  /** The active clients, by id and name: one of them may be who the lead became. */
  clients: Choice[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Asks who a lead became: a new client made from it, or a client we have already. */
export function WinDialog({ lead, clients, open, onOpenChange }: WinDialogProps) {
  return (
    <Dialog title="Win this lead" open={open} onOpenChange={onOpenChange}>
      <WinForm lead={lead} clients={clients} onWon={() => onOpenChange(false)} />
    </Dialog>
  );
}

const radio = 'size-4 accent-teal-deep';

function WinForm({
  lead,
  clients,
  onWon,
}: {
  lead: WonLead;
  clients: Choice[];
  onWon: () => void;
}) {
  const [becomes, setBecomes] = useState<'new' | 'existing'>('new');
  const { submit, pending, refusal, errors } = useSendForm(async (form) => {
    const result = await winLeadAction(lead.id, form);
    // Which client it became shows on the page itself once it is redrawn.
    return result.ok ? { ok: true, data: undefined } : result;
  }, onWon);

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      {refusal && !refusal.fieldErrors ? (
        <p role="alert" className="text-sm text-danger">
          {refusal.error}
        </p>
      ) : null}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-xs text-ink-soft">The lead becomes</legend>
        <label className="inline-flex items-center gap-2 text-sm">
          <input
            type="radio"
            name="client"
            value="new"
            checked={becomes === 'new'}
            onChange={() => setBecomes('new')}
            className={radio}
          />
          A new client
        </label>
        <label className="inline-flex items-center gap-2 text-sm">
          <input
            type="radio"
            name="client"
            value="existing"
            checked={becomes === 'existing'}
            onChange={() => setBecomes('existing')}
            // With no active client there is nothing to choose.
            disabled={clients.length === 0}
            className={radio}
          />
          An existing client
        </label>
      </fieldset>

      {becomes === 'new' ? (
        <>
          <TextField
            label="Client name"
            name="name"
            defaultValue={lead.company ?? lead.contactName}
            maxLength={200}
            autoComplete="off"
            required
            error={errors.name}
          />
          <TextField
            label="Contact name"
            name="contactName"
            defaultValue={lead.contactName}
            maxLength={200}
            autoComplete="off"
            required
            error={errors.contactName}
          />
          <TextField
            label="Email"
            name="email"
            type="email"
            defaultValue={lead.email ?? ''}
            maxLength={254}
            autoComplete="off"
            error={errors.email}
          />
          <TextField
            label="Phone"
            name="phone"
            type="tel"
            defaultValue={lead.phone ?? ''}
            maxLength={50}
            autoComplete="off"
            error={errors.phone}
          />
        </>
      ) : (
        <>
          <SelectField
            label="Client"
            name="clientId"
            options={[{ value: '', label: 'Choose a client…' }, ...clients]}
            defaultValue=""
            required
            error={errors.clientId}
          />
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" name="addContact" defaultChecked className={radio} />
            Add {lead.contactName} as a contact
          </label>
        </>
      )}

      <div className="flex justify-end gap-2">
        <PillButton type="submit" variant="primary" disabled={pending}>
          Mark as won
        </PillButton>
      </div>
    </form>
  );
}
