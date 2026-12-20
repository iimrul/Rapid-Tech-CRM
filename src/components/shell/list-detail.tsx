import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Panel } from '@/components/ui/panel';
import { PillLink } from '@/components/ui/pill-button';
import { cn } from '@/lib/cn';

type ListDetailProps = {
  /** The middle panel: the list of records. */
  list: ReactNode;
  /** The right panel: the chosen record (or a hint to choose one). */
  detail: ReactNode;
  /** Whether a record is chosen. A phone shows the detail instead of the list when one is. */
  hasSelection: boolean;
  /** Where the phone's back link goes: the list with nothing chosen. */
  backHref: string;
  backLabel: string;
};

/**
 * The list beside its detail. From 768 px up both show; below that there is
 * room for one, so the list shows until a record is chosen, then the detail
 * under a back link.
 */
export function ListDetail({ list, detail, hasSelection, backHref, backLabel }: ListDetailProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row">
      <Panel
        className={cn(
          'flex-1 flex-col gap-3 p-3 md:flex md:w-[360px] md:flex-none md:overflow-y-auto',
          hasSelection ? 'hidden' : 'flex',
        )}
      >
        {list}
      </Panel>
      <Panel
        tone="wash"
        className={cn(
          'min-w-0 flex-1 flex-col gap-4 p-4 md:flex md:overflow-y-auto md:p-6',
          hasSelection ? 'flex' : 'hidden',
        )}
      >
        <div className="md:hidden">
          <PillLink href={backHref} icon={ArrowLeft}>
            {backLabel}
          </PillLink>
        </div>
        {detail}
      </Panel>
    </div>
  );
}
