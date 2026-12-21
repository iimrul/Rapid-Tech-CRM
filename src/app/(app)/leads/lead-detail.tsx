'use client';

import { ListPlus, Save, Trash } from 'lucide-react';
import Link from 'next/link';
import { useId, useLayoutEffect, useState, useTransition, type ReactNode } from 'react';
import { answerOf } from '@/components/ui/answer-of';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { PillButton, PillLink } from '@/components/ui/pill-button';
import { StageBar } from '@/components/ui/stage-bar';
import { Tabs } from '@/components/ui/tabs';
import { useChangedFields } from '@/components/ui/use-changed-fields';
import { useSendForm } from '@/components/ui/use-send-form';
import {
  LEAD_SOURCE_LABELS,
  LEAD_STAGE_LABELS,
  LEAD_STAGE_TONES,
  LEAD_STAGES,
  leadName,
  passedStages,
} from '@/lib/lead-stages';
import { formatMoney } from '@/lib/money';
import type { Choice } from '@/lib/person-choices';
import {
  deleteLeadAction,
  setLeadStageAction,
  updateLeadAction,
  winLeadAction,
} from '@/server/leads/actions';
import type { LeadDetail } from '@/server/leads/service';
import type { ActionResult } from '@/server/result';
import { LeadFields } from './lead-form';
import { LostDialog } from './lost-dialog';
import { ChangeClientDialog, WinDialog } from './win-dialog';

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="truncate text-sm font-medium">{children}</dd>
    </div>
  );
}

export type LeadTab = 'summary' | 'tasks' | 'activity' | 'comments' | 'files';

type LeadDetailViewProps = {
  /** As the service gave it: the estimated value is in it for an admin only. */
  lead: LeadDetail;
  owners: Choice[];
  /** The active clients, by id and name: who the lead may be won into, or moved to once won. */
  clients: Choice[];
  /** Only admins see Delete. The server checks again when it is used. */
  canDelete: boolean;
  tab: LeadTab;
  /** This page's own addresses, list filter included: where the tabs point. */
  tabHrefs: Record<LeadTab, string>;
  /** What the open tab shows, when it is not Summary. Drawn on the server. */
  children?: ReactNode;
};

/** The right-hand panel for one lead: action bar, header, stage bar and the tabs. */
export function LeadDetailView({
  lead,
  owners,
  clients,
  canDelete,
  tab,
  tabHrefs,
  children,
}: LeadDetailViewProps) {
  // Other leads' pages may still be in the document, hidden, so the form's
  // id must be this page's own for the Save button to find the right form.
  const formId = useId();
  const [saved, setSaved] = useState(false);
  // The page's latest refusal, whichever button caused it. The next thing
  // that works clears it.
  const [problem, setProblem] = useState<string | null>(null);
  const [working, startTransition] = useTransition();
  const [asking, setAsking] = useState<'win' | 'win-again' | 'lose' | 'change-client' | null>(
    null,
  );

  // A page that was visited is kept, hidden, so that going back to it is
  // instant. A dialog left open should not be waiting there on return.
  useLayoutEffect(() => () => setAsking(null), []);

  // No value at all for anyone but an admin: then there is no field either.
  const value =
    lead.estimatedValue === undefined
      ? undefined
      : lead.estimatedValue === null
        ? ''
        : formatMoney(lead.estimatedValue);
  // What is stored, as one string: the form is rebuilt when it changes, and a
  // save sends only the fields changed on this page (see useChangedFields).
  const fields = useChangedFields(
    JSON.stringify([
      lead.contactName,
      lead.company,
      lead.email,
      lead.phone,
      lead.source,
      lead.services,
      lead.ownerId,
      lead.notes,
      value ?? null,
    ]),
  );
  const details = useSendForm(
    async (form) => {
      const result = await answerOf(() => updateLeadAction(lead.id, fields.onlyChanged(form)));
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

  function chooseStage(index: number) {
    const next = LEAD_STAGES[index];
    if (next === 'won') {
      // A lead won before and reopened goes back to its client; any other asks who it became.
      if (lead.stage !== 'won') setAsking(lead.clientId ? 'win-again' : 'win');
      return;
    }
    // On a lost lead this changes why it was lost.
    if (next === 'lost') return setAsking('lose');
    if (next !== lead.stage) ask(() => setLeadStageAction(lead.id, next));
  }

  async function winAgain() {
    const result = await answerOf(() => winLeadAction(lead.id, new FormData()));
    setProblem(result.ok ? null : result.error);
  }

  async function deleteLead() {
    // When the lead is deleted, the server sends the browser back to the list.
    const result = await answerOf(() => deleteLeadAction(lead.id));
    setProblem(result.ok ? null : result.error);
  }

  const name = leadName(lead);
  const client = lead.clientId ? (
    <Link href={`/clients/${lead.clientId}`} className="underline underline-offset-2">
      {lead.clientName}
    </Link>
  ) : null;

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
        <PillLink href={`/tasks/new?lead=${lead.id}`} icon={ListPlus}>
          New task
        </PillLink>
        {canDelete ? (
          <ConfirmDialog
            trigger={<PillButton icon={Trash}>Delete</PillButton>}
            title="Delete this lead?"
            description="The lead, its tasks, and their comments and files will be removed. This cannot be undone."
            confirmLabel="Delete lead"
            tone="danger"
            onConfirm={deleteLead}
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
          <Avatar name={name} size="lg" />
          <h1 className="min-w-0 text-3xl font-medium break-words">{name}</h1>
        </div>
        <div
          role="group"
          aria-label="Lead facts"
          className="flex flex-wrap items-center gap-x-8 gap-y-2"
        >
          <Badge tone={LEAD_STAGE_TONES[lead.stage]}>{LEAD_STAGE_LABELS[lead.stage]}</Badge>
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            <Fact label="Contact">{lead.contactName}</Fact>
            <Fact label="Owner">{lead.ownerName ?? 'No owner'}</Fact>
            <Fact label="Source">{lead.source ? LEAD_SOURCE_LABELS[lead.source] : 'Not known'}</Fact>
            {client ? <Fact label="Client">{client}</Fact> : null}
          </dl>
        </div>
      </header>

      {/* The bar shows the stage the server holds; a click waits for its answer. */}
      <StageBar
        label="Stage"
        stages={LEAD_STAGES.map((stage) => LEAD_STAGE_LABELS[stage])}
        current={LEAD_STAGES.indexOf(lead.stage)}
        passed={passedStages(lead.stage)}
        onSelect={chooseStage}
        disabled={working}
      />

      <WinDialog
        lead={lead}
        clients={clients}
        open={asking === 'win'}
        onOpenChange={(open) => setAsking(open ? 'win' : null)}
      />
      <ChangeClientDialog
        lead={lead}
        clients={clients}
        open={asking === 'change-client'}
        onOpenChange={(open) => setAsking(open ? 'change-client' : null)}
      />
      <ConfirmDialog
        title="Mark this lead as won?"
        description={`It stays linked to ${lead.clientName ?? 'its client'}.`}
        confirmLabel="Mark as won"
        onConfirm={winAgain}
        open={asking === 'win-again'}
        onOpenChange={(open) => setAsking(open ? 'win-again' : null)}
      />
      <LostDialog
        leadId={lead.id}
        reason={lead.lostReason}
        open={asking === 'lose'}
        onOpenChange={(open) => setAsking(open ? 'lose' : null)}
      />

      <Tabs
        tabs={[
          { id: 'summary', label: 'Summary', href: tabHrefs.summary },
          { id: 'tasks', label: 'Tasks', href: tabHrefs.tasks },
          { id: 'activity', label: 'Activity', href: tabHrefs.activity },
          { id: 'comments', label: 'Comments', href: tabHrefs.comments },
          { id: 'files', label: 'Files', href: tabHrefs.files },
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
              <LeadFields values={lead} owners={owners} value={value} errors={details.errors} />
            </div>
          </Card>
        </form>

        <Card title="Outcome">
          <div className="flex flex-col gap-2 text-sm">
            {lead.stage === 'won' ? (
              <>
                <p>
                  {client ? <>Won: {client} is the client.</> : 'Won. Its client has since been deleted.'}
                </p>
                <div>
                  <PillButton onClick={() => setAsking('change-client')}>
                    {client ? 'Change client' : 'Choose a client'}
                  </PillButton>
                </div>
              </>
            ) : lead.stage === 'lost' ? (
              <>
                <p>Lost, because:</p>
                <p className="whitespace-pre-line text-ink-soft">{lead.lostReason}</p>
              </>
            ) : (
              <p>
                Still open: mark it as won or lost on the bar above when it is decided.
                {client ? <> It was won before, for {client}.</> : null}
              </p>
            )}
            <p className="text-ink-soft">
              {lead.openTasks === 0
                ? 'No open follow-up tasks.'
                : `${lead.openTasks} open follow-up ${lead.openTasks === 1 ? 'task' : 'tasks'}.`}
            </p>
          </div>
        </Card>
      </div>

      {tab === 'summary' ? null : children}
    </>
  );
}
