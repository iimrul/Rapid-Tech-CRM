// Next.js calls register() once as the server starts. A server with a missing
// or wrong setting stops here at once, with a message naming it; otherwise the
// sign-in page would still load and only signing in would fail.
//
// Next.js builds this file for its Edge mode too, which the app does not use
// and which has no way to stop a server: the work is in a file only the
// Node.js server loads.
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { stopUnlessSettingsAreRight } = await import('@/server/startup');
    await stopUnlessSettingsAreRight();
  }
}
