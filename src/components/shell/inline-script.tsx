'use client';

/**
 * A script that is part of the page as the server sends it, so the browser
 * runs it while it reads the page, before anything is drawn.
 *
 * Written as the Next.js guide "Preventing flash before hydration" has it.
 * React warns about a script tag it renders in the browser, where it would
 * never run anyway, so in the browser the type is one that browsers skip.
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
