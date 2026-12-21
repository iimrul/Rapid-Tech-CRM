import type { Role, Viewer } from '@/server/auth/viewer';
import { createAccount } from '@/server/people/accounts';

/**
 * Creates an account in the test database and returns it as the signed-in
 * person. Their name is their email, which keeps names unique in assertions.
 */
export async function asViewer(role: Role, email: string): Promise<Viewer> {
  const { id } = await createAccount({
    name: email,
    email,
    role,
    password: 'seed-pass-123',
    mustChangePassword: false,
  });
  return { id, name: email, email, role, mustChangePassword: false };
}
