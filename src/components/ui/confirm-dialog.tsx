'use client';

import { AlertDialog } from 'radix-ui';
import { useLayoutEffect, useState, useTransition, type ReactNode } from 'react';
import { PillButton } from './pill-button';

type ConfirmDialogProps = {
  /** The button that opens the confirmation. Leave out when `open` is controlled from outside. */
  trigger?: ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  onConfirm: () => void | Promise<void>;
  /** Pass both to open the confirmation from somewhere else, such as a menu item. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

/** Asks before doing something that cannot be undone. */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  tone = 'primary',
  onConfirm,
  open,
  onOpenChange,
}: ConfirmDialogProps) {
  const [ownOpen, setOwnOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const isOpen = open ?? ownOpen;

  // A page that was visited is kept, hidden, so that going back to it is
  // instant. A confirmation left open should not be waiting there on return.
  useLayoutEffect(() => () => setOwnOpen(false), []);

  function setOpen(next: boolean) {
    if (open === undefined) setOwnOpen(next);
    onOpenChange?.(next);
  }

  function confirm() {
    startTransition(async () => {
      await onConfirm();
      setOpen(false);
    });
  }

  return (
    <AlertDialog.Root
      open={isOpen}
      onOpenChange={(next) => {
        // Stay open while the action is running.
        if (!pending) setOpen(next);
      }}
    >
      {trigger ? <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger> : null}
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-scrim/30" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-panel border border-line bg-card p-6 shadow-xl focus:outline-none">
          <AlertDialog.Title className="text-xl font-medium">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-ink-soft">
            {description}
          </AlertDialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <PillButton disabled={pending}>Cancel</PillButton>
            </AlertDialog.Cancel>
            <PillButton
              variant={tone === 'danger' ? 'danger' : 'primary'}
              disabled={pending}
              onClick={confirm}
            >
              {confirmLabel}
            </PillButton>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
