import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// The free server has 1 GB of memory: enough to run the CRM, not to build it.
// The PC builds it and sends the finished image (scripts/deploy.ps1). A build
// started on the server would take the live CRM down with it.

/** A file's lines, without the ones that are only a comment. */
const commands = (path: string): string =>
  readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => !/^\s*#/.test(line))
    .join('\n');

const SERVER_SCRIPTS = ['deploy/deploy.sh', 'deploy/backup.sh', 'deploy/restore.sh'];
const DAILY_JOB = 'deploy/systemd/rapid-tech-crm-daily.service';

it('the server never builds the app, nor looks for it on the internet', () => {
  const app = /^ {2}app:\n((?: {4}.*\n|\n)+)/m.exec(commands('deploy/compose.yaml'))?.[1] ?? '';
  expect(app).toMatch(/^ {4}image: rapid-tech-crm:latest$/m);
  expect(app).toMatch(/^ {4}pull_policy: never$/m);
  expect(app).not.toMatch(/^ {4}build:/m);

  for (const script of SERVER_SCRIPTS) expect(commands(script)).not.toMatch(/\bbuild\b/);
});

it('jobs on the server start without pnpm, which alone takes about 100 MB', () => {
  for (const file of [...SERVER_SCRIPTS, DAILY_JOB]) expect(commands(file)).not.toMatch(/pnpm/);
});

it('a new server gets swap, now and after a restart', () => {
  const setup = commands('deploy/setup-server.sh');
  expect(setup).toMatch(/\bswapon \/swapfile\b/);
  expect(setup).toMatch(/\/swapfile .*\bswap\b.*>> \/etc\/fstab/);
});
