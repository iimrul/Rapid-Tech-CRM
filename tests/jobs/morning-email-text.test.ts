import { expect, it } from 'vitest';
import { morningEmailFor } from '@/server/jobs/morning-email';

const appUrl = 'https://crm.example.test';

it('the email greets the person, lists what is due today and overdue, and links each task', () => {
  const email = morningEmailFor({
    name: 'Sara Khan',
    today: '2026-12-21',
    appUrl,
    dueToday: [{ id: 'a1', title: 'Draft the sitemap', dueDate: '2026-12-21' }],
    overdue: [{ id: 'b2', title: 'Call the printer', dueDate: '2026-12-18' }],
  });
  expect(email.subject).toBe('Your tasks for 21 Dec 2026');
  expect(email.text).toContain('Good morning, Sara.');
  expect(email.text).toContain('Due today (1)');
  expect(email.text).toContain(`Draft the sitemap\n  ${appUrl}/tasks/a1`);
  expect(email.text).toContain('Overdue (1)');
  expect(email.text).toContain('Call the printer (due 18 Dec 2026)');
  expect(email.html).toContain(`<a href="${appUrl}/tasks/b2">Call the printer</a>`);
});

it('the email escapes titles and names, and leaves out an empty list', () => {
  const email = morningEmailFor({
    name: '<b>Mo</b>',
    today: '2026-12-21',
    appUrl: `${appUrl}/`,
    dueToday: [{ id: 'a1', title: 'Fix <script>alert("x")</script> & go', dueDate: '2026-12-21' }],
    overdue: [],
  });
  expect(email.html).not.toContain('<script>');
  expect(email.html).toContain('Fix &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; go');
  expect(email.html).toContain('Good morning, &lt;b&gt;Mo&lt;/b&gt;.');
  expect(email.html).toContain(`href="${appUrl}/tasks/a1"`);
  expect(email.text).not.toContain('Overdue');
  expect(email.html).not.toContain('Overdue');
});
