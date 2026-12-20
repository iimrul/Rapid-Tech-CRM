import { expect, it } from 'vitest';
import { pool } from '@/db';
import { assertTestDatabase } from './helpers/db';

it('talks to the test database', async () => {
  const { rows } = await pool.query('select current_database() as name');
  expect(rows[0].name).toBe('crm_test');
});

it('refuses to wipe anything that is not a test database', () => {
  expect(() => assertTestDatabase('crm_dev')).toThrow('not a test database');
  expect(() => assertTestDatabase('crm_test')).not.toThrow();
  expect(() => assertTestDatabase('crm_e2e')).not.toThrow();
});
