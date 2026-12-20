import { notFound } from 'next/navigation';
import { requireViewer } from '@/server/auth/viewer';

export const metadata = { title: 'Page not found' };

// Answers every address no other page does. That way the not-found message
// appears inside the app, menu and all, and only a signed-in person gets to
// learn that an address leads nowhere.
export default async function MissingPage(): Promise<never> {
  await requireViewer();
  notFound();
}
