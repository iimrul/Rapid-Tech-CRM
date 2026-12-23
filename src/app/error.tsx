'use client';

import { CircleAlert, RotateCcw } from 'lucide-react';
import { Panel } from '@/components/ui/panel';
import { PillButton } from '@/components/ui/pill-button';

/**
 * Shown in place of any page that could not be drawn: most often because the
 * database or the server could not be reached. `retry` asks for the page again.
 */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Panel
        tone="wash"
        className="flex w-full max-w-lg flex-col items-center gap-3 p-10 text-center"
      >
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-brand-soft text-brand-deep">
          <CircleAlert aria-hidden="true" className="size-6" />
        </span>
        <h1 className="text-lg font-medium">Something went wrong</h1>
        <p className="max-w-sm text-sm text-ink-soft">
          This page could not be shown, or the server could not be reached. If it keeps
          happening, check that the database is running.
        </p>
        <div className="mt-2">
          <PillButton variant="primary" icon={RotateCcw} onClick={() => retry()}>
            Try again
          </PillButton>
        </div>
      </Panel>
    </main>
  );
}
