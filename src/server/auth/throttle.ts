// Slows down password guessing. After 5 failed sign-ins for one email, or 20
// from one address, within 15 minutes, the next try is refused without the
// password being checked, until the oldest of those failures is 15 minutes
// old. A right password clears the email's count.
//
// Kept in this server's memory: there is one server, and a restart (a new
// version going live) clears the counts.

const WINDOW_MS = 15 * 60_000;
const MAX_PER_EMAIL = 5;
const MAX_PER_ADDRESS = 20;
/** With more names than this, the expired ones are swept out. */
const SWEEP_ABOVE = 10_000;

export const TOO_MANY_ATTEMPTS = (minutes: number): string =>
  `Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;

export class SignInThrottle {
  /** When each email and each address last failed, within the window. */
  readonly #failures = new Map<string, number[]>();

  /** Whole minutes to wait before the next try; 0 when it may go ahead. */
  minutesToWait(email: string, address: string | null, now: number): number {
    let wait = this.#wait(`email ${email}`, MAX_PER_EMAIL, now);
    if (address) wait = Math.max(wait, this.#wait(`address ${address}`, MAX_PER_ADDRESS, now));
    return Math.ceil(wait / 60_000);
  }

  /** A wrong password, or an email with no account. */
  failed(email: string, address: string | null, now: number): void {
    this.#add(`email ${email}`, now);
    if (address) this.#add(`address ${address}`, now);
    if (this.#failures.size > SWEEP_ABOVE) {
      for (const key of [...this.#failures.keys()]) this.#recent(key, now);
    }
  }

  /** A right password: the email's failures no longer count. */
  succeeded(email: string): void {
    this.#failures.delete(`email ${email}`);
  }

  /** Milliseconds until `key` is under its limit again. */
  #wait(key: string, max: number, now: number): number {
    const times = this.#recent(key, now);
    if (times.length < max) return 0;
    return times[times.length - max] + WINDOW_MS - now;
  }

  #add(key: string, now: number): void {
    this.#failures.set(key, [...this.#recent(key, now), now]);
  }

  /** The failures of `key` still inside the window; older ones are forgotten. */
  #recent(key: string, now: number): number[] {
    const times = (this.#failures.get(key) ?? []).filter((at) => at > now - WINDOW_MS);
    if (times.length > 0) this.#failures.set(key, times);
    else this.#failures.delete(key);
    return times;
  }
}

/**
 * The visitor's address, from X-Forwarded-For. The last entry is the one the
 * server's own proxy (Caddy) wrote; anything before it came from the visitor.
 * Without a proxy in front, Next.js writes the connection's own address.
 */
export function addressOf(forwardedFor: string | null): string | null {
  const last = forwardedFor?.split(',').at(-1)?.trim();
  return last ? last : null;
}

// One for the whole server, even if this file is loaded more than once.
const shared = globalThis as typeof globalThis & { signInThrottle?: SignInThrottle };
export const signInThrottle: SignInThrottle = (shared.signInThrottle ??= new SignInThrottle());
