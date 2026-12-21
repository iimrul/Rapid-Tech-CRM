import { revalidatePath } from 'next/cache';

/**
 * Has every signed-in page drawn again with fresh data. One change shows in
 * several sections at once (a finished task is on Home, My Work, its project
 * and its client), so each action redraws the whole signed-in app.
 * (With a type, the path is the route's folder, with its route group, not the
 * address.)
 */
export function redrawApp(): void {
  revalidatePath('/(app)', 'layout');
}
