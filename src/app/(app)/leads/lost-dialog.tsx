'use client';

import { Dialog } from '@/components/ui/dialog';
import { TextAreaField } from '@/components/ui/fields';
import { PillButton } from '@/components/ui/pill-button';
import { useSendForm } from '@/components/ui/use-send-form';
import { markLeadLostAction } from '@/server/leads/actions';

type LostDialogProps = {
  leadId: string;
  /** Why it was lost, when it is Lost already: then this changes the reason. */
  reason: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Asks why a lead was lost before marking it so. */
export function LostDialog({ leadId, reason, open, onOpenChange }: LostDialogProps) {
  return (
    <Dialog title="Mark this lead as lost" open={open} onOpenChange={onOpenChange}>
      <LostForm leadId={leadId} reason={reason} onLost={() => onOpenChange(false)} />
    </Dialog>
  );
}

function LostForm({
  leadId,
  reason,
  onLost,
}: {
  leadId: string;
  reason: string | null;
  onLost: () => void;
}) {
  const { submit, pending, refusal, errors } = useSendForm(
    (form) => markLeadLostAction(leadId, form),
    onLost,
  );

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      {refusal && !refusal.fieldErrors ? (
        <p role="alert" className="text-sm text-danger">
          {refusal.error}
        </p>
      ) : null}
      <TextAreaField
        label="Why was it lost?"
        name="reason"
        defaultValue={reason ?? ''}
        rows={4}
        maxLength={500}
        required
        error={errors.reason}
      />
      <div className="flex justify-end gap-2">
        <PillButton type="submit" variant="danger" disabled={pending}>
          Mark as lost
        </PillButton>
      </div>
    </form>
  );
}
