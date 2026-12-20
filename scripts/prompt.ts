// Asking a question at the keyboard, optionally without showing the answer.

/** The parts of a keyboard this needs (process.stdin has them). */
export type KeyboardInput = {
  setRawMode(mode: boolean): unknown;
  resume(): unknown;
  pause(): unknown;
  setEncoding(encoding: 'utf8'): unknown;
  on(event: 'data', listener: (chunk: string) => void): unknown;
  off(event: 'data', listener: (chunk: string) => void): unknown;
};

/** The part of a screen this needs (process.stdout has it). */
export type ScreenOutput = { write(text: string): unknown };

/** Thrown when the person presses Ctrl+C instead of answering. */
export class CancelledError extends Error {
  constructor() {
    super('Cancelled.');
    this.name = 'CancelledError';
  }
}

const ENTER = new Set(['\r', '\n', '\u0004']);
const CTRL_C = '\u0003';
const BACKSPACE = new Set(['\u007f', '\b']);

/**
 * Writes the question and reads one line, key by key. With `echo: false`
 * nothing that is typed reaches the screen.
 */
export function readLine(
  question: string,
  opts: { echo: boolean; stdin?: KeyboardInput; stdout?: ScreenOutput },
): Promise<string> {
  const stdin: KeyboardInput = opts.stdin ?? process.stdin;
  const stdout: ScreenOutput = opts.stdout ?? process.stdout;

  return new Promise((resolve, reject) => {
    let value = '';
    let done = false;

    const finish = () => {
      done = true;
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off('data', onData);
      stdout.write('\n');
    };

    const onData = (chunk: string) => {
      for (const key of chunk) {
        if (done) return;
        if (ENTER.has(key)) {
          finish();
          resolve(value);
        } else if (key === CTRL_C) {
          finish();
          reject(new CancelledError());
        } else if (BACKSPACE.has(key)) {
          if (value.length > 0) {
            value = value.slice(0, -1);
            if (opts.echo) stdout.write('\b \b');
          }
        } else if (key >= ' ') {
          value += key;
          if (opts.echo) stdout.write(key);
        }
      }
    };

    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    stdin.on('data', onData);
  });
}
