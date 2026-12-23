'use client';

import { Bell as BellIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

/** Sent on the window when this page has marked notifications read. */
export const NOTIFICATIONS_READ = 'crm:notifications-read';

const EVERY_MINUTE = 60_000;

/**
 * The bell in the top bar: a link to the notifications, saying how many are
 * unread. The count is asked for when the page changes, when the window comes
 * back into view, and every minute.
 */
export function Bell() {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let current = true;
    async function check() {
      try {
        const response = await fetch('/notifications/unread', { cache: 'no-store' });
        if (!response.ok) return;
        const answer = (await response.json()) as { unread?: unknown };
        if (current && typeof answer.unread === 'number') setUnread(answer.unread);
      } catch {
        // Offline, or signed out: the last count stays until the next check.
      }
    }
    void check();
    const timer = window.setInterval(check, EVERY_MINUTE);
    window.addEventListener('focus', check);
    window.addEventListener(NOTIFICATIONS_READ, check);
    return () => {
      current = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', check);
      window.removeEventListener(NOTIFICATIONS_READ, check);
    };
  }, [pathname]);

  const label = unread > 0 ? `Notifications, ${unread} unread` : 'Notifications';
  return (
    <Link
      href="/notifications"
      aria-label={label}
      title={label}
      className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-card/50 text-ink transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      <BellIcon aria-hidden="true" className="size-4" />
      {unread > 0 ? (
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 min-w-5 rounded-full bg-brand px-1 text-center text-[11px] leading-5 font-medium text-on-solid"
        >
          {unread > 99 ? '99+' : unread}
        </span>
      ) : null}
    </Link>
  );
}
