import { afterEach, expect, it, vi } from 'vitest';

/** The mailer as it is loaded with these settings. */
async function mailerWith(settings: Record<string, string>) {
  vi.resetModules();
  for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value);
  return import('@/server/mail/mailer');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

it('email counts as set up only with both SMTP_HOST and MAIL_FROM', async () => {
  const none = { SMTP_HOST: '', MAIL_FROM: '' };
  expect((await mailerWith(none)).mailConfigured()).toBe(false);
  expect((await mailerWith({ ...none, SMTP_HOST: 'smtp.example.test' })).mailConfigured()).toBe(
    false,
  );
  expect((await mailerWith({ ...none, MAIL_FROM: 'crm@example.test' })).mailConfigured()).toBe(
    false,
  );
  const both = { SMTP_HOST: 'smtp.example.test', MAIL_FROM: 'Rapid Tech CRM <crm@example.test>' };
  expect((await mailerWith(both)).mailConfigured()).toBe(true);
});
