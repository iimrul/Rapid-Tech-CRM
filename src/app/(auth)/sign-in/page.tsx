import { Card } from '@/components/ui/card';
import { SignInForm } from './sign-in-form';

export const metadata = { title: 'Sign in' };

export default function SignInPage() {
  return (
    <Card className="w-full max-w-sm p-6">
      <h2 className="mb-5 text-xl font-medium">Sign in</h2>
      <SignInForm />
      <p className="mt-5 text-xs text-ink-soft">
        Forgot your password? Ask an admin to reset it.
      </p>
    </Card>
  );
}
