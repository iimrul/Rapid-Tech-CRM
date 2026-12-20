import { ZodError } from 'zod';

/** What every server action hands back to the browser. */
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/** The signed-in person is not allowed to do this. */
export class ForbiddenError extends Error {
  constructor(message = "You don't have permission to do that.") {
    super(message);
    this.name = 'ForbiddenError';
  }
}

/** The record does not exist (or no longer exists). */
export class NotFoundError extends Error {
  constructor(message = 'This record no longer exists.') {
    super(message);
    this.name = 'NotFoundError';
  }
}

/** A business rule was broken. Its message is written for the person using the app. */
export class RuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RuleError';
  }
}

// Next.js steers redirects and not-found pages by throwing errors that carry a
// `digest` starting with NEXT_. Those must travel on untouched. (Checked by
// shape, because this file must not import from next/*.)
function isFrameworkSignal(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const digest = (error as { digest?: unknown }).digest;
  return typeof digest === 'string' && digest.startsWith('NEXT_');
}

/**
 * Runs a piece of server work and turns whatever happens into an ActionResult.
 * Only messages meant for people reach the browser; anything unexpected is
 * logged on the server and replaced by a neutral message.
 */
export async function runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    if (isFrameworkSignal(error)) throw error;

    if (error instanceof ZodError) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of error.issues) {
        const field = issue.path.join('.');
        if (!(field in fieldErrors)) fieldErrors[field] = issue.message;
      }
      return { ok: false, error: 'Please check the highlighted fields.', fieldErrors };
    }
    if (error instanceof RuleError) return { ok: false, error: error.message };
    if (error instanceof ForbiddenError) {
      return { ok: false, error: "You don't have permission to do that." };
    }
    if (error instanceof NotFoundError) {
      return { ok: false, error: 'This record no longer exists.' };
    }

    console.error(error);
    return { ok: false, error: 'Something went wrong. Please try again.' };
  }
}
