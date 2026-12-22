// Slows down password guessing. Within 15 minutes, after 5 failed sign-ins for
// one email from one address, the next try for that email from that address is
// refused without the password being checked, until the oldest of those
// failures is 15 minutes old. The same goes for an email with 20 failures from
// all addresses together, and for an address with 20 failures for all emails
// together. A right password clears the count of its email at its address.
//
// The 5 are counted for an email at an address, not for the email alone:
// otherwise anyone who knew a person's email could keep that person out, from
// anywhere, by guessing wrong on purpose.
//
// A try is counted as failed the moment it arrives, before its password is
// checked, and taken back if the password turns out right. Counted only
// afterwards, tries sent in the same instant would all be checked before any
// of them was counted.
//
// Kept in this server's memory: there is one server, and a restart (a new
// version going live, or the server's own restart after an update) clears the
// counts.

const WINDOW_MS = 15 * 60_000;
const MAX_PER_EMAIL_AT_ADDRESS = 5;
const MAX_PER_EMAIL = 20;
const MAX_PER_ADDRESS = 20;
/** With more names than this, the expired ones are swept out. */
const SWEEP_ABOVE = 10_000;

export const TOO_MANY_ATTEMPTS = (minutes: number): string =>
  `Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;

/** The name an email's tries at an address are kept under. No address holds a line break. */
const emailAtAddress = (email: string, address: string | null): string =>
  `at ${address ?? ''}\n${email}`;

export class SignInThrottle {
  /** When the counted tries kept under each name began, within the window. */
  readonly #tries = new Map<string, number[]>();

  /**
   * Whole minutes to wait before a try made at `now`; 0 when it may go ahead.
   * A try that may go ahead is counted as failed at once; `succeeded` or
   * `notAGuess`, given the same `now`, takes it back. A refused try is not
   * counted: nothing was checked.
   */
  begin(email: string, address: string | null, now: number): number {
    const limits: [name: string, max: number][] = [
      [emailAtAddress(email, address), MAX_PER_EMAIL_AT_ADDRESS],
      [`email ${email}`, MAX_PER_EMAIL],
    ];
    if (address) limits.push([`address ${address}`, MAX_PER_ADDRESS]);

    const wait = Math.max(...limits.map(([name, max]) => this.#wait(name, max, now)));
    if (wait > 0) return Math.ceil(wait / 60_000);

    for (const [name] of limits) this.#add(name, now);
    if (this.#tries.size > SWEEP_ABOVE) {
      for (const name of [...this.#tries.keys()]) this.#recent(name, now);
    }
    return 0;
  }

  /**
   * The try begun at `at` had the right password: the email's failures at this
   * address no longer count, and this try counts nowhere.
   */
  succeeded(email: string, address: string | null, at: number): void {
    this.#tries.delete(emailAtAddress(email, address));
    this.#remove(`email ${email}`, at);
    if (address) this.#remove(`address ${address}`, at);
  }

  /**
   * The try begun at `at` was no guess: the right password for a switched-off
   * account, or a check that itself broke. It no longer counts.
   */
  notAGuess(email: string, address: string | null, at: number): void {
    this.#remove(emailAtAddress(email, address), at);
    this.#remove(`email ${email}`, at);
    if (address) this.#remove(`address ${address}`, at);
  }

  /**
   * An admin gave this email's person a new password: the email's failures no
   * longer count, at any address, so the new password works at once.
   */
  forget(email: string): void {
    this.#tries.delete(`email ${email}`);
    for (const name of [...this.#tries.keys()]) {
      if (name.startsWith('at ') && name.slice(name.indexOf('\n') + 1) === email) {
        this.#tries.delete(name);
      }
    }
  }

  /** Milliseconds until `name` is under its limit again. */
  #wait(name: string, max: number, now: number): number {
    const times = this.#recent(name, now);
    if (times.length < max) return 0;
    return times[times.length - max] + WINDOW_MS - now;
  }

  #add(name: string, now: number): void {
    this.#tries.set(name, [...this.#recent(name, now), now]);
  }

  /** Takes back one try of `name` begun at `at`. */
  #remove(name: string, at: number): void {
    const times = this.#tries.get(name) ?? [];
    const index = times.indexOf(at);
    if (index < 0) return;
    if (times.length === 1) this.#tries.delete(name);
    else this.#tries.set(name, times.filter((_, i) => i !== index));
  }

  /** The tries of `name` still inside the window; older ones are forgotten. */
  #recent(name: string, now: number): number[] {
    const times = (this.#tries.get(name) ?? []).filter((at) => at > now - WINDOW_MS);
    if (times.length > 0) this.#tries.set(name, times);
    else this.#tries.delete(name);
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
