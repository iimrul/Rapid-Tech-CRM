import { formatDate } from '@/lib/dates';
import type { MailMessage } from '@/server/mail/message';

// The morning email: a person's open tasks due today and overdue, each with a
// link to it. Plain text for every mail program, and simple HTML.

export type DueTask = { id: string; title: string; dueDate: string };

const escape = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export function morningEmailFor({
  name,
  today,
  appUrl,
  dueToday,
  overdue,
}: {
  name: string;
  today: string;
  appUrl: string;
  dueToday: DueTask[];
  overdue: DueTask[];
}): Omit<MailMessage, 'to'> {
  const base = appUrl.replace(/\/+$/, '');
  const firstName = name.trim().split(/\s+/)[0] || name;
  const link = (task: DueTask) => `${base}/tasks/${encodeURIComponent(task.id)}`;
  const sections = [
    { heading: 'Due today', tasks: dueToday, late: false },
    { heading: 'Overdue', tasks: overdue, late: true },
  ].filter((section) => section.tasks.length > 0);

  const text = [
    `Good morning, ${firstName}.`,
    ...sections.map((section) =>
      [
        `${section.heading} (${section.tasks.length})`,
        ...section.tasks.map(
          (task) =>
            `- ${task.title}${section.late ? ` (due ${formatDate(task.dueDate)})` : ''}\n  ${link(task)}`,
        ),
      ].join('\n'),
    ),
    'Rapid Tech CRM',
  ].join('\n\n');

  const html = [
    `<p>Good morning, ${escape(firstName)}.</p>`,
    ...sections.map(
      (section) =>
        `<h3>${section.heading} (${section.tasks.length})</h3><ul>${section.tasks
          .map(
            (task) =>
              `<li><a href="${escape(link(task))}">${escape(task.title)}</a>${
                section.late ? ` (due ${formatDate(task.dueDate)})` : ''
              }</li>`,
          )
          .join('')}</ul>`,
    ),
    '<p>Rapid Tech CRM</p>',
  ].join('\n');

  return { subject: `Your tasks for ${formatDate(today)}`, text, html };
}
