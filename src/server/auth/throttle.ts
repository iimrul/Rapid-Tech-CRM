// Slows down password guessing. After 5 failed sign-ins for one email, or 20
// from one address, within 15 minutes, the next try is refused without the
// password being checked, until the oldest of those failures is 15 minutes
// old. A right password clears the email's count.
//
// A try is counted as failed the moment it arrives, before its password is
// checked, and taken back if the password turns out right. Counted only
// afterwards, tries sent in the same instant would all be checked before any
// of them was counted.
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
  /** When each email's and each address's counted tries began, within the window. */
  readonly #tries = new Map<string, number[]>();

  /**
   * Whole minutes to wait before a try made at `now`; 0 when it may go ahead.
   * A try that may go ahead is counted as failed at once; `succeeded` or
   * `notAGuess`, given the same `now`, takes it back. A refused try is not
   * counted: nothing was checked.
   */
  begin(email: string, address: string | null, now: number): number {
    let wait = this.#wait(`email ${email}`, MAX_PER_EMAIL, now);
    if (address) wait = Math.max(wait, this.#wait(`address ${address}`, MAX_PER_ADDRESS, now));
    if (wait > 0) return Math.ceil(wait / 60_000);

    this.#add(`email ${email}`, now);
    if (address) this.#add(`address ${address}`, now);
    if (this.#tries.size > SWEEP_ABOVE) {
      for (const key of [...this.#tries.keys()]) this.#recent(key, now);
    }
    return 0;
  }

  /** The try begun at `at` had the right password: the email's failures no longer count. */
  succeeded(email: string, address: string | null, at: number): void {
    this.#tries.delete(`email ${email}`);
    if (address) this.#remove(`address ${address}`, at);
  }

  /**
   * The try begun at `at` was no guess: the right password for a switched-off
   * account, or a check that itself broke. It no longer counts.
   */
  notAGuess(email: string, address: string | null, at: number): void {
    this.#remove(`email ${email}`, at);
    if (address) this.#remove(`address ${address}`, at);
  }

  /** Milliseconds until `key` is under its limit again. */
  #wait(key: string, max: number, now: number): number {
    const times = this.#recent(key, now);
    if (times.length < max) return 0;
    return times[times.length - max] + WINDOW_MS - now;
  }

  #add(key: string, now: number): void {
    this.#tries.set(key, [...this.#recent(key, now), now]);
  }

  /** Takes back one try of `key` begun at `at`. */
  #remove(key: string, at: number): void {
    const times = this.#tries.get(key) ?? [];
    const index = times.indexOf(at);
    if (index < 0) return;
    if (times.length === 1) this.#tries.delete(key);
    else this.#tries.set(key, times.filter((_, i) => i !== index));
  }

  /** The tries of `key` still inside the window; older ones are forgotten. */
  #recent(key: string, now: number): number[] {
    const times = (this.#tries.get(key) ?? []).filter((at) => at > now - WINDOW_MS);
    if (times.length > 0) this.#tries.set(key, times);
    else this.#tries.delete(key);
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
