'use client';

import { ChevronDown, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';
import { TextField } from '@/components/ui/fields';
import { Menu } from '@/components/ui/menu';
import { PillButton } from '@/components/ui/pill-button';
import { StageBar } from '@/components/ui/stage-bar';

// The interactive samples of the showcase. They live in a client file because
// they pass functions to the components.

export function MenuDemo() {
  const [picked, setPicked] = useState('nothing yet');
  return (
    <div className="flex items-center gap-4">
      <Menu
        align="start"
        trigger={<PillButton icon={ChevronDown}>Open menu sample</PillButton>}
        items={[
          { label: 'Rename', onSelect: () => setPicked('Rename') },
          { label: 'Go to the top', href: '/ui-kit' },
          { label: 'Remove', tone: 'danger', onSelect: () => setPicked('Remove') },
        ]}
      />
      <p className="text-sm text-ink-soft">Picked: {picked}</p>
    </div>
  );
}

export function DialogDemo() {
  return (
    <Dialog
      trigger={<PillButton variant="primary">Open dialog sample</PillButton>}
      title="Add a note"
      description="A dialog holds a short form."
    >
      <form className="flex flex-col gap-4" onSubmit={(event) => event.preventDefault()}>
        <TextField label="Note" name="note" placeholder="Type something" />
        <div className="flex justify-end">
          <PillButton type="submit" variant="primary">
            Keep
          </PillButton>
        </div>
      </form>
    </Dialog>
  );
}

export function StageBarDemo() {
  const [stage, setStage] = useState(1);
  return (
    <StageBar
      label="Clickable sample"
      stages={['Planning', 'Design', 'Development', 'Testing', 'Launched']}
      current={stage}
      onSelect={setStage}
    />
  );
}

export function ConfirmDialogDemo() {
  const [count, setCount] = useState(0);
  return (
    <div className="flex items-center gap-4">
      <ConfirmDialog
        trigger={
          <PillButton variant="danger" icon={Trash2}>
            Delete sample
          </PillButton>
        }
        title="Delete this sample?"
        description="This cannot be undone."
        confirmLabel="Delete"
        tone="danger"
        onConfirm={() => setCount((value) => value + 1)}
      />
      <p className="text-sm text-ink-soft">Confirmed {count} times</p>
    </div>
  );
}
