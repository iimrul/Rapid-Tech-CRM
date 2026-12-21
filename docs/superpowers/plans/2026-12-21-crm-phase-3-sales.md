# Rapid Tech CRM — Phase 3: Sales Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Leads with a clickable pipeline (New → Contacted → Proposal sent → Won or Lost), winning a lead into a new or an existing client, reopening, and leads on Home, in search, on tasks, on the timeline and on the client page.

**Architecture:** A `leads` table beside clients and projects. A leads service owns every rule (stages, the lost reason, winning, the estimated value as money); actions stay thin. Tasks and the timeline gain a third link, to a lead. The screens follow the Projects pattern: `ListDetail`, link tabs, `StageBar`, `useChangedFields`, `answerOf`.

**Tech Stack:** As Phase 2: Next.js 16.5 (cacheComponents), React 19.3, TypeScript strict, Tailwind 4, Radix UI, drizzle-orm 0.45 on PostgreSQL 17, zod 4, vitest 5, Playwright 1.66.

**Spec:** `docs/superpowers/specs/2026-12-20-rapid-tech-crm-design.md` — sections 6 (permissions), 7.1 (menu), 7.3 (Home: Leads card), 7.5 (Leads), 7.6 (client page), 7.11 (activity), 7.14 (search, + New), 8 rule 7, 14 calls 3, 6 and 14.

## Global Constraints

Phase 2's constraints carry over unchanged. The ones this phase leans on, and its own:

- Services in `src/server/**` own the rules and take the `Viewer` first; actions are thin (`requireViewer` → `runAction` → `redrawApp`). Files under `src/server/` import nothing from `next/*` except `actions.ts`, `viewer.ts` and `redraw.ts`.
- Every page and action checks the signed-in person first (`requireViewer()` / `requireAdmin()`); every page that reads the session has a `loading.tsx` re-exporting `PageLoading`.
- A lead's **estimated value is money** (spec call 3): admins only, through `canSeeMoney` / `withoutMoney`. It is in no list, search hit, timeline line, Home card, task page or client page, for anyone. A value sent by a member, whatever it says (even empty), stops the request with `ForbiddenError`. Stored as whole minor units (`bigint`, `moneyToMinor`), never negative.
- Only admins delete leads (spec 6, rule 7). Members create and edit leads and win, lose and reopen them.
- Stages, in this order: New, Contacted, Proposal sent, Won, Lost. Sources: Referral, Website, Social media, Cold outreach, Other. Services: any of the three kinds of work (`SERVICE_TYPES`, `SERVICE_TYPE_LABELS`).
- The list is grouped by stage; Won and Lost are hidden unless asked for; filters for owner and kind of work.
- Lost asks for a reason (required, at most 500 characters). Moving a Lost lead back to an open stage clears the reason.
- Winning asks "new client" (prefilled: client name ← company or contact name, contact name, email, phone; creates the client and its main contact) or "existing client" (an active client; the lead's contact is offered as a new contact, ticked by default). A lead that already has a client (a reopened Won lead) is won into that client again without asking.
- Reopening a Won or Lost lead keeps its client link; nothing is deleted.
- A lead is called by its company when it has one, else by its contact's name (`leadName`).
- "Added this week" on Home is the last 7 days including today, counted in the business time zone (`businessTimeZone()`).
- Zod schemas have no `.default()`. A bad id in an address throws `NotFoundError` (pages show `notFound()`); a bad id chosen in a form field is refused with that field's message (`asChosenId`).
- Client calls to actions go through `answerOf` or `useSendForm`; edits send only changed fields (`useChangedFields`).
- Browser tests find things by role or `shown()`; the first menu or confirmation after arriving on a page is opened with `openAndChoose`; no test opens a dialog as its first action after `page.reload()`.
- Work on branch `phases-3-5`; commit with explicit file lists. Each task runs `pnpm lint`, `pnpm typecheck` and `pnpm test`, plus its own e2e spec files at desktop size when it touches screens.

## Review Focus

1. Two people win the same lead at the same moment (one picks a new client, the other an existing one): one client link results, no second client is created, and the later click finds the lead already won. → Task 3, `two wins at the same moment link one client`.
2. A member's browser never receives an estimated value: lead pages and tabs, the list, search, Home, the won client's page, a lead's task, the win dialog's data. → Task 2 service sweep, Task 6 browser sweep.
3. The client a Won lead points to is deleted (it had no projects): the lead stays Won without a link, and winning it again after reopening asks new or existing again. → Task 3, `a lead whose client was deleted is won like a new one`.
4. A crafted request sends a source, a service, a stage or an owner that is not one of the choices: a message under the field, never a crash or a stored odd value. → Task 2, `values that are not among the choices are refused`.
5. A lead is deleted while it has follow-up tasks and timeline lines; a task is moved from a lead to a project and back. → Task 1 (cascade) and Task 4 (moving the link).

---

### Task 1: The leads table, and links to leads from tasks and the timeline

**Files:**
- Create: `src/db/schema/service-type.ts`, `src/db/schema/sales.ts`, `src/lib/lead-stages.ts`, `drizzle/0003_*.sql` (generated)
- Modify: `src/db/schema/work.ts`, `src/db/schema/index.ts`
- Test: `tests/db/sales-tables.test.ts`, `tests/lib/lead-stages.test.ts`

**Interfaces:**
- Produces (`src/lib/lead-stages.ts`, safe in the browser):
  - `LEAD_STAGES = ['new','contacted','proposal_sent','won','lost'] as const`, `type LeadStage`
  - `OPEN_LEAD_STAGES = ['new','contacted','proposal_sent'] as const`, `type OpenLeadStage`
  - `LEAD_STAGE_LABELS: Record<LeadStage, string>` = New, Contacted, Proposal sent, Won, Lost
  - `LEAD_STAGE_TONES: Record<LeadStage, 'neutral' | 'lime' | 'teal' | 'danger'>` (won → teal, lost → danger, open → neutral)
  - `LEAD_SOURCES = ['referral','website','social_media','cold_outreach','other'] as const`, `type LeadSource`, `LEAD_SOURCE_LABELS` = Referral, Website, Social media, Cold outreach, Other
  - `leadName(lead: { company: string | null; contactName: string }): string`
- Produces (schema): `serviceType` moves to `service-type.ts` (same SQL enum); `leadStage`, `leadSource` enums; table `leads` (id, contactName, company, email, phone, source nullable, services `service_type[]` not null default `{}`, estimatedValue bigint mode number nullable with check `leads_value_not_negative`, ownerId → user, notes, stage default `new`, lostReason, clientId → clients **on delete set null**, createdById, createdAt, updatedAt; indexes on stage, owner_id, client_id); `tasks.leadId` → leads **on delete cascade** (index) and check `tasks_one_link` = `num_nonnulls(project_id, client_id, lead_id) <= 1`; `activity.leadId` → leads **on delete cascade** (index); `activity_kind` gains `lead_created`, `lead_stage_changed`, `lead_owner_changed`.

- [ ] **Step 1: Write the failing tests.** `tests/lib/lead-stages.test.ts`: the stage list and labels in order; `OPEN_LEAD_STAGES` is the first three; source labels; `leadName({ company: 'Acme', contactName: 'Sara Khan' })` is `'Acme'`, with `company: null` it is `'Sara Khan'`. `tests/db/sales-tables.test.ts` (inserts straight into the tables, like `tests/db/work-tables.test.ts`):
  - `a task can be linked to a lead, but not to a lead and a project` — the second insert rejects with a message containing `tasks_one_link`.
  - `deleting a lead deletes its tasks and its timeline lines`.
  - `deleting a client keeps the lead that was won into it, without the link` — `leads.client_id` is null afterwards.
  - `a negative estimated value is refused by the database` — message contains `leads_value_not_negative`.
  - `a lead's services hold any of the three kinds of work` — inserting `['web_software','it_support']` reads back the same array.
- [ ] **Step 2: Run** `pnpm vitest run tests/lib/lead-stages.test.ts tests/db/sales-tables.test.ts` — Expected: FAIL (modules and tables missing).
- [ ] **Step 3: Implement** the lib file and the schema. `sales.ts` imports `serviceType` from `./service-type` and `clients` from `./clients`; `work.ts` imports `serviceType` from `./service-type` and `leads` from `./sales` (no import cycle). `index.ts` exports all four schema files. Run `pnpm db:generate`, read the generated SQL (enum values added, check constraint dropped and re-added, new FKs with the right `ON DELETE`), then `pnpm db:migrate` for crm_dev and the same migrate for crm_test (the test setup migrates `crm_test` itself — confirm by the test run).
- [ ] **Step 4: Run** the two test files — Expected: PASS. Then `pnpm test` — Expected: all pass (Phase 2's db tests still pass with the third link).
- [ ] **Step 5: Commit** `feat: leads table, and lead links for tasks and the timeline` (the files above).

### Task 2: The leads service: add, list, open, edit, move, lose, delete

**Files:**
- Create: `src/server/leads/schema.ts`, `src/server/leads/service.ts`, `src/server/leads/forms.ts`, `src/server/leads/actions.ts`
- Modify: `src/server/activity/record.ts` (`ActivityRecord.leadId?: string | null`), `tests/money/member-sees-no-money.test.ts` (leads added to the sweep)
- Test: `tests/leads/service.test.ts`, `tests/leads/forms.test.ts`, `tests/leads/money.test.ts`

**Interfaces:**
- Consumes: Task 1's lib and schema; `moneyToMinor`; `withoutMoney`, `canSeeMoney`, `assertAdmin`; `recordActivity`, `nameOfPerson`; `asId`, `asChosenId`, `assertActivePerson`, `cleanSearch`, `asPlainText`.
- Produces (`src/server/leads/service.ts`):
  ```ts
  export type LeadSummary = { id: string; contactName: string; company: string | null; stage: LeadStage;
    services: ServiceType[]; ownerName: string | null; createdAt: Date };
  export type LeadDetail = LeadSummary & { email: string | null; phone: string | null; source: LeadSource | null;
    notes: string | null; lostReason: string | null; ownerId: string | null; clientId: string | null;
    clientName: string | null; clientStatus: ClientStatus | null; createdByName: string; updatedAt: Date;
    openTasks: number; estimatedValue?: number | null /* admins only */ };
  export type LeadFilter = { search?: string; ownerId?: string; service?: ServiceType; show?: 'open' | 'all'; clientId?: string };
  export type LeadInput = z.input<typeof leadSchema>; // contactName, company, email, phone, source, services: string[], ownerId, notes, estimatedValue
  listLeads(viewer, filter?: LeadFilter): Promise<LeadSummary[]>        // stage order, then newest first, then id
  getLead(viewer, id: string): Promise<LeadDetail>
  createLead(viewer, input: LeadInput): Promise<{ id: string }>         // stage New; line lead_created
  updateLead(viewer, id: string, input: Partial<LeadInput>): Promise<void>   // owner change → line lead_owner_changed
  setLeadStage(viewer, id: string, stage: OpenLeadStage): Promise<void>   // also reopens Won/Lost; line lead_stage_changed
  markLeadLost(viewer, id: string, reason: string): Promise<void>        // line lead_stage_changed
  deleteLead(viewer, id: string): Promise<void>                          // admins only
  countOpenLeadsByStage(viewer): Promise<Record<OpenLeadStage, number>>
  listLeadsAddedSince(viewer, since: string, timeZone: string): Promise<LeadSummary[]>  // newest first
  ```
- Produces (`actions.ts`): `createLeadAction(form)` (redirects to `/leads/{id}`), `updateLeadAction(leadId, form)`, `setLeadStageAction(leadId, stage)`, `markLeadLostAction(leadId, form)` (field `reason`), `deleteLeadAction(leadId)` (redirects to `/leads`). (`forms.ts`): `leadFromForm(form): LeadInput`, `leadChangesFromForm(form): Partial<LeadInput>`; `services` is read with `getAll`, dropping the empty marker `''` that the form always sends, so "none ticked" clears them.
- Lines carry `leadId` and the lead's current `clientId`; `detail` holds names only (`name`, or `from`/`to`), never the value.
- Messages: `Enter the contact’s name.` · `Choose where the lead came from.` · `Choose from the three kinds of work.` · `Choose New, Contacted or Proposal sent.` · `Say why the lead was lost.` · `Choose an active team member as owner.` · the value uses the budget's money rule and messages (`src/server/projects/schema.ts`).

- [ ] **Step 1: Write the failing tests** (`tests/leads/service.test.ts`, with `asViewer` and `resetDb`):
  - `a new lead starts at New, with its creator's line on the timeline`
  - `the list is grouped in stage order, newest first, and hides Won and Lost unless all are asked for`
  - `the list filters by owner, by kind of work, and by client`
  - `search finds a lead by contact name or company, in any capitals, with % and _ meaning themselves`
  - `a lead's services are kept in the order of the three kinds, without repeats`
  - `moving a lead writes one line; moving it to where it is does nothing`
  - `Won and Lost cannot be chosen as a plain stage` — `setLeadStage(..., 'won')` rejects with the stage message
  - `losing a lead needs a reason, keeps it, and moving it back clears it`
  - `a newly chosen owner must be active; one deactivated since may stay`
  - `changing the owner writes a line naming both people`
  - `values that are not among the choices are refused` — source `'tv'`, service `'catering'`, stage `'closed'`, owner `'not-a-person'`, each with its field's message
  - `only an admin deletes a lead, and its tasks go with it`; deleting an unknown id → `NotFoundError`
  - `the open leads are counted by stage` (a Won and a Lost lead are not counted)
  - `leads added since a day are counted by that day in the given time zone` — a lead whose `created_at` is set to `2026-12-14T18:30:00Z` is found for since `2026-12-15` in `Asia/Dhaka`, and not in `UTC`
  
  `tests/leads/money.test.ts`: `a member's lead comes back without an estimated value, an admin's with it` (`'estimatedValue' in lead` is false for the member) · `a member sending an estimated value is refused, even an empty one` (create and update) · `no list carries an estimated value, for anyone` (keys of `listLeads` and `listLeadsAddedSince` rows, as admin) · `a negative or too-long value is refused with the money message`. Add leads to `tests/money/member-sees-no-money.test.ts`'s sweep (a lead with value `8642097.53` and the trace regex it already uses).
  
  `tests/leads/forms.test.ts`: `leadFromForm reads every field and the ticked services without the empty marker` · `leadChangesFromForm carries only the fields sent` · `only the marker sent clears the services` · `the estimated value is carried only when the form has its field`.
- [ ] **Step 2: Run** `pnpm vitest run tests/leads tests/money` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** schema, service, forms and actions. Lock the lead row (`for update`) in every change so two changes never overlap; `setLeadStage` on the current stage returns without a line; `markLeadLost` on a Lost lead only updates the reason, without a second line.
- [ ] **Step 4: Run** the same tests — Expected: PASS; then `pnpm test` — all pass.
- [ ] **Step 5: Commit** `feat: the leads service: stages, lost reason, owner and estimated value`.

### Task 3: Winning a lead into a new or an existing client

**Files:**
- Modify: `src/server/clients/service.ts` (lift `insertClient(tx, viewer, input)` and `insertContact(tx, clientId, input)` out of `createClient` and `addContact`, which keep their behaviour), `src/server/leads/schema.ts`, `src/server/leads/service.ts`, `src/server/leads/forms.ts`, `src/server/leads/actions.ts`
- Test: `tests/leads/win.test.ts`, `tests/leads/forms.test.ts` (one more case)

**Interfaces:**
- Consumes: Task 2's lead row lock and line writing; `newClientSchema` / `contactSchema` rules for the new client's fields.
- Produces:
  ```ts
  export type WinChoice =
    | { client: 'new'; name: string; contactName: string; email?: string; phone?: string }
    | { client: 'existing'; clientId: string; addContact: boolean };
  winLead(viewer, id: string, choice: WinChoice): Promise<{ clientId: string }>
  winLeadAction(leadId: string, form: FormData): Promise<ActionResult<{ clientId: string }>>
  winChoiceFromForm(form: FormData): WinChoice   // fields: client ('new'|'existing'), name, contactName, email, phone, clientId, addContact ('on')
  ```
- Rules: the lead row is locked first. A lead already Won returns its client id and changes nothing. A lead with a client (reopened Won) is won into that client; the choice is not looked at. `new`: the client gets the lead's owner as owner while that person is active (else none), and the contact as its main contact; writes `client_created`. `existing`: the client must exist and be Active (`Choose an active client.`); `addContact` adds the lead's contact name, email and phone as a contact (a client's first contact becomes its main one). Then stage Won, `clientId` set, reason cleared, one `lead_stage_changed` line with the client's id.

- [ ] **Step 1: Write the failing tests** (`tests/leads/win.test.ts`):
  - `winning into a new client creates it with the lead's contact as main contact and links the lead`
  - `the new client's owner is the lead's owner while that person is active, else nobody`
  - `the new client's fields are checked like a client's` — empty name → field error `name`; bad email → field error `email`
  - `winning into an existing client links it and adds the contact when asked`
  - `winning into an existing client without adding the contact leaves its contacts alone`
  - `an inactive or unknown client is refused with 'Choose an active client.'`
  - `a reopened Won lead is won again into the same client without a new client`
  - `a lead whose client was deleted is won like a new one`
  - `a member can win a lead`
  - `two wins at the same moment link one client` — `twoConnectionsOpen()`, then a `new` and an `existing` win together; afterwards one link, and clients counted = the existing ones (+1 at most when `new` went first)
  - `winning a Won lead again changes nothing and returns its client`
  
  `tests/leads/forms.test.ts`: `winChoiceFromForm reads a new-client choice and an existing-client choice (addContact only when ticked)`.
- [ ] **Step 2: Run** `pnpm vitest run tests/leads tests/clients` — Expected: FAIL (winLead missing).
- [ ] **Step 3: Implement.** `insertClient` / `insertContact` take the transaction; `createClient` and `addContact` call them (their tests must still pass unchanged).
- [ ] **Step 4: Run** the same tests — Expected: PASS; `pnpm test` — all pass.
- [ ] **Step 5: Commit** `feat: winning a lead into a new or an existing client`.

### Task 4: The timeline, tasks and search know about leads

**Files:**
- Modify: `src/server/activity/service.ts`, `src/lib/activity-text.ts`, `src/server/tasks/schema.ts`, `src/server/tasks/service.ts`, `src/server/tasks/forms.ts`, `src/app/(app)/tasks/links.ts`, `src/app/(app)/tasks/open-task.ts`, `src/server/search/service.ts`
- Test: `tests/activity/service.test.ts`, `tests/lib/activity-text.test.ts`, `tests/tasks/service.test.ts`, `tests/tasks/forms.test.ts`, `tests/tasks/links.test.ts`, `tests/search/service.test.ts`

**Interfaces:**
- Consumes: Task 1 schema, Task 2 `listLeads`, `leadName`.
- Produces:
  - `ActivityScope = 'all' | { clientId } | { projectId } | { leadId }`; `ActivityEntry` gains `leadId: string | null` and `leadName: string | null` (the lead's name now).
  - `describeActivity`: `lead_created` → `added lead {detail.name ?? lead}`; `lead_stage_changed` → `moved {lead} from {from} to {to}`; `lead_owner_changed` → `changed the owner of {lead} from {from} to {to}`. `activityHref`: task, then project, then lead (`/leads/{id}`), then client.
  - Tasks: `TaskInput.leadId` (an optional link like the other two); `TaskSummary` gains `leadId`, `leadName`; `TaskDetail.linkedTo: 'project' | 'client' | 'lead' | null`; `TaskFilter.leadId?: string`; a lead's task writes its lines with `leadId` and the lead's `clientId`. One-link message becomes `Link a task to one project, client or lead.`; a missing lead → `Choose a lead from the list.`
  - `linkFromField('lead:<id>')` → `{ projectId: null, clientId: null, leadId: '<id>' }` (all three halves always present). `linkChoices(projects, clients, leads: { id; name; stage?: LeadStage }[])` adds `Lead · {name}` choices (` · won` / ` · lost` after a closed one). `linkValue` gives `lead:<id>`. `taskChoices(viewer, task, startedFrom)` offers open leads plus the one the task has or was started from.
  - `SearchResults.leads: SearchGroup` — matches contact name or company; title `leadName`, subtitle the stage label (with the contact's name when the title is the company: `Proposal sent · Sara Khan`), href `/leads/{id}`; Won and Lost found too.

- [ ] **Step 1: Write the failing tests** — activity: `a lead's lines are listed under the lead, newest first` · `the lead's name in a line is its name now`. activity-text: the three new sentences and the href order. tasks: `a task linked to a lead is listed under the lead with its name` · `a lead's task writes its lines with the lead` · `a task linked to a lead and a client is refused` · `an unknown lead is refused with 'Choose a lead from the list.'` · `a task moved from a lead to a project loses the lead`. forms/links: the `lead:` value both ways and the lead choices with their state. search: `leads are found by contact name and company, Won and Lost too` · `a lead hit has exactly id, title, subtitle and href`.
- [ ] **Step 2: Run** `pnpm vitest run tests/activity tests/lib tests/tasks tests/search` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same — Expected: PASS; `pnpm test` — all pass.
- [ ] **Step 5: Commit** `feat: tasks, the timeline and search link to leads`.

### Task 5: The Leads screens

**Files:**
- Create: `src/app/(app)/leads/{page.tsx,loading.tsx,filter.ts,lead-list.tsx,lead-form.tsx,lead-detail.tsx,win-dialog.tsx,lost-dialog.tsx}`, `src/app/(app)/leads/new/{page.tsx,loading.tsx}`, `src/app/(app)/leads/[id]/{page.tsx,loading.tsx}`
- Modify: `src/components/shell/menu.ts` (section `Sales` with `Leads` after My Work; New offers `Lead` first), `src/components/ui/stage-bar.tsx` (optional `passed?: (index: number) => boolean`, default `index < current`), `src/components/ui/use-changed-fields.ts` (`onlyChanged` keeps every value of a field, for the services), `src/app/(app)/tasks/new/page.tsx` (`?lead=` starts a lead's task), `e2e/helpers.ts` (`seedLead`)
- Test: `e2e/leads.spec.ts`, `tests/shell/menu.test.ts`, `tests/leads/filter.test.ts`

**Interfaces:**
- Consumes: Tasks 2–4 (services, actions, `taskChoices`, `listActivity({ leadId })`, `listTasks({ leadId })`).
- Produces: `readFilter(query)` / `withFilter(path, filter, extra?)` for `/leads` (`q`, `owner`, `type`, `show`); `seedLead(input: { contactName; company?; stage?: LeadStage; ownerId?; services?: ServiceType[]; estimatedValue?: string; clientId?: string }, as?: PersonKey): Promise<string>` in `e2e/helpers.ts`.
- Screens:
  - List: groups headed by stage with their count; card = lead name, the contact under it when the title is the company, services as badges, owner. Filters: Owner (Anyone + people), Kind of work (All kinds + three), Show (Open leads / All leads), and the search box. Empty: `No leads yet.`; with a filter or search: `No leads match.` Detail placeholder: `Select a lead` / `Or add one with New lead.`
  - New lead form (`/leads/new`): contact name, company, email, phone, source, the three kinds as checkboxes, estimated value (admins only), owner (defaults to the person adding), notes; Save / Cancel.
  - Lead page: action bar Save (Summary tab), `New task` (`/tasks/new?lead={id}`), Delete (admins; confirm `Delete this lead?` / `The lead and its tasks will be removed. This cannot be undone.`). Header: avatar, name; facts: stage badge, Contact, Owner, Source, and Client (a link) when linked.
  - Stage bar `Stage` with the five stages; an open stage → `setLeadStageAction`; **Won** → the win dialog, or when the lead has a client, a confirmation `Mark this lead as won?` / `It stays linked to {client}.`; **Lost** → the lost dialog. A Lost lead's bar does not show Won as passed.
  - Win dialog `Win this lead`: radio `A new client` (fields Client name, Contact name, Email, Phone, prefilled) / `An existing client` (select of active clients, checkbox `Add {contact} as a contact`, ticked); button `Mark as won`. Lost dialog `Mark this lead as lost`: textarea `Why was it lost?`; button `Mark as lost`.
  - Tabs Summary (Details form, and an `Outcome` card: the client link when Won, the reason when Lost), Tasks (the lead's tasks, `New task`), Activity (the lead's timeline). Typing on Summary survives a stage click and a tab switch.

- [ ] **Step 1: Write the failing tests.** `tests/shell/menu.test.ts`: the menu has `Sales` → `Leads` after My Work for both roles; New offers `Lead` first. `tests/leads/filter.test.ts`: `readFilter` keeps only known owners-as-text, kinds and shows; `withFilter` round-trips. `e2e/leads.spec.ts`:
  - `a lead added with New lead is listed under New and opens`
  - `the list groups by stage and shows Won and Lost only with All leads`
  - `the owner and kind-of-work filters narrow the list`
  - `moving a lead along the stage bar shows on its timeline`
  - `losing a lead asks why, shows the reason, and moving it back reopens it`
  - `winning into a new client creates the client with its contact, and each links to the other`
  - `winning into an existing client offers the lead's contact as a new contact`
  - `a reopened won lead is won again into the same client after one confirmation`
  - `a member sees no estimated value and no Delete; an admin sees both`
  - `typing in the details survives a stage click and a look at another tab`
  - `a follow-up task started from the lead is linked to it and listed on its Tasks tab`
  - `an unknown lead address shows the not-found page`
- [ ] **Step 2: Run** `pnpm vitest run tests/shell tests/leads` and `pnpm exec playwright test e2e/leads.spec.ts --project=desktop` — Expected: FAIL.
- [ ] **Step 3: Implement** the screens.
- [ ] **Step 4: Run** the same — Expected: PASS; then `pnpm test`; `pnpm exec playwright test e2e/leads.spec.ts e2e/shell.spec.ts e2e/tasks.spec.ts --project=desktop` — all pass.
- [ ] **Step 5: Commit** `feat: the Leads screens: pipeline, win and lose, follow-ups`.

### Task 6: Leads on Home, on the client page, in search — and the browser money sweep

**Files:**
- Modify: `src/app/(app)/home/page.tsx` (Leads card), `src/app/(app)/clients/[id]/page.tsx` and `src/app/(app)/clients/client-detail.tsx` (a `Leads` card on Summary listing the leads linked to the client), `src/app/(app)/search/page.tsx` (a Leads group, first), `src/components/tasks/task-row.tsx` and `src/app/(app)/tasks/task-detail.tsx` (a lead's task names and links its lead), `e2e/money.spec.ts`
- Test: `e2e/home.spec.ts`, `e2e/clients.spec.ts`, `e2e/search.spec.ts`, `e2e/tasks.spec.ts`, `e2e/money.spec.ts`

**Interfaces:**
- Consumes: `countOpenLeadsByStage`, `listLeadsAddedSince(viewer, addDays(today, -6), businessTimeZone())`, `listLeads({ clientId, show: 'all' })`, `SearchResults.leads`, `TaskSummary.leadName`.
- Home Leads card: three counts (New, Contacted, Proposal sent; each opens `/leads`), then `Added in the last 7 days` with each lead (name, contact, stage badge) or `No leads added in the last 7 days.`

- [ ] **Step 1: Write the failing tests:** home `Home counts open leads by stage and lists the leads added in the last 7 days` · clients `a client won from a lead links back to the lead` · search `search finds a lead and opens it` · tasks `a task linked to a lead names the lead and leads to it` · money: the sweep seeds a lead with estimated value `8,642,097.53` (admin), wins it into the client, adds a task to it, and visits `/leads`, `/leads?show=all`, `/leads/{id}`, its tasks and activity tabs, `/leads/new`, `/search?q=` + its company, `/clients/{won client}` — no response body for the member matches the trace.
- [ ] **Step 2: Run** `pnpm exec playwright test e2e/home.spec.ts e2e/clients.spec.ts e2e/search.spec.ts e2e/tasks.spec.ts e2e/money.spec.ts --project=desktop` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same — Expected: PASS; `pnpm test` — all pass.
- [ ] **Step 5: Commit** `feat: leads on Home, the client page, search and task pages`.

### Task 7: README and the full check

**Files:** Modify `README.md` (a "Phase 3: Sales" section: what is new, the winning and reopening rules, that the estimated value is admin-only).

- [ ] **Step 1:** Write the README section; commit `docs: what phase 3 adds and how it behaves`.
- [ ] **Step 2: Full check:** `pnpm lint` (0 problems), `pnpm typecheck` (0 errors), `pnpm test` (all pass), `pnpm e2e` (all pass at both sizes), `NEXT_DIST_DIR=.next/check pnpm build` (succeeds). Expected: every command exits 0.
