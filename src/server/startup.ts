// What the server does once as it starts, before it takes any visit (see
// src/instrumentation.ts, which Next.js calls).

/**
 * Reads the settings and stops the server when one is missing or wrong, with
 * a message naming it ("Missing or invalid environment variables: …").
 *
 * The server stops itself: Next.js only logs an error thrown while starting,
 * stays up and answers every visit with "Internal Server Error".
 */
export async function stopUnlessSettingsAreRight(): Promise<void> {
  try {
    await import('@/env');
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
