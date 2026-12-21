import type { TaskSummary } from '@/server/tasks/service';
import { TaskRow } from './task-row';

type TaskRowsProps = {
  tasks: TaskSummary[];
  /** Where each row's card leads. */
  hrefFor: (task: TaskSummary) => string;
  /** Today in the business time zone. */
  today: string;
  selectedId?: string;
  /** What the rows sit on: the grey list panel (the default) or a white card. */
  on?: 'panel' | 'card';
};

/** A list of tasks, one row each, in the order given. Drawn on the server. */
export function TaskRows({ tasks, hrefFor, today, selectedId, on }: TaskRowsProps) {
  return (
    <ul className="flex flex-col gap-2">
      {tasks.map((task) => (
        <li key={task.id}>
          <TaskRow
            task={task}
            href={hrefFor(task)}
            today={today}
            selected={task.id === selectedId}
            on={on}
          />
        </li>
      ))}
    </ul>
  );
}
