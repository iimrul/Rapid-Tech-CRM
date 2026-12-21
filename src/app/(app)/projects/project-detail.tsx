'use client';

import { ChevronDown, ListPlus, Save, Trash } from 'lucide-react';
import Link from 'next/link';
import { useId, useState, useTransition, type ReactNode } from 'react';
import { answerOf } from '@/components/ui/answer-of';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Menu, type MenuItemSpec } from '@/components/ui/menu';
import { PillButton, PillLink } from '@/components/ui/pill-button';
import { StageBar } from '@/components/ui/stage-bar';
import { Tabs } from '@/components/ui/tabs';
import { useChangedFields } from '@/components/ui/use-changed-fields';
import { useSendForm } from '@/components/ui/use-send-form';
import { formatDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import type { Choice } from '@/lib/person-choices';
import {
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_TONES,
  SERVICE_TYPE_LABELS,
  STAGES,
} from '@/lib/project-stages';
import {
  deleteProjectAction,
  setProjectStageAction,
  setProjectStatusAction,
  updateProjectAction,
} from '@/server/projects/actions';
import type { ProjectDetail, ProjectStatusChange } from '@/server/projects/service';
import type { ActionResult } from '@/server/result';
import { ProjectFields } from './project-form';

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="truncate text-sm font-medium">{children}</dd>
    </div>
  );
}

/** The tabs of a project's page. Invoices is for admins only. */
export type ProjectTab = 'summary' | 'tasks' | 'activity' | 'comments' | 'files' | 'invoices';

type ProjectDetailViewProps = {
  /** As the service gave it: the budget is in it for an admin only. */
  project: ProjectDetail;
  /** The clients the project can be given to: the active ones, and the one it has now. */
  clients: Choice[];
  owners: Choice[];
  /** Only admins see Delete. The server checks again when it is used. */
  canDelete: boolean;
  tab: ProjectTab;
  /**
   * This page's own addresses, list filter included: where the tabs point.
   * Without an address for Invoices (anyone but an admin) there is no such tab.
   */
  tabHrefs: Record<Exclude<ProjectTab, 'invoices'>, string> & { invoices?: string };
  /** The budget beside what was invoiced and paid, as a card drawn on the server: admins only. */
  money?: ReactNode;
  /** What the open tab shows, when it is not Summary. Drawn on the server. */
  children?: ReactNode;
};

/** The right-hand panel for one project: action bar, header, stage bar and the tabs. */
export function ProjectDetailView({
  project,
  clients,
  owners,
  canDelete,
  tab,
  tabHrefs,
  money,
  children,
}: ProjectDetailViewProps) {
  // Other projects' pages may still be in the document, hidden, so the form's
  // id must be this page's own for the Save button to find the right form.
  const formId = useId();
  const [saved, setSaved] = useState(false);
  // The page's latest refusal, whichever button caused it. The next thing
  // that works clears it.
  const [problem, setProblem] = useState<string | null>(null);
  const [working, startTransition] = useTransition();

  // No budget at all for anyone but an admin: then there is no field either.
  const budget =
    project.budget === undefined
      ? undefined
      : project.budget === null
        ? ''
        : formatMoney(project.budget);
  // What is stored, as one string: the form is rebuilt when it changes, and a
  // save sends only the fields changed on this page (see useChangedFields).
  const fields = useChangedFields(
    JSON.stringify([
      project.name,
      project.clientId,
      project.serviceType,
      project.startDate,
      project.dueDate,
      project.ownerId,
      project.description,
      budget ?? null,
    ]),
  );
  const details = useSendForm(
    async (form) => {
      const result = await answerOf(() =>
        updateProjectAction(project.id, fields.onlyChanged(form)),
      );
      setProblem(result.ok ? null : result.error);
      return result;
    },
    () => {
      setSaved(true);
      fields.clear();
    },
  );

  function noteChange(field: string) {
    setSaved(false);
    fields.noteChange(field);
  }

  /** Asks the server for something and shows what it answered. */
  function ask(action: () => Promise<ActionResult>) {
    startTransition(async () => {
      const result = await answerOf(action);
      setProblem(result.ok ? null : result.error);
    });
  }

  function chooseStage(stage: number) {
    if (stage === project.stage) return;
    ask(() => setProjectStageAction(project.id, stage));
  }

  const setStatus = (to: ProjectStatusChange) => () =>
    ask(() => setProjectStatusAction(project.id, to));

  async function deleteProject() {
    // When the project is deleted, the server sends the browser back to the list.
    const result = await answerOf(() => deleteProjectAction(project.id));
    setProblem(result.ok ? null : result.error);
  }

  const stopped = project.status === 'on_hold' || project.status === 'cancelled';
  const statusItems: MenuItemSpec[] = stopped
    ? [{ label: 'Resume', onSelect: setStatus('resumed') }]
    : [
        { label: 'Put on hold', onSelect: setStatus('on_hold') },
        { label: 'Cancel project', tone: 'danger', onSelect: setStatus('cancelled') },
      ];

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {tab === 'summary' ? (
          <PillButton
            type="submit"
            form={formId}
            variant="primary"
            icon={Save}
            disabled={details.pending}
          >
            Save
          </PillButton>
        ) : null}
        <PillLink href={`/tasks/new?project=${project.id}`} icon={ListPlus}>
          New task
        </PillLink>
        <Menu
          align="start"
          trigger={
            <PillButton icon={ChevronDown} disabled={working}>
              Status
            </PillButton>
          }
          items={statusItems}
        />
        {canDelete ? (
          <ConfirmDialog
            trigger={<PillButton icon={Trash}>Delete</PillButton>}
            title="Delete this project?"
            description="The project, its tasks, and their comments and files will be removed. This cannot be undone."
            confirmLabel="Delete project"
            tone="danger"
            onConfirm={deleteProject}
          />
        ) : null}
        {saved && !problem ? (
          <p role="status" className="ml-2 text-sm text-teal-deep">
            Saved.
          </p>
        ) : null}
      </div>

      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}

      <header className="flex flex-wrap items-center gap-x-8 gap-y-4">
        {/* Wide enough for a name by itself: on a phone the facts move underneath. */}
        <div className="flex min-w-0 flex-[1_1_16rem] items-center gap-4">
          <Avatar name={project.name} size="lg" />
          <h1 className="min-w-0 text-3xl font-medium break-words">{project.name}</h1>
        </div>
        <div
          role="group"
          aria-label="Project facts"
          className="flex flex-wrap items-center gap-x-8 gap-y-2"
        >
          <Badge tone={PROJECT_STATUS_TONES[project.status]}>
            {PROJECT_STATUS_LABELS[project.status]}
          </Badge>
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            <Fact label="Client">
              <Link href={`/clients/${project.clientId}`} className="underline underline-offset-2">
                {project.clientName}
              </Link>
            </Fact>
            <Fact label="Kind of work">{SERVICE_TYPE_LABELS[project.serviceType]}</Fact>
            <Fact label="Owner">{project.ownerName ?? 'No owner'}</Fact>
            <Fact label="Due">{project.dueDate ? formatDate(project.dueDate) : 'No due date'}</Fact>
          </dl>
        </div>
      </header>

      {/* The bar shows the stage the server holds; a click waits for its answer. */}
      <StageBar
        label="Stage"
        stages={STAGES[project.serviceType]}
        current={project.stage}
        onSelect={chooseStage}
        disabled={working}
      />

      <Tabs
        tabs={[
          { id: 'summary', label: 'Summary', href: tabHrefs.summary },
          { id: 'tasks', label: 'Tasks', href: tabHrefs.tasks },
          { id: 'activity', label: 'Activity', href: tabHrefs.activity },
          { id: 'comments', label: 'Comments', href: tabHrefs.comments },
          { id: 'files', label: 'Files', href: tabHrefs.files },
          ...(tabHrefs.invoices === undefined
            ? []
            : [{ id: 'invoices', label: 'Invoices', href: tabHrefs.invoices }]),
        ]}
        activeId={tab}
      />

      {/* Kept in place while another tab is open, so nothing typed here is lost by looking there. */}
      <div hidden={tab !== 'summary'} className="grid items-start gap-4 xl:grid-cols-2">
        <form
          id={formId}
          key={fields.formKey}
          onSubmit={details.submit}
          onInput={(event) => noteChange((event.target as { name?: string }).name ?? '')}
        >
          <Card title="Details">
            <div className="flex flex-col gap-5">
              <ProjectFields
                values={project}
                clients={clients}
                owners={owners}
                kindHint="Changing this starts the project again at the first stage."
                budget={budget}
                errors={details.errors}
              />
            </div>
          </Card>
        </form>

        <div className="flex flex-col gap-4">
          <Card title="Progress">
            <p className="text-sm">
              {project.taskCount === 0
                ? 'No tasks yet.'
                : `${project.tasksDone} of ${project.taskCount} tasks done`}
            </p>
          </Card>
          {money}
        </div>
      </div>

      {tab === 'summary' ? null : children}
    </>
  );
}
