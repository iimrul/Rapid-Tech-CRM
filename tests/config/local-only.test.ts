import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// On this PC nothing may listen beyond it: the local database's user and
// password are in this repository. Online, the app runs in its own container
// behind Caddy, with https and its own secrets (see deploy/).

const read = (path: string): string => readFileSync(path, 'utf8');

const THIS_PC_ONLY = /(?:--hostname|-H) 127\.0\.0\.1(?:\s|$)/;

it('the local database is published to this PC only', () => {
  const block = /^\s*ports:\s*\n((?:\s*-\s*.+\n)+)/m.exec(read('docker-compose.yml'));
  const published = (block?.[1] ?? '')
    .split('\n')
    .map((line) => line.replace(/^\s*-\s*/, '').replace(/["']/g, '').trim())
    .filter(Boolean);

  expect(published.length).toBeGreaterThan(0);
  for (const port of published) expect(port).toMatch(/^127\.0\.0\.1:\d+:\d+$/);
});

it('the app listens on this PC only, in development and when started', () => {
  const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
  expect(scripts.dev).toMatch(THIS_PC_ONLY);
  expect(scripts.start).toMatch(THIS_PC_ONLY);
});

it('the browser tests’ own server listens on this PC only', () => {
  const command = /command:\s*`([^`]+)`/.exec(read('playwright.config.ts'))?.[1] ?? '';
  expect(command).toMatch(THIS_PC_ONLY);
});
