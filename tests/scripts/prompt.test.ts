import { EventEmitter } from 'node:events';
import { expect, it } from 'vitest';
import { CancelledError, readLine } from '../../scripts/prompt';

/** A stand-in for a keyboard and screen. */
function fakeTerminal() {
  const shown: string[] = [];
  const stdin = Object.assign(new EventEmitter(), {
    raw: false,
    setRawMode(value: boolean) {
      stdin.raw = value;
    },
    resume() {},
    pause() {},
    setEncoding() {},
  });
  const stdout = {
    write(text: string) {
      shown.push(text);
    },
  };
  return {
    stdin,
    stdout,
    type: (keys: string) => stdin.emit('data', keys),
    screen: () => shown.join(''),
  };
}

it('returns the typed line and shows it', async () => {
  const t = fakeTerminal();
  const answer = readLine('Name: ', { echo: true, stdin: t.stdin, stdout: t.stdout });
  t.type('Ash');
  t.type('a\r');
  expect(await answer).toBe('Asha');
  expect(t.screen()).toBe('Name: Asha\n');
});

it('never shows a hidden answer', async () => {
  const t = fakeTerminal();
  const answer = readLine('Password: ', { echo: false, stdin: t.stdin, stdout: t.stdout });
  t.type('s3cret-pass\r');
  expect(await answer).toBe('s3cret-pass');
  expect(t.screen()).toBe('Password: \n');
});

it('backspace removes the last character', async () => {
  const t = fakeTerminal();
  const answer = readLine('Password: ', { echo: false, stdin: t.stdin, stdout: t.stdout });
  t.type('abx\u007fc\n');
  expect(await answer).toBe('abc');
});

it('ignores anything typed after Enter', async () => {
  const t = fakeTerminal();
  const answer = readLine('Name: ', { echo: true, stdin: t.stdin, stdout: t.stdout });
  t.type('one\rtwo');
  expect(await answer).toBe('one');
});

it('switches the keyboard to key-by-key mode only while it is reading', async () => {
  const t = fakeTerminal();
  const answer = readLine('Name: ', { echo: true, stdin: t.stdin, stdout: t.stdout });
  expect(t.stdin.raw).toBe(true);
  t.type('x\r');
  await answer;
  expect(t.stdin.raw).toBe(false);
  expect(t.stdin.listenerCount('data')).toBe(0);
});

it('Ctrl+C cancels', async () => {
  const t = fakeTerminal();
  const answer = readLine('Name: ', { echo: true, stdin: t.stdin, stdout: t.stdout });
  t.type('ab\u0003');
  await expect(answer).rejects.toBeInstanceOf(CancelledError);
  expect(t.stdin.raw).toBe(false);
});
