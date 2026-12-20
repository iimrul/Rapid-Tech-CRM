import { ArrowRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Panel } from '@/components/ui/panel';
import { PillLink } from '@/components/ui/pill-button';
import { requireViewer } from '@/server/auth/viewer';

export const metadata = { title: 'Home' };

export default async function HomePage() {
  const viewer = await requireViewer();
  const firstName = viewer.name.trim().split(/\s+/)[0];

  return (
    <Panel tone="wash" className="flex flex-1 flex-col gap-6 p-5 md:p-8">
      <h1 className="text-2xl font-medium">Home</h1>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title={`Hello, ${firstName}`}>
          <p className="text-sm text-ink-soft">
            Your tasks and projects will show up here. For now, start with your clients.
          </p>
        </Card>
        <Card title="Clients">
          <p className="mb-4 text-sm text-ink-soft">
            The people and companies you work for, with their contacts.
          </p>
          <PillLink href="/clients" variant="primary" icon={ArrowRight}>
            Open clients
          </PillLink>
        </Card>
      </div>
    </Panel>
  );
}
