import { expect, it } from 'vitest';
import { groupTasks } from '@/app/(app)/tasks/groups';
import type { TaskStatus, TaskSummary } from '@/server/tasks/service';

const task = (title: string, dueDate: string | null, status: TaskStatus = 'todo'): TaskSummary => ({
  id: title,
  title,
  status,
  priority: 'medium',
  dueDate,
  assigneeId: 'u1',
  assigneeName: 'Mo Member',
  projectId: null,
  projectName: null,
  clientId: null,
  clientName: null,
  leadId: null,
  leadName: null,
});

it('puts open tasks under when they are due, and done ones last', () => {
  const groups = groupTasks(
    [
      task('Late', '2026-12-20'),
      task('Now', '2026-12-21'),
      task('Soon', '2026-12-28'),
      task('Far', '2026-12-29'),
      task('Whenever', null),
      task('Finished', '2026-12-01', 'done'),
    ],
    '2026-12-21',
  );
  expect(groups.map((g) => [g.id, g.label, g.tasks.map((t) => t.title)])).toEqual([
    ['overdue', 'Overdue', ['Late']],
    ['today', 'Today', ['Now']],
    ['next7', 'Next 7 days', ['Soon']],
    ['later', 'Later', ['Far']],
    ['none', 'No date', ['Whenever']],
    ['completed', 'Completed', ['Finished']],
  ]);
});

it('leaves out groups with nothing in them and keeps the order given', () => {
  const groups = groupTasks([task('B', '2026-12-21'), task('A', '2026-12-21')], '2026-12-21');
  expect(groups.map((g) => [g.id, g.tasks.map((t) => t.title)])).toEqual([['today', ['B', 'A']]]);
  expect(groupTasks([], '2026-12-21')).toEqual([]);
});

it('a task in progress is open, and a done task is never overdue', () => {
  const groups = groupTasks(
    [task('Started', '2026-12-20', 'in_progress'), task('Done late', '2026-12-20', 'done')],
    '2026-12-21',
  );
  expect(groups.map((g) => [g.id, g.tasks.map((t) => t.title)])).toEqual([
    ['overdue', ['Started']],
    ['completed', ['Done late']],
  ]);
});
