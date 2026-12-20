import { Compass } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel } from '@/components/ui/panel';
import { PillLink } from '@/components/ui/pill-button';

/** Shown inside the app for an unknown address, a missing record, or a page you may not open. */
export default function NotFound() {
  return (
    <Panel tone="wash" className="flex flex-1 flex-col">
      <EmptyState
        icon={Compass}
        title="This page doesn't exist"
        hint="It may have been removed, or you may not have access to it."
        action={
          <PillLink href="/home" variant="primary">
            Go to Home
          </PillLink>
        }
      />
    </Panel>
  );
}
