import { ChangePasswordForm } from '@/components/shell/change-password-form';
import { SignOutButton } from '@/components/shell/sign-out-button';
import { Card } from '@/components/ui/card';
import { requirePendingViewer } from '@/server/auth/viewer';

export const metadata = { title: 'Change password' };

export default async function ChangePasswordPage() {
  const viewer = await requirePendingViewer();

  return (
    <Card className="w-full max-w-sm p-6">
      <h2 className="text-xl font-medium">Change your password</h2>
      <p className="mt-1 mb-5 text-sm text-ink-soft">
        {viewer.mustChangePassword
          ? `Welcome, ${viewer.name}. Before you start, choose a password only you know.`
          : `Signed in as ${viewer.name}.`}
      </p>
      <ChangePasswordForm />
      <div className="mt-5 border-t border-line pt-4">
        <SignOutButton />
      </div>
    </Card>
  );
}
