import { unstable_rethrow } from 'next/navigation';
import type { ActionResult } from '@/server/result';

/**
 * Shown when the server gave no answer at all. It may still have done the
 * work before the line dropped, which is why this does not say "not saved".
 */
export const NO_ANSWER =
  'Could not reach the server, so this may not have been saved. Check your connection and try again.';

/**
 * Asks the server to do something and always comes back with an answer. When
 * the server cannot be reached, or fails before answering, the answer is an
 * ordinary refusal the screen can show, where the error would otherwise
 * replace the whole screen and lose what was typed.
 */
export async function answerOf<T>(call: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await call();
  } catch (error) {
    // Being sent on to another page (after a create, a delete, or when the
    // sign-in has ended) arrives as an error too: that one is let through.
    unstable_rethrow(error);
    return { ok: false, error: NO_ANSWER };
  }
}
