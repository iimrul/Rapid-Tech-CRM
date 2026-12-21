import { z } from 'zod';
import { TASK_PRIORITIES, TASK_STATUSES } from '@/lib/task-labels';
import { blankToNull, optionalDate, optionalText, requiredText } from '@/server/text-rules';

// What may be typed in about a task. The messages are shown under the fields
// as they are. (How text, empty fields and fields left out are treated is in
// text-rules.ts.) No defaults here: the service applies them on create, so an
// edit never writes a default over a stored value.

const CHOOSE_PRIORITY = 'Choose Low, Medium or High.';
const CHOOSE_STATUS = 'Choose To do, In progress or Done.';

export const taskPrioritySchema = z.enum(TASK_PRIORITIES, { error: CHOOSE_PRIORITY });
export const taskStatusSchema = z.enum(TASK_STATUSES, { error: CHOOSE_STATUS });

// A project, client or lead chosen in a select. An empty choice means "none".
// Whether it exists is the service's to check.
const optionalLink = () => z.string().trim().max(100).transform(blankToNull).nullable().optional();

export const taskSchema = z.object({
  title: requiredText(200, 'Enter what needs doing.'),
  description: optionalText(5000),
  // Whether it is an active person is the service's to check.
  assigneeId: requiredText(100, 'Choose who will do this.'),
  dueDate: optionalDate(),
  priority: z.string({ error: CHOOSE_PRIORITY }).pipe(taskPrioritySchema).optional(),
  status: z.string({ error: CHOOSE_STATUS }).pipe(taskStatusSchema).optional(),
  projectId: optionalLink(),
  clientId: optionalLink(),
  leadId: optionalLink(),
});

export const taskListStatusSchema = z.enum([...TASK_STATUSES, 'open', 'all'], {
  error: 'Choose a status.',
});

export type TaskInput = z.input<typeof taskSchema>;
