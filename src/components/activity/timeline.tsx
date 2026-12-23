import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import { activityHref, describeActivity } from '@/lib/activity-text';
import { formatDateTime } from '@/lib/dates';
import type { ActivityEntry } from '@/server/activity/service';

type TimelineProps = {
  /** Newest first, as the service gives them. */
  entries: ActivityEntry[];
  /** The business's time zone: every time is shown in it. */
  timeZone: string;
  /** What to say when nothing has happened yet. */
  empty: string;
};

/** What happened, newest first: who, what (a link to it when it still exists) and when. */
export function Timeline({ entries, timeZone, empty }: TimelineProps) {
  if (entries.length === 0) {
    return <p className="py-6 text-center text-sm text-ink-soft">{empty}</p>;
  }

  return (
    <ol role="list" aria-label="Activity" className="flex flex-col gap-4">
      {entries.map((entry) => {
        const words = describeActivity(entry);
        const href = activityHref(entry);
        return (
          <li key={entry.id} className="flex items-start gap-3">
            <Avatar name={entry.actorName} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-sm break-words">
                <span className="font-medium">{entry.actorName}</span>{' '}
                {href ? (
                  <Link
                    href={href}
                    className="underline decoration-line underline-offset-2 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    {words}
                  </Link>
                ) : (
                  words
                )}
              </p>
              <time dateTime={entry.at.toISOString()} className="text-xs text-ink-soft">
                {formatDateTime(entry.at, timeZone)}
              </time>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
