import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { defineConfig } from 'vitest/config';

// Tests always run against the throwaway crm_test database, whatever the
// shell's own environment says.
const testEnv = parseEnv(readFileSync('.env.test', 'utf8')) as Record<string, string>;
Object.assign(process.env, testEnv);

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/global-setup.ts'],
    // Every test file shares one database, so files run one at a time.
    fileParallelism: false,
    env: testEnv,
  },
});
