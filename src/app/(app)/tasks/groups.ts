import { DUE_GROUP_LABELS, DUE_GROUPS, dueGroup, type DueGroup } from '@/lib/dates';
import type { TaskSummary } from '@/server/tasks/service';

export type TaskGroup = { id: DueGroup | 'completed'; label: string; tasks: TaskSummary[] };

/**
 * Tasks under when they are due, seen from `today`: Overdue, Today, Next 7
 * days, Later, No date, and what is done last under Completed. A group with
 * nothing in it is left out; inside a group the order given is kept.
 */
export function groupTasks(tasks: TaskSummary[], today: string): TaskGroup[] {
  const open = new Map<DueGroup, TaskSummary[]>();
  const done: TaskSummary[] = [];
  for (const task of tasks) {
    if (task.status === 'done') {
      done.push(task);
      continue;
    }
    const id = dueGroup(task.dueDate, today);
    open.set(id, [...(open.get(id) ?? []), task]);
  }

  const groups: TaskGroup[] = [];
  for (const id of DUE_GROUPS) {
    const found = open.get(id);
    if (found) groups.push({ id, label: DUE_GROUP_LABELS[id], tasks: found });
  }
  if (done.length > 0) groups.push({ id: 'completed', label: 'Completed', tasks: done });
  return groups;
}
