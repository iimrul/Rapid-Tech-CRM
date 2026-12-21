import { ChangePasswordForm } from '@/components/shell/change-password-form';
import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { Panel } from '@/components/ui/panel';
import { requireViewer } from '@/server/auth/viewer';
import { mailConfigured } from '@/server/mail/mailer';
import { getMorningEmail } from '@/server/people/preferences';
import { MorningEmailSwitch, NameForm } from './profile-forms';

export const metadata = { title: 'Profile' };

export default async function ProfilePage() {
  const viewer = await requireViewer();
  // Without email set up, there is nothing to switch on.
  const morningEmail = mailConfigured() ? await getMorningEmail(viewer) : null;

  return (
    <Panel tone="wash" className="flex flex-1 flex-col gap-6 p-5 md:p-8">
      <div className="flex items-center gap-4">
        <Avatar name={viewer.name} size="lg" />
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-medium">{viewer.name}</h1>
          <p className="truncate text-sm text-ink-soft">
            {viewer.email} · {viewer.role === 'admin' ? 'Admin' : 'Member'}
          </p>
        </div>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Your details">
          <NameForm name={viewer.name} />
        </Card>
        <Card title="Password">
          <ChangePasswordForm />
        </Card>
        {morningEmail !== null ? (
          <Card title="Morning email">
            <MorningEmailSwitch on={morningEmail} />
          </Card>
        ) : null}
      </div>
    </Panel>
  );
}
