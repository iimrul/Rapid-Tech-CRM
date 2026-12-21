# Rapid Tech CRM — Phase 2 (Work) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The team runs its day from the CRM: projects that move along the stages of their kind of work, tasks that take one click to finish, a My Work list and a Home page that answer "what needs doing today", a search box, and a timeline of what happened.

**Architecture:** The same layers as Phase 1. Pages are server components that call services in `src/server/**`; a service owns every rule and permission check and takes the signed-in person (`Viewer`) first; server actions are thin wrappers. Three new tables: `projects`, `tasks`, `activity`. A timeline line is written inside the same database transaction as the change it describes. A project's budget is the first money field in the app: it leaves the server only in `getProject`'s answer to an admin.

**Tech Stack:** As installed in Phase 1: Next.js 16.5 (cacheComponents on), React 19, TypeScript strict, Tailwind CSS 4, Radix UI, `lucide-react`, PostgreSQL 17 in Docker, Drizzle ORM 0.45, Better Auth 1.7, Zod 4, Vitest 5, Playwright 1.66, pnpm, Node 22. No new libraries.

**Spec:** `docs/superpowers/specs/2026-12-20-rapid-tech-crm-design.md`. This plan implements build-order phase 2 (section 12): 7.3 Home (My day, Projects, Recent activity), 7.4 My Work, 7.7 Projects, 7.8 Tasks (without recurring tasks), 7.11 Activity, 7.14 Search and quick create, the Projects, Tasks and Activity tabs of 7.6, and rules 1, 2, 5, 6 and 7 of section 8.

**Scope:** Phase 2 of 6. Out of this phase: leads and their Home card (phase 3); invoices, money totals, the Settings screen and a currency sign (phase 4); comments, files, recurring tasks, the bell and the morning email (phase 5); going online (phase 6).

**Decided by the owner for this plan (21 Dec 2026):**
1. A client that has projects cannot be deleted. The delete is refused with "This client has projects, so it cannot be deleted. Set it to Inactive instead."
2. A client that is Inactive gets no new projects. It is not offered on the new-project form; its existing projects stay and can still be worked on.

## Global Constraints

- Work on the branch `phase-2-work`. Never commit on `main`. Never push: nothing in this plan talks to GitHub.
- Other sessions may be working in this folder. Commit with the file list of the task, never `git add -A`; never stash, reset or switch branches.
- The owner's ECC hooks stay on. When GateGuard refuses the first edit of a file or a command, state the facts it asks for and retry. `eslint.config.mjs` is protected and is not edited.
- Before writing framework code, read the guide for it under `node_modules/next/dist/docs/app/` (AGENTS.md). The ones this phase leans on: `guides/preserving-ui-state.md`, `guides/forms.md`, `guides/server-actions.md`, `api-reference/functions/revalidatePath.md`, `api-reference/file-conventions/page.md`. Where this plan spells a framework call, the installed version's guide wins; the tests are what must hold.
- No new dependencies. Node 22 and pnpm only.
- Every page and every server action requires a signed-in, active person, checked on the server: `requireViewer()` (or `requireAdmin()`) is the first call of each page and each action. Every page that reads who is signed in has a `loading.tsx` beside it that re-exports `PageLoading`.
- Money is admin-only everywhere (spec sections 5 and 8.1). The budget is the only money field in this phase. It is stored as a whole number of the smallest currency unit (8.2), it appears in no list, no search result and no timeline line for anyone, and no data type that reaches a member's browser carries it. Use `canSeeMoney` / `withoutMoney` from `src/server/auth/permissions.ts`.
- Members see and edit everything that is not money. Only admins delete clients and projects. A task is deleted by an admin or by the person who created it.
- People are never deleted. Someone deactivated after becoming owner or assignee stays on the record and the record can be saved without changing them; only a newly chosen person must be active.
- Dates such as due dates are plain dates, written `YYYY-MM-DD`, with no time of day. "Today" and "overdue" come from the business time zone (8.5), never from the server's or the browser's clock.
- Client-side calls to server actions go through `answerOf` (`src/components/ui/answer-of.ts`), directly or through `useSendForm`, so a lost connection shows a message and keeps what was typed.
- An edit sends only the fields that were changed on that screen (`useChangedFields`, Task 1), so saving one field never puts back an old copy of another.
- Pages that were visited stay in the document, hidden. So: a dialog's open state is owned by a component that closes it when its page is put away (`useLayoutEffect` cleanup); ids that tie a button to a form come from `useId`; browser tests find things by role, or filter by visibility with `shown()`.
- On the development server a dialog opened as the very first action after `page.reload()` can be shut again by React's strict mode. No test opens a dialog as its first action after a reload.
- Files under `src/server/` never import from `next/*`, except `actions.ts`, `viewer.ts` and `redraw.ts`, so Vitest can run the rest.
- Zod schemas carry no `.default()`: a create applies its defaults in the service, so an edit (the same schema, partial) never writes a default over a stored value.
- Any id that is not a well-formed uuid, and any well-formed id with no record, throws `NotFoundError` from a service. A page turns a `NotFoundError` into `notFound()`, which shows the not-found page inside the shell.
- Below 768 px wide the panels stack (spec 7.1): the list until a record is chosen, then its detail under a back link.
- The app is "Rapid Tech CRM". English only, light theme only, typeface Outfit.
- Each task ends with `pnpm lint`, `pnpm typecheck` and `pnpm test` passing before its commit; a task that touches screens also runs `pnpm e2e`. Commit messages end with the line `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

Inputs the spec implies but does not spell out. Each has a test in the task that owns the code.

1. **The day changes at midnight in the business time zone.** At 00:30 in Dhaka the server's UTC date is still yesterday; a task due "today" must be under Today, not Overdue or Next 7 days (Task 1 `todayIn`, Task 6 grouping).
2. **A budget typed the way people type money** (`1,500.50`, ` 1500 `, `0.29`) is stored exactly, and what is not an amount (`12.345`, `-5`, `abc`, a number too large) is refused with a message, never rounded or stored as nothing (Tasks 1, 3 and 5).
3. **The same click twice, or two people at once.** A double click on Done, or two people clicking different stages at the same moment, ends in one state and one timeline line per real change; a double click on Create makes one record (Tasks 3, 4, 5, 6).
4. **A date that cannot be** (`2026-02-30`) or a due date before the start date is refused with a message and nothing is saved, including when an edit changes only one of the two dates (Tasks 1, 3, 4, 5).
5. **Someone deactivated later.** A project's owner or a task's assignee who has since been deactivated still shows on the record, the record still saves, and nobody can newly choose them (Tasks 3, 4, 6).

## File Map

```
src/lib/dates.ts                       plain dates: today in a time zone, add days, due groups, formatting
src/lib/money.ts                       text to minor units and back
src/lib/project-stages.ts              service types, their stages, project statuses
src/lib/person-choices.ts              who can be chosen in a select (moved from clients/owners.ts)
src/lib/activity-text.ts               a timeline line in words, and where it links
src/env.ts                             + BUSINESS_TIME_ZONE
src/db/schema/work.ts                  projects, tasks, activity
src/server/shared.ts                   asId, asPlainText, cleanSearch, assertSignedIn, assertActivePerson, Transaction
src/server/text-rules.ts               the Zod building blocks every schema shares
src/server/today.ts                    the business time zone and its "today"
src/server/redraw.ts                   redrawApp()
src/server/activity/{record,service}.ts
src/server/projects/{schema,service,forms,actions}.ts
src/server/tasks/{schema,service,forms,actions}.ts
src/server/search/service.ts
src/components/ui/{stage-bar,auto-submit-select}.tsx, use-changed-fields.ts
src/components/activity/timeline.tsx
src/components/tasks/{task-row,task-rows}.tsx
src/components/shell/{menu.ts,top-bar.tsx,search-box.tsx}
src/app/(app)/projects/**              list, new, detail (Summary, Tasks, Activity)
src/app/(app)/tasks/**                 list, new, detail
src/app/(app)/my-work/**               my tasks, and one of them open
src/app/(app)/search/**                results grouped by kind
src/app/(app)/home/page.tsx            My day, Projects, Recent activity
src/app/(app)/clients/**               tabs Summary, Projects, Tasks, Activity
tests/**, e2e/**                       the checks, as each task lists them
```

---

### Task 1: Groundwork shared by every Phase 2 screen

**Files:**
- Create: `src/lib/{dates,money,project-stages,person-choices}.ts`, `src/server/{shared,text-rules,today,redraw}.ts`, `src/components/ui/use-changed-fields.ts`, `tests/helpers/people.ts`
- Modify: `src/env.ts`, `.env.example`, `.env.test`, `.env.e2e`, `src/server/clients/{schema,service,actions}.ts`, `src/app/(app)/clients/{client-detail,client-form}.tsx`, `src/app/(app)/clients/new/page.tsx`, `src/app/(app)/clients/[id]/page.tsx`, `src/components/ui/confirm-dialog.tsx`, `tests/helpers/db.ts`, `tests/clients/service.test.ts`
- Delete: `src/app/(app)/clients/owners.ts`, `tests/clients/owners.test.ts` (both moved)
- Test: `tests/lib/{dates,money,project-stages,person-choices}.test.ts`, `tests/server/today.test.ts`, `tests/env.test.ts`

**Interfaces:**
- Consumes: Phase 1 as it stands.
- Produces:
  - `src/lib/dates.ts`: `isPlainDate(value: string): boolean`; `todayIn(timeZone: string, now?: Date): string`; `addDays(date: string, days: number): string`; `type DueGroup = 'overdue' | 'today' | 'next7' | 'later' | 'none'`; `DUE_GROUPS: readonly DueGroup[]` (that order); `DUE_GROUP_LABELS: Record<DueGroup, string>` = Overdue, Today, Next 7 days, Later, No date; `dueGroup(dueDate: string | null, today: string): DueGroup`; `formatDate(date: string): string`; `formatDateTime(at: Date, timeZone: string): string`
  - `src/lib/money.ts`: `MAX_MONEY_MINOR = 9_999_999_999_999`; `moneyToMinor(text: string): number | null`; `formatMoney(minor: number): string`
  - `src/lib/project-stages.ts`: `SERVICE_TYPES = ['web_software', 'marketing_design', 'it_support'] as const`; `type ServiceType`; `SERVICE_TYPE_LABELS: Record<ServiceType, string>`; `STAGES: Record<ServiceType, readonly string[]>`; `LAST_STAGE = 4`; `stageName(type: ServiceType, stage: number): string`; `PROJECT_STATUSES = ['active', 'on_hold', 'completed', 'cancelled'] as const`; `type ProjectStatus`; `PROJECT_STATUS_LABELS` = Active, On hold, Completed, Cancelled; `statusAfterStage(current: ProjectStatus, stage: number): ProjectStatus`
  - `src/lib/person-choices.ts`: `type Choice = { value: string; label: string }`; `personChoices(people: { id: string; name: string; active: boolean }[], currentId: string | null, noneLabel: string | null): Choice[]`
  - `src/env.ts`: `Env` gains `BUSINESS_TIME_ZONE?: string`
  - `src/server/today.ts`: `businessTimeZone(): string`; `businessToday(now?: Date): string`
  - `src/server/shared.ts`: `type Transaction`; `asId(value: string): string`; `asPlainText(search: string): string`; `cleanSearch(search: string | undefined): string`; `assertSignedIn(viewer: Viewer): void`; `assertActivePerson(tx: Transaction, personId: string, message: string): Promise<void>`
  - `src/server/text-rules.ts`: `tooLong(max)`, `blankToNull`, `requiredText(max, missing)`, `optionalText(max)`, `optionalPersonId()`, `optionalDate()`
  - `src/server/redraw.ts`: `redrawApp(): void`
  - `src/components/ui/use-changed-fields.ts`: `useChangedFields(stored: string): { changed: ReadonlySet<string>; formKey: string; noteChange(field: string): void; onlyChanged(form: FormData): FormData; clear(): void }`
  - `tests/helpers/people.ts`: `asViewer(role: Role, email: string): Promise<Viewer>` (the helper today's service tests each define for themselves; the person's name is the email)
  - `tests/helpers/db.ts`: `twoConnectionsOpen(): Promise<unknown>` (moved out of `tests/clients/service.test.ts`, which imports it)

**Decisions:**
- `isPlainDate`: exactly `YYYY-MM-DD` and a real calendar day. `todayIn` reads the date in that zone with `Intl.DateTimeFormat`. `addDays` works on the date alone (UTC arithmetic), so no daylight-saving change can move it. `dueGroup`: before today is `overdue`; today is `today`; up to and including today plus 7 is `next7`; after that `later`; no date is `none`. `formatDate('2026-12-05')` is `5 Dec 2026`; `formatDateTime` is `22 Dec 2026, 00:30` (24-hour).
- `moneyToMinor`: trims; accepts ASCII digits with optional thousands commas in groups of three and at most two decimals; returns the whole number of minor units, built from the digits (no floating-point multiplication); returns `null` for anything else, for a negative, and for more than `MAX_MONEY_MINOR`. `formatMoney` always shows two decimals with thousands commas and no currency sign (the sign arrives with Settings in phase 4).
- Stage names, exactly as the spec's table: Websites & software: Planning, Design, Development, Testing, Launched. Marketing & design: Brief, Strategy, Production, Live, Reported. IT services & support: Requested, Assessment, In progress, Verification, Closed. A stage is stored as its position, 0 to 4.
- `statusAfterStage`: the last stage gives `completed`; leaving the last stage while `completed` gives `active`; otherwise the status is unchanged.
- `personChoices` is `ownerChoices` generalised: `noneLabel` is the first, empty choice ("No owner"), or `null` for no empty choice (a task must have an assignee). Callers in the clients screens pass `'No owner'`.
- `BUSINESS_TIME_ZONE` is optional and must be a zone `Intl.DateTimeFormat` accepts, else `parseEnv` names it. `businessTimeZone()` returns it, or the server's own zone when it is not set (on the owner's PC that is Asia/Dhaka). `.env.example` gets `BUSINESS_TIME_ZONE=Asia/Dhaka` with a one-line comment; `.env.test` and `.env.e2e` get `BUSINESS_TIME_ZONE=UTC`. The owner's own `.env` is not touched.
- `shared.ts` and `text-rules.ts` are the helpers now private to `src/server/clients/{service,schema}.ts`, moved unchanged; clients imports them. `cleanSearch` trims and cuts to 200 characters. `optionalPersonId` is today's `ownerId` rule. `optionalDate`: trimmed, empty becomes `null`, anything else must pass `isPlainDate` with the message "Enter a real date."
- `redrawApp()` is `revalidatePath('/(app)', 'layout')`: from this phase a change shows on several sections at once (a finished task is on Home, My Work, its project and its client), so every action redraws the signed-in app. `src/server/clients/actions.ts` switches to it.
- `useChangedFields` is the changed-field bookkeeping of `client-detail.tsx` lifted out as it is: `stored` is what the server holds as one string; `formKey` follows `stored` except while something is unsaved; `onlyChanged` cuts a form's data down to the changed fields. `client-detail.tsx` uses it, behaviour unchanged.
- `ConfirmDialog` closes itself when its page is put away (it owns `ownOpen`): a confirmation left open must not be waiting on return. Phase 2's Delete buttons rely on it.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/lib/dates.test.ts
it('knows a real calendar day from an impossible one', () => {
  for (const good of ['2026-02-28', '2028-02-29']) expect(isPlainDate(good), good).toBe(true);
  for (const bad of ['2026-02-30', '2027-02-29', '2026-13-01', '2026-1-5', '21/12/2026', '', '2026-12-21T00:00'])
    expect(isPlainDate(bad), bad).toBe(false);
});
it('today follows the time zone it is asked about, not the server clock', () => {
  const instant = new Date('2026-12-21T18:30:00Z'); // 00:30 on the 22nd in Dhaka
  expect(todayIn('Asia/Dhaka', instant)).toBe('2026-12-22');
  expect(todayIn('UTC', instant)).toBe('2026-12-21');
  expect(todayIn('America/Los_Angeles', new Date('2026-12-21T05:00:00Z'))).toBe('2026-12-20');
});
it('adds days across months, years and leap days', () => {
  expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
});
it('groups a due date against today', () => {
  const today = '2026-12-21';
  expect(dueGroup('2026-12-20', today)).toBe('overdue');
  expect(dueGroup('2026-12-21', today)).toBe('today');
  expect(dueGroup('2026-12-22', today)).toBe('next7');
  expect(dueGroup('2026-12-28', today)).toBe('next7');
  expect(dueGroup('2026-12-29', today)).toBe('later');
  expect(dueGroup(null, today)).toBe('none');
  expect(DUE_GROUPS.map((g) => DUE_GROUP_LABELS[g])).toEqual(['Overdue', 'Today', 'Next 7 days', 'Later', 'No date']);
});
it('writes a date for people', () => {
  expect(formatDate('2026-12-05')).toBe('5 Dec 2026');
  expect(formatDateTime(new Date('2026-12-21T18:30:00Z'), 'Asia/Dhaka')).toBe('22 Dec 2026, 00:30');
});

// tests/lib/money.test.ts
it('reads an amount into whole minor units', () => {
  expect(moneyToMinor('1500')).toBe(150000);
  expect(moneyToMinor(' 1,500.50 ')).toBe(150050);
  expect(moneyToMinor('12.5')).toBe(1250);
  expect(moneyToMinor('0')).toBe(0);
  expect(moneyToMinor('99,999,999,999.99')).toBe(MAX_MONEY_MINOR);
});
it('never drifts by rounding', () => {
  expect(moneyToMinor('0.29')).toBe(29); // 0.29 * 100 is 28.999… as a float
  expect(moneyToMinor('1.15')).toBe(115);
  expect(moneyToMinor('8642097.53')).toBe(864209753);
});
it('refuses what is not a plain amount', () => {
  for (const bad of ['', '   ', 'abc', '-5', '12.345', '1.2.3', '1e5', '1,5', '100,000,000,000', '৫০০'])
    expect(moneyToMinor(bad), bad).toBeNull();
});
it('writes an amount with two decimals and thousands commas', () => {
  expect(formatMoney(150050)).toBe('1,500.50');
  expect(formatMoney(7)).toBe('0.07');
  expect(formatMoney(0)).toBe('0.00');
  expect(formatMoney(864209753)).toBe('8,642,097.53');
});

// tests/lib/project-stages.test.ts
it('has the design’s names for each kind of work and its five stages', () => {
  expect(SERVICE_TYPE_LABELS).toEqual({ web_software: 'Websites & software', marketing_design: 'Marketing & design', it_support: 'IT services & support' });
  expect(STAGES.web_software).toEqual(['Planning', 'Design', 'Development', 'Testing', 'Launched']);
  expect(STAGES.marketing_design).toEqual(['Brief', 'Strategy', 'Production', 'Live', 'Reported']);
  expect(STAGES.it_support).toEqual(['Requested', 'Assessment', 'In progress', 'Verification', 'Closed']);
  expect(stageName('it_support', 2)).toBe('In progress');
});
it('the last stage means completed, and leaving it reopens', () => {
  expect(statusAfterStage('active', LAST_STAGE)).toBe('completed');
  expect(statusAfterStage('on_hold', LAST_STAGE)).toBe('completed');
  expect(statusAfterStage('completed', 2)).toBe('active');
  expect(statusAfterStage('on_hold', 2)).toBe('on_hold');
  expect(statusAfterStage('cancelled', 0)).toBe('cancelled');
});

// tests/lib/person-choices.test.ts: the four cases of tests/clients/owners.test.ts, calling
// personChoices(people, currentId, 'No owner'), plus:
it('has no empty choice when a person is required', () => {
  expect(personChoices(people, null, null)).toEqual([{ value: 'a', label: 'Ada' }, { value: 'n', label: 'Nia' }]);
});

// tests/env.test.ts (added)
it('accepts a real time zone and names an unknown one', () => {
  expect(parseEnv({ ...full, BUSINESS_TIME_ZONE: 'Asia/Dhaka' }).BUSINESS_TIME_ZONE).toBe('Asia/Dhaka');
  expect(() => parseEnv({ ...full, BUSINESS_TIME_ZONE: 'Mars/Olympus' })).toThrow(/BUSINESS_TIME_ZONE/);
});

// tests/server/today.test.ts
it('the checks use UTC as the business time zone', () => {
  expect(businessTimeZone()).toBe('UTC');
  expect(businessToday(new Date('2026-12-21T23:59:59Z'))).toBe('2026-12-21');
  expect(businessToday(new Date('2026-12-22T00:00:00Z'))).toBe('2026-12-22');
});
```

- [ ] **Step 2: Run them.** Run: `pnpm test`. Expected: the six files FAIL on missing modules or exports.

- [ ] **Step 3: Implement** the four `src/lib` files, `src/env.ts`, the three env files and `src/server/today.ts`.

- [ ] **Step 4: Move the shared pieces.** Create `shared.ts`, `text-rules.ts`, `redraw.ts`, `use-changed-fields.ts` and `tests/helpers/people.ts`; move `twoConnectionsOpen` into `tests/helpers/db.ts`; point the clients code and its test at them; move `owners.ts` and its test; make `ConfirmDialog` close when its page is put away. No behaviour of Phase 1 changes.

- [ ] **Step 5: Run everything.** Run: `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e`. Expected: PASS; the Phase 1 browser tests still pass untouched (they are the proof the move changed nothing).

- [ ] **Step 6: Commit**

```bash
git add src/lib src/server/shared.ts src/server/text-rules.ts src/server/today.ts src/server/redraw.ts src/server/clients src/env.ts src/components/ui "src/app/(app)/clients" tests .env.example .env.test .env.e2e
git commit -m "refactor: shared date, money, stage and form helpers for phase 2"
```

---

### Task 2: The new tables and the timeline

**Files:**
- Create: `src/db/schema/work.ts`, one new migration in `drizzle/` (`pnpm db:generate`), `src/server/activity/{record,service}.ts`, `src/lib/activity-text.ts`
- Modify: `src/db/schema/index.ts`, `src/server/clients/service.ts`
- Test: `tests/db/work-tables.test.ts`, `tests/activity/service.test.ts`, `tests/lib/activity-text.test.ts`

**Interfaces:**
- Consumes: `Transaction`, `asId`, `assertSignedIn` (Task 1); `clients`, `user` tables.
- Produces:
  - From `@/db/schema`: tables `projects`, `tasks`, `activity`; enums `serviceType`, `projectStatus`, `taskStatus`, `taskPriority`, `activityKind`.
  - `src/server/activity/record.ts`: `ACTIVITY_KINDS = ['client_created', 'client_owner_changed', 'project_created', 'project_stage_changed', 'project_owner_changed', 'task_added', 'task_completed'] as const`; `type ActivityKind`; `recordActivity(tx: Transaction, entry: { kind: ActivityKind; actorId: string; clientId?: string | null; projectId?: string | null; taskId?: string | null; detail: Record<string, string | null> }): Promise<void>`
  - `src/server/activity/service.ts`: `type ActivityEntry = { id: string; kind: ActivityKind; actorName: string; at: Date; clientId: string | null; clientName: string | null; projectId: string | null; projectName: string | null; taskId: string | null; detail: Record<string, string | null> }`; `type ActivityScope = 'all' | { clientId: string } | { projectId: string }`; `listActivity(viewer: Viewer, scope: ActivityScope, limit?: number): Promise<ActivityEntry[]>` (newest first; default limit 50, at most 200)
  - `src/lib/activity-text.ts`: `describeActivity(entry: Pick<ActivityEntry, 'kind' | 'detail' | 'clientName' | 'projectName'>): string`; `activityHref(entry: Pick<ActivityEntry, 'taskId' | 'projectId' | 'clientId'>): string | null`

**Decisions:**
- Tables (ids are database-generated uuids; `created_at` / `updated_at` are `timestamptz`; plain dates are Postgres `date` read as strings):

| Table | Columns |
|---|---|
| `projects` | `name`; `client_id` (references `clients`, **restrict** on delete); `service_type` (enum `service_type`: the three `SERVICE_TYPES`); `stage` smallint, default 0, check 0 to 4; `status` (enum `project_status`, default `active`); `start_date`, `due_date` (nullable dates); `owner_id` (references `user`, nullable); `description`; `budget` bigint read as a number, nullable, check `>= 0`; `created_by_id`; timestamps. Indexes on `client_id`, `owner_id`, `lower(name)`, `(status, due_date)`. |
| `tasks` | `title`; `description`; `assignee_id` (references `user`, not null); `due_date`; `priority` (enum `task_priority`: low, medium, high; default medium); `status` (enum `task_status`: todo, in_progress, done; default todo); `project_id` (references `projects`, **cascade**); `client_id` (references `clients`, **cascade**); `completed_at` timestamptz nullable; `created_by_id`; timestamps. Check `tasks_one_link`: `num_nonnulls(project_id, client_id) <= 1`. Indexes on `(assignee_id, due_date)`, `project_id`, `client_id`, `lower(title)`. |
| `activity` | `kind` (enum `activity_kind`: the seven `ACTIVITY_KINDS`); `actor_id` (references `user`); `client_id` (references `clients`, **cascade**); `project_id` (references `projects`, **cascade**); `task_id` (references `tasks`, **set null**); `detail` jsonb, not null, default `{}`; `created_at` default `clock_timestamp()`. Indexes on `created_at`, `(client_id, created_at)`, `(project_id, created_at)`. |

- `created_at` on `activity` is `clock_timestamp()`, not `now()`: two lines written in one transaction must still sort in the order they were written. `listActivity` orders by `created_at` descending.
- A line names things as they were called then, in `detail`: `client_created` `{ name }`; `*_owner_changed` `{ from, to }` (a person's name, or `null` for no owner); `project_created` `{ name }`; `project_stage_changed` `{ from, to }` (stage names); `task_added` and `task_completed` `{ title }`. Nothing about money is ever written to `activity`.
- A line carries every record it concerns: a project's line also has its client's id; a task's line has its project's and/or client's id. So a client's timeline shows what happened to its projects and tasks. A general task's lines have neither and show on Home only.
- `recordActivity` is called with the transaction of the change it describes; a refused change leaves no line.
- `listActivity`: `{ clientId }` and `{ projectId }` take ids through `asId`. Names come from joins; `clientName` and `projectName` are the current names.
- `describeActivity`, the words after the actor's name: `added client {name}`; `changed the owner of {clientName} from {from} to {to}`; `created project {name}`; `moved {projectName} from {from} to {to}`; `changed the owner of {projectName} from {from} to {to}`; `added task {title}`; `completed task {title}`. A missing owner reads `no owner`.
- `activityHref`: the task when the line has one, else the project, else the client, else `null`.
- `createClient` records `client_created`; `updateClient` records `client_owner_changed` only when the owner really changes.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/db/work-tables.test.ts — the database refuses these whatever the code above it does.
// Rows are written with pool.query; `ids` holds a seeded user, client, project and task.
it('a task cannot be linked to a project and a client at once', async () => {
  await expect(pool.query(
    'insert into tasks (title, assignee_id, created_by_id, project_id, client_id) values ($1, $2, $2, $3, $4)',
    ['Both', ids.user, ids.project, ids.client])).rejects.toThrow(/tasks_one_link/);
});
it('a stage outside 0 to 4 and a negative budget are refused', async () => {
  await expect(pool.query('update projects set stage = 5 where id = $1', [ids.project])).rejects.toThrow();
  await expect(pool.query('update projects set budget = -1 where id = $1', [ids.project])).rejects.toThrow();
});
it('a client cannot be removed from under its projects', async () => {
  await expect(pool.query('delete from clients where id = $1', [ids.client])).rejects.toThrow(/foreign key/);
});
it('removing a project takes its tasks and its timeline lines; removing a task keeps its lines', async () => {
  await pool.query("insert into activity (kind, actor_id, project_id, task_id, detail) values ('task_added', $1, $2, $3, '{}')", [ids.user, ids.project, ids.task]);
  await pool.query('delete from tasks where id = $1', [ids.task]);
  expect((await pool.query('select task_id from activity')).rows).toEqual([{ task_id: null }]);
  await pool.query('delete from projects where id = $1', [ids.project]);
  expect((await pool.query('select count(*)::int as n from activity')).rows[0].n).toBe(0);
});

// tests/activity/service.test.ts — admin and member from asViewer, resetDb before each.
const lines = async (scope: ActivityScope) => (await listActivity(member, scope)).map((l) => [l.kind, l.detail]);
it('creating a client writes one line, with who and what', async () => {
  const { id } = await createClient(member, { name: 'Acme Trading' });
  expect(await listActivity(admin, { clientId: id })).toEqual([expect.objectContaining({
    kind: 'client_created', actorName: member.name, clientId: id, clientName: 'Acme Trading',
    projectId: null, taskId: null, detail: { name: 'Acme Trading' }, at: expect.any(Date) })]);
});
it('a change of owner writes a line with both names; a save that leaves the owner alone writes none', async () => {
  const { id } = await createClient(member, { name: 'Acme', ownerId: member.id });
  await updateClient(member, id, { ownerId: admin.id });
  await updateClient(member, id, { ownerId: admin.id, industry: 'Retail' });
  await updateClient(member, id, { ownerId: null });
  expect(await lines({ clientId: id })).toEqual([
    ['client_owner_changed', { from: admin.name, to: null }],
    ['client_owner_changed', { from: member.name, to: admin.name }],
    ['client_created', { name: 'Acme' }],
  ]);
});
it('a refused change writes nothing', async () => {
  await expect(createClient(member, { name: 'X', ownerId: 'no-such-person' })).rejects.toThrow(RuleError);
  const { id } = await createClient(member, { name: 'Acme' });
  await expect(updateClient(member, id, { ownerId: 'no-such-person' })).rejects.toThrow(RuleError);
  expect(await lines('all')).toEqual([['client_created', { name: 'Acme' }]]);
});
it('the whole feed is newest first and can be cut short', async () => {
  for (const name of ['One', 'Two', 'Three']) await createClient(member, { name });
  expect((await listActivity(member, 'all', 2)).map((l) => l.detail.name)).toEqual(['Three', 'Two']);
});
it('a malformed id is not found', async () => {
  await expect(listActivity(member, { clientId: 'not-a-uuid' })).rejects.toThrow(NotFoundError);
  await expect(listActivity(member, { projectId: "1' or '1'='1" })).rejects.toThrow(NotFoundError);
});

// tests/lib/activity-text.test.ts
const names = { clientName: 'Acme', projectName: 'Website' };
it('says what happened in plain words', () => {
  const say = (kind: ActivityKind, detail: Record<string, string | null>) => describeActivity({ ...names, kind, detail });
  expect(say('client_created', { name: 'Acme' })).toBe('added client Acme');
  expect(say('client_owner_changed', { from: null, to: 'Mo' })).toBe('changed the owner of Acme from no owner to Mo');
  expect(say('project_created', { name: 'Website' })).toBe('created project Website');
  expect(say('project_stage_changed', { from: 'Planning', to: 'Design' })).toBe('moved Website from Planning to Design');
  expect(say('project_owner_changed', { from: 'Ada', to: null })).toBe('changed the owner of Website from Ada to no owner');
  expect(say('task_added', { title: 'Call back' })).toBe('added task Call back');
  expect(say('task_completed', { title: 'Call back' })).toBe('completed task Call back');
});
it('links to the most specific record that still exists', () => {
  expect(activityHref({ taskId: 't', projectId: 'p', clientId: 'c' })).toBe('/tasks/t');
  expect(activityHref({ taskId: null, projectId: 'p', clientId: 'c' })).toBe('/projects/p');
  expect(activityHref({ taskId: null, projectId: null, clientId: 'c' })).toBe('/clients/c');
  expect(activityHref({ taskId: null, projectId: null, clientId: null })).toBeNull();
});
```

- [ ] **Step 2: Run them.** Run: `pnpm test`. Expected: the three files FAIL on missing tables and modules.

- [ ] **Step 3: Implement** `work.ts`, export it from the schema index, run `pnpm db:generate`, read the generated SQL (three tables, five enums, the checks, `clock_timestamp()`), then `record.ts`, `service.ts`, `activity-text.ts`, and the two client events.

- [ ] **Step 4: Run them.** Run: `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/db/schema drizzle src/server/activity src/lib/activity-text.ts src/server/clients/service.ts tests/db tests/activity tests/lib/activity-text.test.ts
git commit -m "feat: tables for projects, tasks and the activity timeline"
```

---

### Task 3: Projects — data and rules

**Files:**
- Create: `src/server/projects/{schema,service}.ts`
- Modify: `src/server/clients/service.ts` (`deleteClient`)
- Test: `tests/projects/service.test.ts`, `tests/projects/money.test.ts`, `tests/clients/service.test.ts` (two tests added)

**Interfaces:**
- Consumes: Tasks 1 and 2; `canSeeMoney`, `withoutMoney`, `assertAdmin`; `RuleError`, `NotFoundError`, `ForbiddenError`.
- Produces (`src/server/projects/service.ts`):
  - `type ProjectInput = { name: string; clientId: string; serviceType: string; startDate?: string; dueDate?: string; ownerId?: string | null; description?: string; budget?: string }` (the schema's input type; `budget` is the text typed)
  - `type ProjectSummary = { id: string; name: string; clientId: string; clientName: string; serviceType: ServiceType; stage: number; status: ProjectStatus; dueDate: string | null; ownerName: string | null }`
  - `type ProjectDetail = { id: string; name: string; clientId: string; clientName: string; clientStatus: ClientStatus; serviceType: ServiceType; stage: number; status: ProjectStatus; startDate: string | null; dueDate: string | null; ownerId: string | null; ownerName: string | null; description: string | null; taskCount: number; tasksDone: number; createdAt: Date; updatedAt: Date; budget?: number | null }` (`budget` is there for an admin and absent, not `undefined`, for anyone else)
  - `type ProjectFilter = { search?: string; status?: ProjectStatus | 'all'; serviceType?: ServiceType; clientId?: string; ownerId?: string }`
  - `type ProjectStatusChange = 'on_hold' | 'cancelled' | 'resumed'`
  - `listProjects(viewer: Viewer, filter?: ProjectFilter): Promise<ProjectSummary[]>`
  - `getProject(viewer: Viewer, id: string): Promise<ProjectDetail>`
  - `createProject(viewer: Viewer, input: ProjectInput): Promise<{ id: string }>`
  - `updateProject(viewer: Viewer, id: string, input: Partial<ProjectInput>): Promise<void>`
  - `setProjectStage(viewer: Viewer, id: string, stage: number): Promise<void>`
  - `setProjectStatus(viewer: Viewer, id: string, to: ProjectStatusChange): Promise<void>`
  - `deleteProject(viewer: Viewer, id: string): Promise<void>`
  - `countActiveProjectsByType(viewer: Viewer): Promise<Record<ServiceType, number>>`
  - `listProjectsDueSoon(viewer: Viewer, today: string, days?: number): Promise<ProjectSummary[]>` (default 14)

**Decisions:**
- Validation: name 1 to 200 ("Enter the project’s name."); `clientId` not empty ("Choose a client."); `serviceType` one of the three ("Choose the kind of work."); dates through `optionalDate`; description up to 5000; `budget` text: empty clears it, otherwise `moneyToMinor` or "Enter an amount, like 1500 or 1,500.50."
- The client must exist: a malformed or unknown `clientId` is `RuleError('Choose a client.')`. A newly chosen client must be active: `RuleError('This client is inactive. Set it to Active before adding a project.')`. `createProject` locks the client's row (`for share`) while it checks, so a delete of that client at the same moment waits or is waited for.
- A project's client can be changed later, to an active client; its timeline lines move with it (`activity.client_id` of that project's lines is updated in the same transaction).
- `dueDate` before `startDate` is `RuleError('The due date cannot be before the start date.')`, checked on what will be stored (so also when an edit changes one of the two). The same day is allowed.
- A newly chosen owner must be active (`'Choose an active team member as owner.'`); the current owner may stay.
- A new project starts at stage 0 with status `active`. `updateProject` to a different `serviceType` sets the stage to 0, turns `completed` into `active`, and records `project_stage_changed` from the old stage's name to the new first stage's name.
- `setProjectStage`: a whole number 0 to 4, else `ZodError`. The stage already current is a no-op with no line. Otherwise the status becomes `statusAfterStage(...)` and `project_stage_changed` is recorded.
- `setProjectStatus`: `on_hold` and `cancelled` are set as given and never move the stage; `resumed` gives `completed` at the last stage and `active` otherwise. Completed is never set by hand: it is reached through the last stage. No timeline line (the spec's list has none for status).
- Every change runs in one transaction that first locks the project's row, so two changes at once apply one after the other.
- Money: when the viewer is not an admin, an input whose `budget` is anything but `undefined` (any text, even empty) is `ForbiddenError` before anything else happens. `getProject` returns through `withoutMoney(viewer, record, ['budget'])`. No other function selects the budget.
- `listProjects`: default status `active`; ordered by name, case-insensitive; `search` is plain text over project names and client names (`%`, `_` and `\` match themselves); `clientId` goes through `asId`. `listProjectsDueSoon`: status `active` and a due date on or before `today + days`, overdue ones included, ordered by due date.
- `countActiveProjectsByType` always returns all three keys.
- `deleteProject` is admin-only and removes the project with its tasks and timeline lines.
- `deleteClient` becomes one transaction: lock the client's row, refuse with `RuleError('This client has projects, so it cannot be deleted. Set it to Inactive instead.')` if it has any project, else delete it (its contacts, the tasks linked straight to it and its timeline lines go with it).

- [ ] **Step 1: Write the failing rule tests**

```ts
// tests/projects/service.test.ts — admin, member; `acme` is the id of an active client "Acme Trading".
const site = (clientId: string) => ({ name: 'Website redesign', clientId, serviceType: 'web_software' });
const at = async (id: string) => { const p = await getProject(member, id); return { stage: p.stage, status: p.status }; };
const names = (list: { name: string }[]) => list.map((p) => p.name);

it('a new project is active, at the first stage of its kind of work', async () => {
  const { id } = await createProject(member, { ...site(acme), startDate: '2026-12-01', dueDate: '2027-01-31', ownerId: member.id, description: '  New site ' });
  expect(await getProject(member, id)).toMatchObject({ name: 'Website redesign', clientId: acme, clientName: 'Acme Trading', clientStatus: 'active',
    serviceType: 'web_software', stage: 0, status: 'active', startDate: '2026-12-01', dueDate: '2027-01-31',
    ownerId: member.id, ownerName: member.name, description: 'New site', taskCount: 0, tasksDone: 0 });
});
it('needs a name, a client and a kind of work', async () => {
  await expect(createProject(member, { ...site(acme), name: '   ' })).rejects.toThrow(ZodError);
  await expect(createProject(member, { ...site(acme), serviceType: 'plumbing' })).rejects.toThrow(ZodError);
  await expect(createProject(member, site(''))).rejects.toThrow(ZodError);
  for (const clientId of ['not-a-uuid', UNKNOWN_ID]) await expect(createProject(member, site(clientId)), clientId).rejects.toThrow('Choose a client.');
  expect(await listProjects(member, { status: 'all' })).toEqual([]);
});
it('refuses a date that cannot be, and a due date before the start', async () => {
  await expect(createProject(member, { ...site(acme), dueDate: '2026-02-30' })).rejects.toThrow(ZodError);
  await expect(createProject(member, { ...site(acme), startDate: '2026-12-10', dueDate: '2026-12-09' })).rejects.toThrow('The due date cannot be before the start date.');
  const { id } = await createProject(member, { ...site(acme), startDate: '2026-12-10', dueDate: '2026-12-10' });
  await expect(updateProject(member, id, { dueDate: '2026-12-01' })).rejects.toThrow('The due date cannot be before the start date.');
  await expect(updateProject(member, id, { startDate: '2026-12-11' })).rejects.toThrow('The due date cannot be before the start date.');
  expect(await getProject(member, id)).toMatchObject({ startDate: '2026-12-10', dueDate: '2026-12-10' });
});
it('an inactive client gets no new project but keeps the ones it has', async () => {
  const { id } = await createProject(member, site(acme));
  await setClientStatus(member, acme, 'inactive');
  const refusal = 'This client is inactive. Set it to Active before adding a project.';
  await expect(createProject(member, site(acme))).rejects.toThrow(refusal);
  await expect(updateProject(member, id, { name: 'Site v2', clientId: acme })).resolves.toBeUndefined();
  expect((await getProject(member, id)).clientStatus).toBe('inactive');
  const { id: beta } = await createClient(member, { name: 'Beta Labs' });
  const { id: other } = await createProject(member, site(beta));
  await expect(updateProject(member, other, { clientId: acme })).rejects.toThrow(refusal);
});
it('clicking a stage moves the project; the last stage completes it and leaving it reopens', async () => {
  const { id } = await createProject(member, site(acme));
  await setProjectStage(member, id, 2); expect(await at(id)).toEqual({ stage: 2, status: 'active' });
  await setProjectStage(member, id, 4); expect(await at(id)).toEqual({ stage: 4, status: 'completed' });
  await setProjectStage(member, id, 3); expect(await at(id)).toEqual({ stage: 3, status: 'active' });
  for (const bad of [5, -1, 1.5, Number.NaN]) await expect(setProjectStage(member, id, bad), String(bad)).rejects.toThrow(ZodError);
});
it('on hold and cancelled are set by hand and do not move the stage', async () => {
  const { id } = await createProject(member, site(acme));
  await setProjectStage(member, id, 2);
  await setProjectStatus(member, id, 'on_hold'); expect(await at(id)).toEqual({ stage: 2, status: 'on_hold' });
  await setProjectStage(member, id, 3); expect(await at(id)).toEqual({ stage: 3, status: 'on_hold' });
  await setProjectStatus(member, id, 'resumed'); expect(await at(id)).toEqual({ stage: 3, status: 'active' });
  await setProjectStatus(member, id, 'cancelled'); expect(await at(id)).toEqual({ stage: 3, status: 'cancelled' });
  await setProjectStage(member, id, 4);
  await setProjectStatus(member, id, 'on_hold');
  await setProjectStatus(member, id, 'resumed'); expect(await at(id)).toEqual({ stage: 4, status: 'completed' });
  await expect(setProjectStatus(member, id, 'completed' as ProjectStatusChange)).rejects.toThrow(ZodError);
});
it('changing the kind of work starts again at the first stage', async () => {
  const { id } = await createProject(member, site(acme));
  await setProjectStage(member, id, 4);
  await updateProject(member, id, { serviceType: 'it_support' });
  expect(await getProject(member, id)).toMatchObject({ serviceType: 'it_support', stage: 0, status: 'active' });
  await setProjectStage(member, id, 2);
  await updateProject(member, id, { serviceType: 'it_support', name: 'Same kind' });
  expect(await at(id)).toEqual({ stage: 2, status: 'active' });
});
it('an edit changes what it is given, clears what is emptied and leaves the rest', async () => {
  const { id } = await createProject(member, { ...site(acme), dueDate: '2027-01-31', description: 'Brief' });
  await updateProject(member, id, { name: 'Site v2', description: '' });
  expect(await getProject(member, id)).toMatchObject({ name: 'Site v2', description: null, dueDate: '2027-01-31' });
  await updateProject(member, id, {});
  await expect(updateProject(member, id, { name: '  ' })).rejects.toThrow(ZodError);
});
it('lists active projects by name and filters by status, kind, client, owner and search', async () => {
  const { id: beta } = await createClient(member, { name: 'Beta Labs' });
  await createProject(member, { ...site(acme), name: 'zeta site', ownerId: admin.id });
  await createProject(member, { name: 'Alpha campaign', clientId: beta, serviceType: 'marketing_design' });
  const { id: held } = await createProject(member, { ...site(beta), name: 'Held' });
  await setProjectStatus(member, held, 'on_hold');
  expect(names(await listProjects(member))).toEqual(['Alpha campaign', 'zeta site']);
  expect(names(await listProjects(member, { status: 'on_hold' }))).toEqual(['Held']);
  expect(names(await listProjects(member, { status: 'all' }))).toEqual(['Alpha campaign', 'Held', 'zeta site']);
  expect(names(await listProjects(member, { serviceType: 'marketing_design' }))).toEqual(['Alpha campaign']);
  expect(names(await listProjects(member, { clientId: beta, status: 'all' }))).toEqual(['Alpha campaign', 'Held']);
  expect(names(await listProjects(member, { ownerId: admin.id }))).toEqual(['zeta site']);
  expect(names(await listProjects(member, { search: 'ACME' }))).toEqual(['zeta site']);   // by its client's name
  expect(names(await listProjects(member, { search: 'campaign' }))).toEqual(['Alpha campaign']);
  for (const plain of ['%', '_', '\\']) expect(await listProjects(member, { search: plain }), plain).toEqual([]);
  await expect(listProjects(member, { status: 'archived' as ProjectStatus })).rejects.toThrow(ZodError);
  await expect(listProjects(member, { clientId: 'not-a-uuid' })).rejects.toThrow(NotFoundError);
});
it('only an active person can be made owner, but an owner deactivated later may stay', async () => {
  const { id } = await createProject(admin, { ...site(acme), ownerId: member.id });
  await deactivatePerson(admin, member.id);
  await expect(createProject(admin, { ...site(acme), ownerId: member.id })).rejects.toThrow('Choose an active team member as owner.');
  await expect(updateProject(admin, id, { name: 'Renamed', ownerId: member.id })).resolves.toBeUndefined();
  expect(await getProject(admin, id)).toMatchObject({ ownerId: member.id, ownerName: member.name });
});
it('members edit but only admins delete', async () => {
  const { id } = await createProject(member, site(acme));
  await expect(deleteProject(member, id)).rejects.toThrow(ForbiddenError);
  await deleteProject(admin, id);
  await expect(getProject(admin, id)).rejects.toThrow(NotFoundError);
});
it('every call with a malformed or unknown id is not found', async () => {
  for (const id of ['not-a-uuid', UNKNOWN_ID, '', "1' or '1'='1"]) {
    await expect(getProject(member, id), id).rejects.toThrow(NotFoundError);
    await expect(updateProject(member, id, { name: 'X' }), id).rejects.toThrow(NotFoundError);
    await expect(setProjectStage(member, id, 1), id).rejects.toThrow(NotFoundError);
    await expect(setProjectStatus(member, id, 'on_hold'), id).rejects.toThrow(NotFoundError);
    await expect(deleteProject(admin, id), id).rejects.toThrow(NotFoundError);
  }
});
it('writes the timeline: created, stage changed, owner changed; and it shows on the client too', async () => {
  const { id } = await createProject(member, { ...site(acme), ownerId: member.id });
  await setProjectStage(member, id, 1);
  await setProjectStage(member, id, 1);                     // already there: no line
  await updateProject(admin, id, { ownerId: admin.id });
  await updateProject(admin, id, { serviceType: 'it_support' });
  expect((await listActivity(member, { projectId: id })).map((l) => [l.kind, l.actorName, l.detail])).toEqual([
    ['project_stage_changed', admin.name, { from: 'Design', to: 'Requested' }],
    ['project_owner_changed', admin.name, { from: member.name, to: admin.name }],
    ['project_stage_changed', member.name, { from: 'Planning', to: 'Design' }],
    ['project_created', member.name, { name: 'Website redesign' }],
  ]);
  expect((await listActivity(member, { clientId: acme })).map((l) => l.kind)).toEqual([
    'project_stage_changed', 'project_owner_changed', 'project_stage_changed', 'project_created', 'client_created']);
});
it('a project moved to another client takes its timeline with it', async () => {
  const { id } = await createProject(member, site(acme));
  const { id: beta } = await createClient(member, { name: 'Beta Labs' });
  await updateProject(member, id, { clientId: beta });
  expect((await listActivity(member, { clientId: beta })).map((l) => l.kind)).toEqual(['project_created', 'client_created']);
  expect((await listActivity(member, { clientId: acme })).map((l) => l.kind)).toEqual(['client_created']);
});
it('two people clicking different stages at the same moment leave one stage and a timeline that adds up', async () => {
  for (const name of ['One', 'Two', 'Three']) {
    const { id } = await createProject(member, { ...site(acme), name });
    await twoConnectionsOpen();
    const results = await Promise.allSettled([setProjectStage(member, id, 1), setProjectStage(admin, id, 3)]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    const moves = (await listActivity(member, { projectId: id })).filter((l) => l.kind === 'project_stage_changed').reverse();
    expect(moves).toHaveLength(2);
    expect(moves[0].detail.from).toBe('Planning');
    expect(moves[1].detail.from).toBe(moves[0].detail.to);
    expect(stageName('web_software', (await getProject(member, id)).stage)).toBe(moves[1].detail.to);
  }
});
it('counts active projects per kind of work and lists what is due soon, overdue first', async () => {
  const today = '2026-12-21';
  const add = (name: string, serviceType: string, dueDate?: string) => createProject(member, { name, clientId: acme, serviceType, dueDate });
  await add('Overdue campaign', 'marketing_design', '2026-12-01');
  await add('Due Friday', 'web_software', '2026-12-25');
  await add('Due in two weeks', 'web_software', '2027-01-04');
  await add('Due in fifteen days', 'web_software', '2027-01-05');
  await add('No date', 'web_software');
  const { id: held } = await add('Held', 'it_support', '2026-12-22');
  await setProjectStatus(member, held, 'on_hold');
  expect(await countActiveProjectsByType(member)).toEqual({ web_software: 4, marketing_design: 1, it_support: 0 });
  expect(names(await listProjectsDueSoon(member, today))).toEqual(['Overdue campaign', 'Due Friday', 'Due in two weeks']);
  expect(names(await listProjectsDueSoon(member, today, 4))).toEqual(['Overdue campaign', 'Due Friday']);
});

// tests/clients/service.test.ts (added; `acme` there is the input of a client)
it('a client with projects cannot be deleted, only set inactive', async () => {
  const { id } = await createClient(member, acme);
  const { id: projectId } = await createProject(member, { name: 'Site', clientId: id, serviceType: 'web_software' });
  await expect(deleteClient(admin, id)).rejects.toThrow('This client has projects, so it cannot be deleted. Set it to Inactive instead.');
  await expect(setClientStatus(admin, id, 'inactive')).resolves.toBeUndefined();
  await deleteProject(admin, projectId);
  await expect(deleteClient(admin, id)).resolves.toBeUndefined();
});
it('a delete and a new project at the same moment never leave a project without its client', async () => {
  for (const name of ['One', 'Two', 'Three']) {
    const { id } = await createClient(member, { name });
    await twoConnectionsOpen();
    const results = await Promise.allSettled([deleteClient(admin, id), createProject(member, { name: 'Site', clientId: id, serviceType: 'web_software' })]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason).toBeInstanceOf(RuleError);
    const orphans = await pool.query('select count(*)::int as n from projects p left join clients c on c.id = p.client_id where c.id is null');
    expect(orphans.rows[0].n).toBe(0);
  }
});
```

- [ ] **Step 2: Write the failing money tests**

```ts
// tests/projects/money.test.ts
const BUDGET = '8,642,097.53';
const ANY_TRACE = /8[,.]?642[,.]?097|864209753|1[,.]?357[,.]?908|135790864|budget/i;
it('an admin sets, reads and clears a budget, stored in whole minor units', async () => {
  const { id } = await createProject(admin, { ...site(acme), budget: BUDGET });
  expect((await getProject(admin, id)).budget).toBe(864209753);
  expect((await pool.query('select budget from projects where id = $1', [id])).rows[0].budget).toBe('864209753');
  await expect(updateProject(admin, id, { budget: '12.345' })).rejects.toThrow(ZodError);
  await expect(updateProject(admin, id, { budget: '-5' })).rejects.toThrow(ZodError);
  expect((await getProject(admin, id)).budget).toBe(864209753);
  await updateProject(admin, id, { budget: '' });
  expect((await getProject(admin, id)).budget).toBeNull();
});
it('a member’s project has no budget field at all', async () => {
  const { id } = await createProject(admin, { ...site(acme), budget: BUDGET });
  const seen = await getProject(member, id);
  expect('budget' in seen).toBe(false);
  expect(JSON.stringify(seen)).not.toMatch(ANY_TRACE);
});
it('a member cannot set, change or clear a budget, even by sending the field', async () => {
  await expect(createProject(member, { ...site(acme), budget: '100' })).rejects.toThrow(ForbiddenError);
  expect(await listProjects(admin, { status: 'all' })).toEqual([]);
  const { id } = await createProject(admin, { ...site(acme), budget: BUDGET });
  for (const budget of ['1', '', '   ']) await expect(updateProject(member, id, { name: 'Sneaky', budget }), budget).rejects.toThrow(ForbiddenError);
  await updateProject(member, id, { name: 'Renamed by a member' });
  expect(await getProject(admin, id)).toMatchObject({ name: 'Renamed by a member', budget: 864209753 });
});
it('no list and no timeline line carries a budget, for anyone', async () => {
  const { id } = await createProject(admin, { ...site(acme), budget: BUDGET, dueDate: '2026-12-25' });
  await updateProject(admin, id, { budget: '1,357,908.64' });
  for (const viewer of [admin, member]) {
    const everything = [await listProjects(viewer, { status: 'all' }), await listProjectsDueSoon(viewer, '2026-12-21'),
      await countActiveProjectsByType(viewer), await listActivity(viewer, 'all'), await listActivity(viewer, { projectId: id })];
    expect(JSON.stringify(everything)).not.toMatch(ANY_TRACE);
  }
});
```

- [ ] **Step 3: Run them.** Run: `pnpm test`. Expected: the new tests FAIL, service not found.

- [ ] **Step 4: Implement** `schema.ts`, `service.ts` and the new `deleteClient`.

- [ ] **Step 5: Run them.** Run: `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/server/projects src/server/clients/service.ts tests/projects tests/clients/service.test.ts
git commit -m "feat: project rules - stages per kind of work, status, admin-only budget"
```

---

### Task 4: Tasks — data and rules

**Files:**
- Create: `src/server/tasks/{schema,service}.ts`
- Modify: `src/server/clients/service.ts` (`getClientCounts`)
- Test: `tests/tasks/service.test.ts`, `tests/clients/service.test.ts` (two tests added)

**Interfaces:**
- Consumes: Tasks 1 to 3.
- Produces (`src/server/tasks/service.ts`):
  - `type TaskStatus = 'todo' | 'in_progress' | 'done'`; `type TaskPriority = 'low' | 'medium' | 'high'`; `TASK_STATUS_LABELS` = To do, In progress, Done; `TASK_PRIORITY_LABELS` = Low, Medium, High
  - `type TaskInput = { title: string; description?: string; assigneeId: string; dueDate?: string; priority?: string; status?: string; projectId?: string | null; clientId?: string | null }`
  - `type TaskSummary = { id: string; title: string; status: TaskStatus; priority: TaskPriority; dueDate: string | null; assigneeId: string; assigneeName: string; projectId: string | null; projectName: string | null; clientId: string | null; clientName: string | null }` (`clientId` / `clientName`: the client it is linked to, or its project's client)
  - `type TaskDetail = TaskSummary & { description: string | null; linkedTo: 'project' | 'client' | null; createdByName: string; completedAt: Date | null; createdAt: Date; updatedAt: Date; canDelete: boolean }`
  - `type TaskFilter = { search?: string; assigneeId?: string; status?: TaskStatus | 'open' | 'all'; priority?: TaskPriority; projectId?: string; clientId?: string; dueOnOrBefore?: string }`
  - `listTasks(viewer: Viewer, filter?: TaskFilter): Promise<TaskSummary[]>`
  - `getTask(viewer: Viewer, id: string): Promise<TaskDetail>`
  - `createTask(viewer: Viewer, input: TaskInput): Promise<{ id: string }>`
  - `updateTask(viewer: Viewer, id: string, input: Partial<TaskInput>): Promise<void>`
  - `completeTask(viewer: Viewer, id: string): Promise<void>`
  - `reopenTask(viewer: Viewer, id: string): Promise<void>`
  - `deleteTask(viewer: Viewer, id: string): Promise<void>`
- Produces (`src/server/clients/service.ts`): `getClientCounts(viewer: Viewer, id: string): Promise<{ openProjects: number; openTasks: number }>`

**Decisions:**
- Validation: title 1 to 200 ("Enter what needs doing."); description up to 5000; `assigneeId` not empty ("Choose who will do this."); `dueDate` through `optionalDate`; priority and status, when given, one of their three values. A new task without them is priority `medium` and status `todo`.
- A newly chosen assignee must be an active person (`RuleError('Choose an active team member.')`); the current assignee may stay.
- Links: at most one of `projectId` and `clientId`, judged on what will be stored: `RuleError('Link a task to a project or a client, not both.')`. An id that is malformed or has no record: `'Choose a project from the list.'` / `'Choose a client from the list.'`. A task may be linked to an inactive client and to a project in any status. Leads join in phase 3.
- `completeTask` sets status `done` and `completedAt`, and records `task_completed`; on a task already done it does nothing. `reopenTask` sets status `todo` and clears `completedAt`; on a task not done it does nothing. `updateTask` moving the status to `done` or away from it does exactly the same. Each locks the task's row first, so two clicks at once write one line.
- `createTask` records `task_added`. Both task lines carry the project's id and the client's id (the linked client, or the project's client) as they are at that moment.
- `listTasks`: default status `open` (to do and in progress). Order: due date, earliest first, no date last; then priority high to low; then title. `clientId` matches tasks linked to that client directly or through one of its projects. `dueOnOrBefore` keeps tasks with a due date on or before that day. `search` is plain text over titles. `projectId` and `clientId` go through `asId`.
- `canDelete` and `deleteTask`: an admin, or the person who created the task; anyone else gets `ForbiddenError`.
- `getClientCounts`: `openProjects` counts status `active` and `on_hold`; `openTasks` counts tasks not done that are linked to the client directly or through its projects.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/tasks/service.test.ts — admin, member, `other` (a second member); `acme` a client id; `site` the id of
// project "Website redesign" for acme. `call` is filled in beforeEach: { title: 'Call the client back', assigneeId: member.id }.
const titles = (list: { title: string }[]) => list.map((t) => t.title);
const kinds = async (scope: ActivityScope) => (await listActivity(member, scope)).map((l) => l.kind);

it('a new task is to do, medium priority, and belongs to who was chosen', async () => {
  const { id } = await createTask(admin, { ...call, description: '  About the invoice ', dueDate: '2026-12-24' });
  expect(await getTask(member, id)).toMatchObject({ title: 'Call the client back', description: 'About the invoice',
    status: 'todo', priority: 'medium', dueDate: '2026-12-24', assigneeId: member.id, assigneeName: member.name,
    projectId: null, clientId: null, linkedTo: null, createdByName: admin.name, completedAt: null });
});
it('needs a title and someone active to do it', async () => {
  await expect(createTask(member, { ...call, title: '  ' })).rejects.toThrow(ZodError);
  await expect(createTask(member, { ...call, assigneeId: '' })).rejects.toThrow(ZodError);
  await expect(createTask(member, { ...call, assigneeId: 'no-such-person' })).rejects.toThrow('Choose an active team member.');
  const { id } = await createTask(admin, { ...call, assigneeId: other.id });
  await deactivatePerson(admin, other.id);
  await expect(createTask(admin, { ...call, assigneeId: other.id })).rejects.toThrow('Choose an active team member.');
  await expect(updateTask(admin, id, { title: 'Still theirs', assigneeId: other.id })).resolves.toBeUndefined();
  expect((await getTask(admin, id)).assigneeName).toBe(other.name);
});
it('refuses a date that cannot be, and a priority or status that does not exist', async () => {
  await expect(createTask(member, { ...call, dueDate: '2026-02-30' })).rejects.toThrow(ZodError);
  await expect(createTask(member, { ...call, priority: 'urgent' })).rejects.toThrow(ZodError);
  await expect(createTask(member, { ...call, status: 'blocked' })).rejects.toThrow(ZodError);
  expect(await listTasks(member, { status: 'all' })).toEqual([]);
});
it('links to one project or one client, never both', async () => {
  const onProject = await createTask(member, { ...call, projectId: site });
  expect(await getTask(member, onProject.id)).toMatchObject({ projectId: site, projectName: 'Website redesign', clientId: acme, clientName: 'Acme Trading', linkedTo: 'project' });
  const onClient = await createTask(member, { ...call, clientId: acme });
  expect(await getTask(member, onClient.id)).toMatchObject({ projectId: null, projectName: null, clientId: acme, linkedTo: 'client' });
  await expect(createTask(member, { ...call, projectId: site, clientId: acme })).rejects.toThrow('Link a task to a project or a client, not both.');
  await expect(updateTask(member, onClient.id, { projectId: site })).rejects.toThrow('Link a task to a project or a client, not both.');
  await updateTask(member, onClient.id, { projectId: site, clientId: null });
  expect((await getTask(member, onClient.id)).linkedTo).toBe('project');
  for (const id of ['not-a-uuid', UNKNOWN_ID]) {
    await expect(createTask(member, { ...call, projectId: id }), id).rejects.toThrow('Choose a project from the list.');
    await expect(createTask(member, { ...call, clientId: id }), id).rejects.toThrow('Choose a client from the list.');
  }
});
it('one call marks a task done and one reopens it; a second click changes nothing', async () => {
  const { id } = await createTask(member, { ...call, projectId: site });
  await completeTask(admin, id); await completeTask(admin, id);
  expect(await getTask(member, id)).toMatchObject({ status: 'done', completedAt: expect.any(Date) });
  await reopenTask(member, id); await reopenTask(member, id);
  expect(await getTask(member, id)).toMatchObject({ status: 'todo', completedAt: null });
  expect(await kinds({ projectId: site })).toEqual(['task_completed', 'task_added', 'project_created']);
});
it('choosing Done in the form is the same as marking it done', async () => {
  const { id } = await createTask(member, call);
  await updateTask(member, id, { status: 'done' }); await updateTask(member, id, { status: 'done', title: 'Called' });
  expect(await getTask(member, id)).toMatchObject({ status: 'done', completedAt: expect.any(Date) });
  expect((await kinds('all')).filter((k) => k === 'task_completed')).toHaveLength(1);
  await updateTask(member, id, { status: 'in_progress' });
  expect(await getTask(member, id)).toMatchObject({ status: 'in_progress', completedAt: null });
});
it('two clicks on Done at the same moment write one line', async () => {
  for (const title of ['One', 'Two', 'Three']) {
    const { id } = await createTask(member, { ...call, title });
    await twoConnectionsOpen();
    const results = await Promise.allSettled([completeTask(member, id), completeTask(admin, id)]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect((await pool.query("select count(*)::int as n from activity where kind = 'task_completed' and task_id = $1", [id])).rows[0].n).toBe(1);
  }
});
it('lists open tasks by due date, then priority, and filters', async () => {
  const add = (title: string, more: Partial<TaskInput>) => createTask(member, { ...call, title, ...more });
  await add('A', { dueDate: '2026-12-20', priority: 'high', projectId: site });
  await add('B', { dueDate: '2026-12-21', priority: 'low', clientId: acme });
  await add('C', { dueDate: '2026-12-21', priority: 'high', assigneeId: admin.id });
  await add('D', {});
  const { id: e } = await add('E', { dueDate: '2026-12-19' });
  await completeTask(member, e);
  expect(titles(await listTasks(member))).toEqual(['A', 'C', 'B', 'D']);
  expect(titles(await listTasks(member, { assigneeId: member.id }))).toEqual(['A', 'B', 'D']);
  expect(titles(await listTasks(member, { status: 'done' }))).toEqual(['E']);
  expect(titles(await listTasks(member, { status: 'all' }))).toEqual(['E', 'A', 'C', 'B', 'D']);
  expect(titles(await listTasks(member, { priority: 'high' }))).toEqual(['A', 'C']);
  expect(titles(await listTasks(member, { projectId: site }))).toEqual(['A']);
  expect(titles(await listTasks(member, { clientId: acme }))).toEqual(['A', 'B']);   // through its project, and directly
  expect(titles(await listTasks(member, { assigneeId: member.id, dueOnOrBefore: '2026-12-21' }))).toEqual(['A', 'B']);
  expect(titles(await listTasks(member, { search: ' b ' }))).toEqual(['B']);
  for (const plain of ['%', '_', '\\']) expect(await listTasks(member, { search: plain }), plain).toEqual([]);
  await expect(listTasks(member, { projectId: 'not-a-uuid' })).rejects.toThrow(NotFoundError);
});
it('anyone edits a task; only its creator or an admin deletes it', async () => {
  const { id } = await createTask(member, call);
  await updateTask(other, id, { title: 'Edited by a colleague' });
  expect([(await getTask(member, id)).canDelete, (await getTask(admin, id)).canDelete, (await getTask(other, id)).canDelete]).toEqual([true, true, false]);
  await expect(deleteTask(other, id)).rejects.toThrow(ForbiddenError);
  await deleteTask(member, id);
  await expect(getTask(member, id)).rejects.toThrow(NotFoundError);
});
it('a deleted task leaves its lines on the timeline, with no link', async () => {
  const { id } = await createTask(member, { ...call, clientId: acme });
  await deleteTask(admin, id);
  const [line] = await listActivity(member, { clientId: acme });
  expect(line).toMatchObject({ kind: 'task_added', taskId: null, detail: { title: 'Call the client back' } });
  expect(activityHref(line)).toBe(`/clients/${acme}`);
});
it('deleting a project deletes its tasks', async () => {
  await createTask(member, { ...call, projectId: site });
  await deleteProject(admin, site);
  expect(await listTasks(member, { status: 'all' })).toEqual([]);
  expect(await kinds({ clientId: acme })).toEqual(['client_created']);
});
it('every call with a malformed or unknown id is not found', async () => {
  for (const id of ['not-a-uuid', UNKNOWN_ID, '']) {
    await expect(getTask(member, id), id).rejects.toThrow(NotFoundError);
    await expect(updateTask(member, id, { title: 'X' }), id).rejects.toThrow(NotFoundError);
    await expect(completeTask(member, id), id).rejects.toThrow(NotFoundError);
    await expect(reopenTask(member, id), id).rejects.toThrow(NotFoundError);
    await expect(deleteTask(admin, id), id).rejects.toThrow(NotFoundError);
  }
});

// tests/clients/service.test.ts (added)
it('counts a client’s open projects and open tasks', async () => {
  const { id } = await createClient(member, acme);
  const project = async (name: string) => (await createProject(member, { name, clientId: id, serviceType: 'web_software' })).id;
  const [active, held, finished, dropped] = [await project('Active'), await project('Held'), await project('Finished'), await project('Dropped')];
  await setProjectStatus(member, held, 'on_hold');
  await setProjectStage(member, finished, 4);
  await setProjectStatus(member, dropped, 'cancelled');
  const task = (more: object) => createTask(member, { title: 'T', assigneeId: member.id, ...more });
  await task({ projectId: active });
  await task({ clientId: id });
  await completeTask(member, (await task({ clientId: id })).id);
  await task({});                                              // a general task belongs to no client
  expect(await getClientCounts(member, id)).toEqual({ openProjects: 2, openTasks: 2 });
  await expect(getClientCounts(member, 'not-a-uuid')).rejects.toThrow(NotFoundError);
});
it('deleting a client deletes the tasks linked straight to it', async () => {
  const { id } = await createClient(member, { name: 'Short Lived' });
  await createTask(member, { title: 'Follow up', assigneeId: member.id, clientId: id });
  await deleteClient(admin, id);
  expect(await listTasks(member, { status: 'all' })).toEqual([]);
});
```

- [ ] **Step 2: Run them.** Run: `pnpm test`. Expected: FAIL, service not found.

- [ ] **Step 3: Implement** `schema.ts`, `service.ts` and `getClientCounts`.

- [ ] **Step 4: Run them.** Run: `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/tasks src/server/clients/service.ts tests/tasks tests/clients/service.test.ts
git commit -m "feat: task rules - assignee, due date, links, done and reopen"
```

---

### Task 5: Projects screens

**Files:**
- Create: `src/components/ui/{stage-bar,auto-submit-select}.tsx`, `src/components/activity/timeline.tsx`, `src/server/projects/{forms,actions}.ts`, `src/app/(app)/projects/{page,loading,project-list,project-form,project-detail}.tsx`, `src/app/(app)/projects/filter.ts`, `src/app/(app)/projects/new/{page,loading}.tsx`, `src/app/(app)/projects/[id]/{page,loading}.tsx`, `e2e/projects.spec.ts`
- Modify: `src/components/shell/menu.ts`, `tests/shell/menu.test.ts`, `src/app/ui-kit/{page,demos}.tsx`, `e2e/ui-kit.spec.ts`, `e2e/helpers.ts`, `e2e/clients.spec.ts` (imports `shown` from the helpers), `e2e/shell.spec.ts`
- Test: `tests/projects/forms.test.ts`, `tests/projects/filter.test.ts`

**Interfaces:**
- Consumes: Task 3's service; `listClients`, `listPeople`, `personChoices`, `listActivity`, `describeActivity`, `activityHref`, `businessToday`, `businessTimeZone`, `useChangedFields`, `useSendForm`, `answerOf`, `redrawApp`, `ListDetail`, the UI kit.
- Produces:
  - `StageBar({ label: string; stages: readonly string[]; current: number; onSelect?: (stage: number) => void; disabled?: boolean })`
  - `AutoSubmitSelect({ label: string; name: string; options: Choice[]; defaultValue: string })`: a select whose accessible name is `label` and which submits the form it is in when changed
  - `Timeline({ entries: ActivityEntry[]; timeZone: string; empty: string })`
  - `src/server/projects/forms.ts`: `projectFromForm(form: FormData): ProjectInput`; `projectChangesFromForm(form: FormData): Partial<ProjectInput>`
  - `src/server/projects/actions.ts`: `createProjectAction(form: FormData)`, `updateProjectAction(projectId: string, form: FormData)`, `setProjectStageAction(projectId: string, stage: number)`, `setProjectStatusAction(projectId: string, to: ProjectStatusChange)`, `deleteProjectAction(projectId: string)`; each returns `Promise<ActionResult>`
  - `src/app/(app)/projects/filter.ts`: `type ProjectListFilter = { q: string; status: ProjectStatus | 'all'; type: ServiceType | ''; client: string; owner: string }`; `readFilter(params): ProjectListFilter`; `withFilter(path: string, filter: ProjectListFilter, extra?: Record<string, string>): string`
  - `e2e/helpers.ts`: `shown(locator: Locator): Locator`; `tab(page: Page, name: string): Locator` (a link inside the navigation named "Sections"); `NOT_REACHED: RegExp` (`/Could not reach the server/`); `viewerOf(who: PersonKey): Promise<Viewer>`; `seedClient(name: string, more?: { status?: ClientStatus; ownerId?: string }): Promise<string>`; `seedProject(input: { name: string; clientId: string; serviceType?: ServiceType; dueDate?: string; ownerId?: string; budget?: string }, as?: PersonKey): Promise<string>`; `e2eToday(): string` (`businessToday()`, which in the browser tests is the UTC date). Seeds go through the services, as the member unless `as` says otherwise.

**Decisions:**
- Each action: `requireViewer()`, then `runAction(...)`, then `redrawApp()`. `createProjectAction` redirects to `/projects/{id}`; `deleteProjectAction` redirects to `/projects` (both `RedirectType.replace`).
- `projectChangesFromForm` carries only the fields the form has. `budget` is among them only when the form has a `budget` field, which a member's form never does.
- Menu: a new section `work`, "Work", between `customers` and `admin`, with Projects `/projects` (Tasks joins in Task 6). `newItemsFor` gains `{ label: 'Project', href: '/projects/new' }` after Client.
- `StageBar`: an ordered list whose accessible name is `label`; each stage is a button whose accessible name is exactly the stage's name, the current one teal with `aria-current="step"`, earlier ones shown as passed by colour alone, later ones outlined. Without `onSelect` the stages are plain text. It scrolls sideways on a phone rather than wrapping out of order. It joins the `/ui-kit` showcase under the heading "StageBar".
- `Timeline`: an ordered list named "Activity"; each line is the actor's avatar and name, then `describeActivity(...)` (a link when `activityHref` gives one, its accessible name those words), then the time from `formatDateTime(at, timeZone)` in a `<time>`. With no entries it shows `empty`.
- Three pages, each a `ListDetail` with the same `ProjectList`, as Clients does it: `/projects` (detail: `EmptyState` "Select a project", hint "Or start a new one with New project."), `/projects/new`, `/projects/[id]`. `backHref` is `/projects` with the filter; `backLabel` "Projects".
- `ProjectList`: heading "Projects"; "New project" `PillLink`; one `Form` holding a search box named "Search projects" (parameter `q`), a hidden field carrying the status, and three `AutoSubmitSelect`s named "Filter by kind of work" (`type`: All kinds of work, then the three), "Filter by client" (`client`: All clients, then every client by name) and "Filter by owner" (`owner`: Anyone, then every person); status pills in a navigation named "Show projects": Active (default), On hold, Completed, Cancelled, All (`status`). One `ListCard` per project: title the name, subtitle the client's name, meta "{stage name} · Due {date}" (the date in the danger colour with the word "Overdue" when the project is active and past due), a badge for any status but Active. Every link the list renders is built with `withFilter`, so it keeps the filter. Empty: "No projects yet." with no filter, else "No projects match."
- New-project form (heading "New project"): Name (required), Client (required; "Choose a client…" then the **active** clients; chosen in advance when the address has `?client={id}` of an active client), Kind of work (required; "Choose the kind of work…" then the three; hint "This decides the project’s stages."), Start date, Due date (date inputs), Owner (active people, the viewer suggested), Description, and for admins only Budget (text, decimal keypad, hint "Only admins see this."). Submit "Create project", plus Cancel back to the list.
- Project detail (one client component, `ProjectDetailView`, as `ClientDetailView` is), top to bottom:
  - Action bar: "Save" (Summary tab only; submits the details form by its `useId` id), a `Menu` opened by the pill "Status" with "Put on hold" and "Cancel project" (when Active or Completed) or "Resume" (when On hold or Cancelled), and for admins "Delete" (confirm title "Delete this project?", description "The project and its tasks will be removed. This cannot be undone.", confirm label "Delete project"). "Saved." shows as on a client's page. One place under the bar (`role="alert"`) shows the page's latest refusal, whichever button caused it; the next action that succeeds clears it.
  - Header: `Avatar` of the project's name, the name as `h1`, then an element with `role="group"` and the accessible name "Project facts" holding the status badge (Active, On hold, Completed, Cancelled) and the facts Client (a link to the client), Kind of work, Owner ("No owner"), Due (the date, or "No due date").
  - `StageBar` labelled "Stage" with the stages of the project's kind of work; choosing one calls `setProjectStageAction` at once through `answerOf`; the bar is disabled while that runs and shows the stage the server holds (no guess ahead of the answer).
  - `Tabs`: Summary, Activity (parameter `tab`; the Tasks tab joins in Task 6).
  - Summary: card "Details" (the form: Name, Client (active clients, plus the current one even if inactive, marked "(inactive)"), Kind of work with the hint "Changing this starts the project again at the first stage.", Start date, Due date, Owner (`personChoices` with the current owner kept), Description, and for admins Budget showing `formatMoney`), and card "Progress": "{tasksDone} of {taskCount} tasks done", or "No tasks yet."
  - Activity: card "Activity" with the `Timeline` of `listActivity(viewer, { projectId })`, empty text "Nothing has happened yet."
- The page (a server component) loads the project, the choices and, for the Activity tab, the timeline, and passes the server-rendered tab body to `ProjectDetailView` as `children`. The budget is passed only if `getProject` returned one.

- [ ] **Step 1: Write the failing unit tests**

```ts
// tests/projects/forms.test.ts
const form = (fields: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(fields)) f.set(k, v); return f; };
it('the new-project form reads every field as text', () => {
  expect(projectFromForm(form({ name: 'Site', clientId: 'c1', serviceType: 'web_software', dueDate: '2027-01-31' }))).toEqual({
    name: 'Site', clientId: 'c1', serviceType: 'web_software', startDate: '', dueDate: '2027-01-31', ownerId: '', description: '' });
});
it('an edit carries only the fields the form has', () => {
  expect(projectChangesFromForm(form({ name: 'Site', dueDate: '' }))).toEqual({ name: 'Site', dueDate: '' });
  expect(projectChangesFromForm(form({}))).toEqual({});
});
it('a budget is carried only when the form has one', () => {
  expect('budget' in projectFromForm(form({ name: 'Site' }))).toBe(false);
  expect(projectFromForm(form({ name: 'Site', budget: '1,500' })).budget).toBe('1,500');
  expect(projectChangesFromForm(form({ budget: '' }))).toEqual({ budget: '' });
});

// tests/projects/filter.test.ts
const NONE = { q: '', status: 'active', type: '', client: '', owner: '' } as const;
it('reads the filter from the address and falls back to the defaults', () => {
  expect(readFilter({})).toEqual(NONE);
  expect(readFilter({ q: '  web ', status: 'on_hold', type: 'it_support', client: 'c1', owner: 'u1' })).toEqual({ q: 'web', status: 'on_hold', type: 'it_support', client: 'c1', owner: 'u1' });
  expect(readFilter({ status: 'weird', type: 'plumbing', q: ['a', 'b'] })).toEqual({ ...NONE, q: 'a' });
  expect(readFilter({ q: 'x'.repeat(300) }).q).toHaveLength(200);
});
it('writes only what differs from the defaults, and keeps extra parameters', () => {
  expect(withFilter('/projects', NONE)).toBe('/projects');
  expect(withFilter('/projects/p1', { ...NONE, q: 'web', status: 'all', type: 'it_support' }, { tab: 'activity' })).toBe('/projects/p1?q=web&status=all&type=it_support&tab=activity');
});

// tests/shell/menu.test.ts (changed)
it('the Work section is there for everyone', () => {
  expect(menuFor(member).map((s) => s.id)).toEqual(['main', 'customers', 'work']);
  expect(menuFor(admin).map((s) => s.id)).toEqual(['main', 'customers', 'work', 'admin']);
  expect(newItemsFor(member)).toEqual([{ label: 'Client', href: '/clients/new' }, { label: 'Project', href: '/projects/new' }]);
});
```

- [ ] **Step 2: Write the browser tests**

```ts
// e2e/projects.spec.ts
test.beforeEach(reseed);
const PROJECT_ADDRESS = /\/projects\/[0-9a-f-]{36}$/;
const BUDGET = '8,642,097.53';
const stage = (page: Page, name: string) => page.getByRole('list', { name: 'Stage' }).getByRole('button', { name, exact: true });
const facts = (page: Page) => page.getByRole('group', { name: 'Project facts' });
const box = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const pick = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
const fillNew = async (page: Page, name: string, client = 'Acme Trading', kind = 'Websites & software') => {
  await page.goto('/projects/new');
  await box(page, 'Name').fill(name);
  await pick(page, 'Client').selectOption({ label: client });
  await pick(page, 'Kind of work').selectOption({ label: kind });
};
const newProject = async (page: Page, name: string, client?: string, kind?: string) => {
  await fillNew(page, name, client, kind);
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page).toHaveURL(PROJECT_ADDRESS);
};

test('create a project and walk it through its stages', async ({ page }, info) => {
  await seedClient('Acme Trading');
  await signIn(page, 'member');
  await newProject(page, 'Website redesign');
  await expect(page.getByRole('heading', { name: 'Website redesign' })).toBeVisible();
  await expect(stage(page, 'Planning')).toHaveAttribute('aria-current', 'step');
  await stage(page, 'Development').click();
  await expect(stage(page, 'Development')).toHaveAttribute('aria-current', 'step');
  await expect(facts(page).getByText('Active', { exact: true })).toBeVisible();
  await page.screenshot({ path: `test-results/project-${info.project.name}.png`, fullPage: true });
  await stage(page, 'Launched').click();
  await expect(facts(page).getByText('Completed', { exact: true })).toBeVisible();
  await page.reload();
  await expect(stage(page, 'Launched')).toHaveAttribute('aria-current', 'step');
  await tab(page, 'Activity').click();
  const timeline = page.getByRole('list', { name: 'Activity' });
  await expect(timeline.getByText('moved Website redesign from Development to Launched')).toBeVisible();
  await expect(timeline.getByText('moved Website redesign from Planning to Development')).toBeVisible();
  await expect(timeline.getByText('created project Website redesign')).toBeVisible();
});
test('the new-project form offers only active clients and suggests you as owner', async ({ page }) => {
  await seedClient('Acme Trading'); await seedClient('Dormant Co', { status: 'inactive' });
  await signIn(page, 'member');
  await page.goto('/projects/new');
  await expect(pick(page, 'Client').locator('option')).toHaveText(['Choose a client…', 'Acme Trading']);
  await expect(pick(page, 'Owner').locator('option:checked')).toHaveText(PEOPLE.member.name);
  await expect(pick(page, 'Kind of work').locator('option')).toHaveText(['Choose the kind of work…', 'Websites & software', 'Marketing & design', 'IT services & support']);
});
test('the form says what to fix and keeps what was typed', async ({ page }) => {
  await seedClient('Acme Trading');
  await signIn(page, 'member');
  await fillNew(page, 'Website redesign');
  await shown(page.getByLabel('Start date')).fill('2026-12-10');
  await shown(page.getByLabel('Due date')).fill('2026-12-09');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByText('The due date cannot be before the start date.')).toBeVisible();
  await expect(box(page, 'Name')).toHaveValue('Website redesign');
  await expect(page).toHaveURL(/\/projects\/new$/);
});
test('a double click creates one project', async ({ page }) => {
  await seedClient('Acme Trading');
  await signIn(page, 'member');
  await fillNew(page, 'Solo project');
  await page.getByRole('button', { name: 'Create project' }).dblclick();
  await expect(page).toHaveURL(PROJECT_ADDRESS);
  await page.goto('/projects');
  await expect(page.getByRole('link', { name: /Solo project/ })).toHaveCount(1);
});
test('edit the details; changing the kind of work starts again at the first stage', async ({ page }) => {
  await seedClient('Acme Trading');
  await signIn(page, 'member');
  await newProject(page, 'Website redesign');
  await stage(page, 'Design').click();
  await expect(stage(page, 'Design')).toHaveAttribute('aria-current', 'step');
  await pick(page, 'Kind of work').selectOption({ label: 'IT services & support' });
  await shown(page.getByLabel('Due date')).fill('2027-03-31');
  await save(page).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(stage(page, 'Requested')).toHaveAttribute('aria-current', 'step');
  await expect(facts(page).getByText('31 Mar 2027')).toBeVisible();
  await expect(facts(page).getByText('IT services & support')).toBeVisible();
});
test('put on hold, resume and cancel', async ({ page }) => {
  await seedProject({ name: 'Website redesign', clientId: await seedClient('Acme Trading') });
  await signIn(page, 'member');
  await page.goto('/projects');
  await page.getByRole('link', { name: /Website redesign/ }).click();
  const status = async (item: string, shows: string) => {
    await page.getByRole('button', { name: 'Status' }).click();
    await page.getByRole('menuitem', { name: item }).click();
    await expect(facts(page).getByText(shows, { exact: true })).toBeVisible();
  };
  await status('Put on hold', 'On hold');
  await page.goto('/projects');
  await expect(page.getByRole('link', { name: /Website redesign/ })).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Show projects' }).getByRole('link', { name: 'On hold' }).click();
  await page.getByRole('link', { name: /Website redesign/ }).click();
  await status('Resume', 'Active');
  await status('Cancel project', 'Cancelled');
});
test('the list filters by kind of work, client, owner and search', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'the list has the screen to itself on a phone; one size is enough here');
  const acme = await seedClient('Acme Trading'); const beta = await seedClient('Beta Labs');
  const ada = await viewerOf('admin');
  await seedProject({ name: 'Acme website', clientId: acme, ownerId: ada.id });
  await seedProject({ name: 'Beta campaign', clientId: beta, serviceType: 'marketing_design' });
  await signIn(page, 'member');
  await page.goto('/projects');
  const cards = (name: RegExp) => page.getByRole('link', { name });
  await pick(page, 'Filter by kind of work').selectOption({ label: 'Marketing & design' });
  await expect(page).toHaveURL(/type=marketing_design/);
  await expect(cards(/Beta campaign/)).toBeVisible(); await expect(cards(/Acme website/)).toHaveCount(0);
  await pick(page, 'Filter by kind of work').selectOption({ label: 'All kinds of work' });
  await pick(page, 'Filter by client').selectOption({ label: 'Acme Trading' });
  await expect(cards(/Acme website/)).toBeVisible(); await expect(cards(/Beta campaign/)).toHaveCount(0);
  await pick(page, 'Filter by client').selectOption({ label: 'All clients' });
  await pick(page, 'Filter by owner').selectOption({ label: PEOPLE.admin.name });
  await expect(cards(/Acme website/)).toBeVisible(); await expect(cards(/Beta campaign/)).toHaveCount(0);
  await pick(page, 'Filter by owner').selectOption({ label: 'Anyone' });
  await expect(cards(/Beta campaign/)).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search projects' }).fill('beta');
  await page.keyboard.press('Enter');
  await expect(cards(/Beta campaign/)).toBeVisible(); await expect(cards(/Acme website/)).toHaveCount(0);
  await cards(/Beta campaign/).click();                       // opening a project keeps the filter
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}\?q=beta$/);
  await page.getByRole('searchbox', { name: 'Search projects' }).fill('nothing by this name');
  await page.keyboard.press('Enter');
  await expect(shown(page.getByText('No projects match.'))).toBeVisible();
});
test('a member has no Delete; an admin deletes after confirming', async ({ page }) => {
  const id = await seedProject({ name: 'Short lived', clientId: await seedClient('Acme Trading') });
  await signIn(page, 'member');
  await page.goto(`/projects/${id}`);
  await expect(page.getByRole('heading', { name: 'Short lived' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
  await page.context().clearCookies();
  await signIn(page, 'admin');
  await page.goto('/projects');
  await page.getByRole('link', { name: /Short lived/ }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('The project and its tasks will be removed. This cannot be undone.')).toBeVisible();
  await page.getByRole('button', { name: 'Delete project' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('link', { name: /Short lived/ })).toHaveCount(0);
  await page.goto(`/projects/${id}`);
  await expect(page.getByText("This page doesn't exist")).toBeVisible();
});
test('a Delete confirmation left open is closed when you come back', async ({ page }) => {
  await seedProject({ name: 'Website redesign', clientId: await seedClient('Acme Trading') });
  await signIn(page, 'admin');
  await page.goto('/projects');
  await page.getByRole('link', { name: /Website redesign/ }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Website redesign' })).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});
test('an admin sets a budget; a member has no budget field anywhere', async ({ page }) => {
  await seedClient('Acme Trading');
  await signIn(page, 'admin');
  await fillNew(page, 'Website redesign');
  await box(page, 'Budget').fill('8642097.53');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page).toHaveURL(PROJECT_ADDRESS);
  await expect(box(page, 'Budget')).toHaveValue(BUDGET);
  await box(page, 'Budget').fill('twelve');
  await save(page).click();
  await expect(page.getByText('Enter an amount, like 1500 or 1,500.50.')).toBeVisible();
  const url = page.url();
  await page.context().clearCookies();
  await signIn(page, 'member');
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Website redesign' })).toBeVisible();
  await expect(page.getByLabel('Budget')).toHaveCount(0);
  await expect(page.getByText(/Budget|8,642,097/)).toHaveCount(0);
  await page.goto('/projects/new');
  await expect(box(page, 'Name')).toBeVisible();
  await expect(page.getByLabel('Budget')).toHaveCount(0);
});
test('a malformed or unknown project address shows not-found inside the app', async ({ page }) => {
  await signIn(page, 'member');
  for (const address of ['/projects/not-a-uuid', '/projects/00000000-0000-4000-8000-000000000000', '/projects?client=not-a-uuid']) {
    await page.goto(address);
    await expect(page.getByText("This page doesn't exist")).toBeVisible();
    await expect(page.getByRole('link', { name: 'Rapid Tech CRM' })).toBeVisible();
  }
});
test('a save or a stage click that cannot reach the server says so and loses nothing', async ({ page }) => {
  await seedClient('Acme Trading');
  await signIn(page, 'member');
  await newProject(page, 'Website redesign');
  await shown(page.getByLabel('Description')).fill('Half typed brief');
  const restore = await cutOffActions(page);
  await save(page).click();
  await expect(shown(page.getByText(NOT_REACHED))).toBeVisible();
  await expect(shown(page.getByLabel('Description'))).toHaveValue('Half typed brief');
  await restore();
  await save(page).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(shown(page.getByText(NOT_REACHED))).toHaveCount(0);
  const restoreAgain = await cutOffActions(page);
  await stage(page, 'Design').click();
  await expect(shown(page.getByText(NOT_REACHED))).toBeVisible();
  await expect(stage(page, 'Planning')).toHaveAttribute('aria-current', 'step');
  await restoreAgain();
  await stage(page, 'Design').click();
  await expect(stage(page, 'Design')).toHaveAttribute('aria-current', 'step');
  await page.reload();
  await expect(page.getByLabel('Description')).toHaveValue('Half typed brief');
});
test('saving one field does not undo a colleague’s change to another', async ({ browser, baseURL }) => {
  const id = await seedProject({ name: 'Website redesign', clientId: await seedClient('Acme Trading') });
  const mo = await (await browser.newContext({ baseURL })).newPage(); await signIn(mo, 'member'); await mo.goto(`/projects/${id}`);
  const ada = await (await browser.newContext({ baseURL })).newPage(); await signIn(ada, 'admin'); await ada.goto(`/projects/${id}`);
  await ada.getByLabel('Description').fill('Ada wrote the brief.');
  await save(ada).click(); await expect(ada.getByText('Saved.')).toBeVisible();
  await mo.getByLabel('Due date').fill('2027-02-28');                 // Mo's page is older than Ada's save
  await save(mo).click(); await expect(mo.getByText('Saved.')).toBeVisible();
  await ada.reload();
  await expect(ada.getByLabel('Description')).toHaveValue('Ada wrote the brief.');
  await expect(ada.getByLabel('Due date')).toHaveValue('2027-02-28');
});
test('on a phone the list and the project are separate screens', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  const id = await seedProject({ name: 'Website redesign', clientId: await seedClient('Acme Trading') });
  await signIn(page, 'member');
  await page.goto(`/projects/${id}`);
  await expect(page.getByRole('searchbox', { name: 'Search projects' })).toBeHidden();
  await stage(page, 'Launched').click();                              // the last stage is reachable by scrolling the bar
  await expect(stage(page, 'Launched')).toHaveAttribute('aria-current', 'step');
  await page.getByRole('link', { name: 'Projects', exact: true }).click();
  await expect(page.getByRole('searchbox', { name: 'Search projects' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Website redesign' })).toBeHidden();
});
test('+ New offers a project', async ({ page }) => {
  await signIn(page, 'member');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Project' }).click();
  await expect(page).toHaveURL(/\/projects\/new$/);
});
```

Add `'StageBar'` to `COMPONENTS` in `e2e/ui-kit.spec.ts`, and "Projects" to the links the admin's menu test in `e2e/shell.spec.ts` expects.

- [ ] **Step 3: Run them.** Run: `pnpm test` and `pnpm e2e e2e/projects.spec.ts`. Expected: FAIL (missing modules; `/projects/new` is not found).

- [ ] **Step 4: Implement** the helpers in `e2e/helpers.ts`, `forms.ts`, `actions.ts`, `filter.ts`, the three shared components, the menu, and the three pages.

- [ ] **Step 5: Run everything.** Run: `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e`. Expected: PASS on both projects.

- [ ] **Step 6: Compare by eye.** Open `test-results/project-desktop.png` beside `docs/reference/ui-reference.png` (and `project-phone.png` on its own): the stage bar reads as the reference's stage bar (rounded segments, the current one teal), the header, tabs and cards match a client's page. Adjust and re-run Step 5.

- [ ] **Step 7: Commit**

```bash
git add src/components src/server/projects "src/app/(app)/projects" src/app/ui-kit tests/projects tests/shell e2e
git commit -m "feat: projects screens with a clickable stage bar and timeline"
```

---

### Task 6: Tasks screens and My Work

**Files:**
- Create: `src/server/tasks/{forms,actions}.ts`, `src/components/tasks/{task-row,task-rows}.tsx`, `src/app/(app)/tasks/{page,loading,task-list,task-form,task-detail}.tsx`, `src/app/(app)/tasks/{filter,groups,links}.ts`, `src/app/(app)/tasks/new/{page,loading}.tsx`, `src/app/(app)/tasks/[id]/{page,loading}.tsx`, `src/app/(app)/my-work/{page,loading}.tsx`, `src/app/(app)/my-work/[id]/{page,loading}.tsx`, `e2e/tasks.spec.ts`, `e2e/my-work.spec.ts`
- Modify: `src/components/shell/menu.ts`, `tests/shell/menu.test.ts`, `src/app/(app)/projects/[id]/page.tsx`, `src/app/(app)/projects/project-detail.tsx`, `e2e/helpers.ts`
- Test: `tests/tasks/{forms,filter,groups,links}.test.ts`

**Interfaces:**
- Consumes: Task 4's service; Task 5's components and helpers.
- Produces:
  - `src/server/tasks/forms.ts`: `linkFromField(value: string): { projectId: string | null; clientId: string | null }`; `taskFromForm(form: FormData): TaskInput`; `taskChangesFromForm(form: FormData): Partial<TaskInput>`
  - `src/server/tasks/actions.ts`: `createTaskAction(form: FormData)`, `updateTaskAction(taskId: string, form: FormData)`, `completeTaskAction(taskId: string)`, `reopenTaskAction(taskId: string)`, `deleteTaskAction(taskId: string, backTo: '/tasks' | '/my-work')`; each returns `Promise<ActionResult>`
  - `src/app/(app)/tasks/filter.ts`: `type TaskListFilter = { q: string; status: 'open' | 'todo' | 'in_progress' | 'done' | 'all'; assignee: string; priority: TaskPriority | ''; project: string; client: string }`; `readFilter(params): TaskListFilter`; `withFilter(path, filter, extra?)`; `readShowDone(params): boolean` (My Work's `done=1`)
  - `src/app/(app)/tasks/groups.ts`: `type TaskGroup = { id: DueGroup | 'completed'; label: string; tasks: TaskSummary[] }`; `groupTasks(tasks: TaskSummary[], today: string): TaskGroup[]`
  - `src/app/(app)/tasks/links.ts`: `linkChoices(projects: { id: string; name: string; clientName: string }[], clients: { id: string; name: string }[]): Choice[]`; `linkValue(task: { projectId: string | null; clientId: string | null; linkedTo: 'project' | 'client' | null }): string`
  - `TaskRow({ task: TaskSummary; href: string; today: string; selected?: boolean })` (a client component); `TaskRows({ tasks: TaskSummary[]; hrefFor: (task: TaskSummary) => string; today: string; selectedId?: string })`
  - `TaskList({ viewer, section: 'tasks' | 'my-work', filter, showDone, basePath, selectedId? })`: the middle panel of both sections
  - `e2e/helpers.ts`: `seedTask(input: { title: string; assignee?: PersonKey; dueDate?: string; priority?: TaskPriority; projectId?: string; clientId?: string }, as?: PersonKey): Promise<string>` (assigned to the member unless told otherwise)

**Decisions:**
- The form's "Linked to" is one select, so a task cannot be given two links: its values are `` (Nothing, a general task), `project:{id}` and `client:{id}`; `linkFromField` turns the value into the pair, and anything it does not recognise into `{ projectId: null, clientId: null }`.
- `taskFromForm` reads title, description, assignee, due date and the link as text, and priority and status only when the form has them (the new-task form has no Status). `taskChangesFromForm` carries only the fields the form has, and both `projectId` and `clientId` when the form has `link`.
- `linkChoices`: "Nothing (a general task)", then "Project · {name} ({client})" for each project, then "Client · {name}" for each client. The pages offer projects that are Active or On hold and clients that are Active, plus whatever the task is linked to now.
- Each action: `requireViewer()`, `runAction(...)`, `redrawApp()`. `createTaskAction` redirects to `/tasks/{id}`; `deleteTaskAction` redirects to `backTo` (anything but the two allowed values goes to `/tasks`).
- Menu: section `main` gains My Work `/my-work` after Home; section `work` gains Tasks `/tasks` after Projects. `newItemsFor` gains `{ label: 'Task', href: '/tasks/new' }` last.
- `groupTasks`: open tasks under Overdue, Today, Next 7 days, Later, No date (by `dueGroup`), in that order, then done tasks under "Completed"; groups with no tasks are left out; the order inside a group is the order given.
- `TaskRow`: a round button named "Mark done: {title}" (or "Reopen: {title}" on a done task) beside one link card (to `href`) showing the title (struck through when done), what it is linked to as plain text (project name, else client name, else nothing), the due date ("Overdue · 20 Dec 2026" in the danger colour when open and past due), a "High" badge for high priority, and the assignee's avatar. The button calls `completeTaskAction` / `reopenTaskAction` through `answerOf`; a refusal shows under the row with `role="alert"`. The selected row's link is lime with `aria-current="true"`, as a `ListCard` is.
- `TaskList` for **Tasks**: heading "Tasks"; "New task" `PillLink`; a `Form` with the search box "Search tasks" (`q`), a hidden field carrying the status, and `AutoSubmitSelect`s "Filter by assignee" (`assignee`: Anyone, then people), "Filter by priority" (`priority`: Any priority, High, Medium, Low), "Filter by project" (`project`: All projects, then projects) and "Filter by client" (`client`: All clients, then clients); status pills in a navigation named "Show tasks": Open (default: to do and in progress), To do, In progress, Done, All. Then one `<section>` per group, its accessible name the group's label, with the label as a small heading and its `TaskRow`s. Empty: "No tasks yet." / "No tasks match."
- `TaskList` for **My Work**: heading "My Work"; "New task"; the list is fixed to the viewer's tasks; no search or selects; one link with `role="switch"` named "Show completed" (`aria-checked`), which adds or removes `done=1`. Empty: "Nothing on your plate. Tasks assigned to you show up here."
- Pages: `/tasks`, `/tasks/new`, `/tasks/[id]` and `/my-work`, `/my-work/[id]`, each a `ListDetail` (`backLabel` "Tasks" / "My Work"). The empty detail is `EmptyState` "Select a task". A task opens in the section it was chosen from: rows in Tasks link to `/tasks/{id}`, rows in My Work to `/my-work/{id}`. Any task can be opened under `/my-work/{id}`, also one that has just been given to someone else.
- New-task form (heading "New task"): Title (required), Description, Assigned to (required; active people; the viewer suggested), Due date, Priority (Medium suggested), Linked to (chosen in advance from `?project={id}` or `?client={id}`). Submit "Create task", plus Cancel.
- Task detail (`TaskDetailView`, one client component): action bar "Save", "Mark done" or "Reopen", and "Delete" when `canDelete` (confirm title "Delete this task?", description "This cannot be undone.", label "Delete task"); "Saved." and the one refusal place as on a project. Header: the title as `h1`; an element with `role="group"` named "Task facts" holding the status badge (To do, In progress, Done), a "High priority" badge when high, an "Overdue" badge when open and past due, and the facts Assigned to, Due ("No due date"), Linked to (a link to the project or client, or "General task"). One card "Task" with the form: Title, Description, Assigned to, Due date, Priority, Status, Linked to.
- Projects: the detail gains the tab "Tasks" between Summary and Activity (card "Tasks": `TaskRows` of `listTasks(viewer, { projectId, status: 'all' })`, linking to `/tasks/{id}`; empty "No tasks yet.") and the action-bar link "New task" to `/tasks/new?project={id}`.

- [ ] **Step 1: Write the failing unit tests**

```ts
// tests/tasks/forms.test.ts
it('reads the link select into one link at most', () => {
  expect(linkFromField('project:p1')).toEqual({ projectId: 'p1', clientId: null });
  expect(linkFromField('client:c1')).toEqual({ projectId: null, clientId: 'c1' });
  for (const none of ['', 'lead:l1', 'project:', 'nonsense']) expect(linkFromField(none), none).toEqual({ projectId: null, clientId: null });
});
it('the new-task form reads its fields as text, and a priority or status only when it has one', () => {
  expect(taskFromForm(form({ title: 'Call', assigneeId: 'u1', link: 'client:c1' }))).toEqual({
    title: 'Call', description: '', assigneeId: 'u1', dueDate: '', projectId: null, clientId: 'c1' });
  expect(taskFromForm(form({ title: 'Call', assigneeId: 'u1', priority: 'high' }))).toMatchObject({ priority: 'high', projectId: null, clientId: null });
});
it('an edit carries only the fields the form has, and both halves of a link', () => {
  expect(taskChangesFromForm(form({ title: 'Call back' }))).toEqual({ title: 'Call back' });
  expect(taskChangesFromForm(form({ link: 'project:p1' }))).toEqual({ projectId: 'p1', clientId: null });
  expect(taskChangesFromForm(form({ link: '' }))).toEqual({ projectId: null, clientId: null });
});

// tests/tasks/groups.test.ts — task(title, dueDate, status?) builds a TaskSummary
it('puts open tasks under when they are due, and done ones last', () => {
  const groups = groupTasks([task('Late', '2026-12-20'), task('Now', '2026-12-21'), task('Soon', '2026-12-28'),
    task('Far', '2026-12-29'), task('Whenever', null), task('Finished', '2026-12-01', 'done')], '2026-12-21');
  expect(groups.map((g) => [g.id, g.label, g.tasks.map((t) => t.title)])).toEqual([
    ['overdue', 'Overdue', ['Late']], ['today', 'Today', ['Now']], ['next7', 'Next 7 days', ['Soon']],
    ['later', 'Later', ['Far']], ['none', 'No date', ['Whenever']], ['completed', 'Completed', ['Finished']]]);
});
it('leaves out groups with nothing in them and keeps the order given', () => {
  const groups = groupTasks([task('B', '2026-12-21'), task('A', '2026-12-21')], '2026-12-21');
  expect(groups.map((g) => [g.id, g.tasks.map((t) => t.title)])).toEqual([['today', ['B', 'A']]]);
  expect(groupTasks([], '2026-12-21')).toEqual([]);
});

// tests/tasks/links.test.ts
it('offers nothing, then projects, then clients', () => {
  expect(linkChoices([{ id: 'p1', name: 'Website', clientName: 'Acme' }], [{ id: 'c1', name: 'Acme' }])).toEqual([
    { value: '', label: 'Nothing (a general task)' }, { value: 'project:p1', label: 'Project · Website (Acme)' }, { value: 'client:c1', label: 'Client · Acme' }]);
  expect(linkValue({ projectId: 'p1', clientId: 'c1', linkedTo: 'project' })).toBe('project:p1');
  expect(linkValue({ projectId: null, clientId: 'c1', linkedTo: 'client' })).toBe('client:c1');
  expect(linkValue({ projectId: null, clientId: null, linkedTo: null })).toBe('');
});

// tests/tasks/filter.test.ts
it('reads the filter from the address and falls back to the defaults', () => {
  expect(readFilter({})).toEqual({ q: '', status: 'open', assignee: '', priority: '', project: '', client: '' });
  expect(readFilter({ status: 'done', priority: 'high', assignee: 'u1' })).toMatchObject({ status: 'done', priority: 'high', assignee: 'u1' });
  for (const status of ['open', 'todo', 'in_progress', 'done', 'all']) expect(readFilter({ status }).status).toBe(status);
  expect(readFilter({ status: 'weird', priority: 'urgent' })).toMatchObject({ status: 'open', priority: '' });
  expect(readShowDone({ done: '1' })).toBe(true); expect(readShowDone({ done: 'yes' })).toBe(false); expect(readShowDone({})).toBe(false);
});

// tests/shell/menu.test.ts (changed)
it('lists every section’s pages for an admin', () => {
  expect(menuFor(admin).flatMap((s) => s.items).map((i) => [i.label, i.href])).toEqual([
    ['Home', '/home'], ['My Work', '/my-work'], ['Clients', '/clients'], ['Projects', '/projects'], ['Tasks', '/tasks'], ['Team', '/team']]);
  expect(newItemsFor(member).map((i) => i.label)).toEqual(['Client', 'Project', 'Task']);
});
```

- [ ] **Step 2: Write the browser tests**

```ts
// e2e/tasks.spec.ts
test.beforeEach(reseed);
const TASK_ADDRESS = /\/tasks\/[0-9a-f-]{36}$/;
const facts = (page: Page) => page.getByRole('group', { name: 'Task facts' });
const box = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const pick = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
const row = (page: Page, title: string) => page.getByRole('link', { name: new RegExp(title) });
const group = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

test('create a task for a project, see it there, and finish it there', async ({ page }) => {
  const project = await seedProject({ name: 'Website redesign', clientId: await seedClient('Acme Trading') });
  await signIn(page, 'member');
  await page.goto(`/projects/${project}`);
  await page.getByRole('link', { name: 'New task' }).click();
  await expect(page).toHaveURL(new RegExp(`/tasks/new\\?project=${project}$`));
  await expect(pick(page, 'Linked to').locator('option:checked')).toHaveText('Project · Website redesign (Acme Trading)');
  await expect(pick(page, 'Assigned to').locator('option:checked')).toHaveText(PEOPLE.member.name);
  await box(page, 'Title').fill('Draft the sitemap');
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page).toHaveURL(TASK_ADDRESS);
  await expect(page.getByRole('heading', { name: 'Draft the sitemap' })).toBeVisible();
  await facts(page).getByRole('link', { name: 'Website redesign' }).click();
  await tab(page, 'Tasks').click();
  await page.getByRole('button', { name: 'Mark done: Draft the sitemap' }).click();
  await expect(page.getByRole('button', { name: 'Reopen: Draft the sitemap' })).toBeVisible();
  await tab(page, 'Summary').click();
  await expect(page.getByText('1 of 1 tasks done')).toBeVisible();
  await tab(page, 'Activity').click();
  await expect(page.getByRole('list', { name: 'Activity' }).getByText('completed task Draft the sitemap')).toBeVisible();
});
test('one click marks a task done and one reopens it', async ({ page }, info) => {
  const id = await seedTask({ title: 'Call the client back' });
  await signIn(page, 'member');
  await page.goto(`/tasks/${id}`);
  await page.getByRole('button', { name: 'Mark done', exact: true }).click();
  await expect(facts(page).getByText('Done', { exact: true })).toBeVisible();
  await page.screenshot({ path: `test-results/task-${info.project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Reopen', exact: true }).click();
  await expect(facts(page).getByText('To do', { exact: true })).toBeVisible();
  await page.goto('/tasks');
  await page.getByRole('button', { name: 'Mark done: Call the client back' }).click();
  await expect(row(page, 'Call the client back')).toHaveCount(0);       // the default list shows open tasks
  await page.getByRole('navigation', { name: 'Show tasks' }).getByRole('link', { name: 'Done' }).click();
  await expect(group(page, 'Completed').getByRole('button', { name: 'Reopen: Call the client back' })).toBeVisible();
});
test('edit a task; choosing Done in the form completes it', async ({ page }) => {
  const id = await seedTask({ title: 'Call the client back' });
  await signIn(page, 'member');
  await page.goto(`/tasks/${id}`);
  await box(page, 'Title').fill('Call the client back about the invoice');
  await pick(page, 'Priority').selectOption({ label: 'High' });
  await pick(page, 'Status').selectOption({ label: 'Done' });
  await save(page).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(facts(page).getByText('Done', { exact: true })).toBeVisible();
  await expect(facts(page).getByText('High priority')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reopen', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Call the client back about the invoice' })).toBeVisible();
});
test('the new-task form says what to fix and keeps what was typed', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/tasks/new');
  await box(page, 'Title').fill('   ');
  await box(page, 'Description').fill('Half a thought');
  await shown(page.getByLabel('Due date')).fill('2026-12-31');
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page.getByText('Enter what needs doing.')).toBeVisible();
  await expect(box(page, 'Description')).toHaveValue('Half a thought');
  await expect(shown(page.getByLabel('Due date'))).toHaveValue('2026-12-31');
  await expect(page).toHaveURL(/\/tasks\/new$/);
});
test('a double click creates one task', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/tasks/new');
  await box(page, 'Title').fill('Only once');
  await page.getByRole('button', { name: 'Create task' }).dblclick();
  await expect(page).toHaveURL(TASK_ADDRESS);
  await page.goto('/tasks');
  await expect(row(page, 'Only once')).toHaveCount(1);
});
test('tasks are grouped by when they are due', async ({ page }) => {
  const today = e2eToday();
  await seedTask({ title: 'Was due yesterday', dueDate: addDays(today, -1) });
  await seedTask({ title: 'Due today', dueDate: today });
  await seedTask({ title: 'Due this week', dueDate: addDays(today, 7) });
  await seedTask({ title: 'Due next month', dueDate: addDays(today, 30) });
  await seedTask({ title: 'Whenever' });
  await signIn(page, 'member');
  await page.goto('/tasks');
  for (const [name, title] of [['Overdue', 'Was due yesterday'], ['Today', 'Due today'], ['Next 7 days', 'Due this week'], ['Later', 'Due next month'], ['No date', 'Whenever']]) {
    await expect(group(page, name).getByRole('link')).toHaveCount(1);
    await expect(group(page, name).getByRole('link', { name: new RegExp(title) })).toBeVisible();
  }
  await expect(group(page, 'Overdue').getByText(/Overdue ·/)).toBeVisible();
});
test('the list filters by assignee, priority, project, client and search', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'one size is enough here');
  const acme = await seedClient('Acme Trading');
  const project = await seedProject({ name: 'Website redesign', clientId: acme });
  await seedTask({ title: 'Sitemap', projectId: project, priority: 'high' });
  await seedTask({ title: 'Renewal call', clientId: await seedClient('Beta Labs'), assignee: 'admin' });
  await seedTask({ title: 'Tidy the drive' });
  await signIn(page, 'member');
  await page.goto('/tasks');
  const only = async (titles: string[]) => {
    for (const title of ['Sitemap', 'Renewal call', 'Tidy the drive']) await expect(row(page, title)).toHaveCount(titles.includes(title) ? 1 : 0);
  };
  await only(['Sitemap', 'Renewal call', 'Tidy the drive']);
  await pick(page, 'Filter by assignee').selectOption({ label: PEOPLE.admin.name }); await only(['Renewal call']);
  await pick(page, 'Filter by assignee').selectOption({ label: 'Anyone' }); await only(['Sitemap', 'Renewal call', 'Tidy the drive']);
  await pick(page, 'Filter by priority').selectOption({ label: 'High' }); await only(['Sitemap']);
  await pick(page, 'Filter by priority').selectOption({ label: 'Any priority' }); await only(['Sitemap', 'Renewal call', 'Tidy the drive']);
  await pick(page, 'Filter by project').selectOption({ label: 'Website redesign' }); await only(['Sitemap']);
  await pick(page, 'Filter by project').selectOption({ label: 'All projects' }); await only(['Sitemap', 'Renewal call', 'Tidy the drive']);
  await pick(page, 'Filter by client').selectOption({ label: 'Acme Trading' }); await only(['Sitemap']);   // through its project
  await pick(page, 'Filter by client').selectOption({ label: 'All clients' }); await only(['Sitemap', 'Renewal call', 'Tidy the drive']);
  await page.getByRole('searchbox', { name: 'Search tasks' }).fill('drive');
  await page.keyboard.press('Enter'); await only(['Tidy the drive']);
});
test('a member deletes a task they created, but not a colleague’s', async ({ page }) => {
  const mine = await seedTask({ title: 'Mine to delete' });
  const theirs = await seedTask({ title: 'Made by Ada' }, 'admin');
  await signIn(page, 'member');
  await page.goto(`/tasks/${theirs}`);
  await expect(page.getByRole('heading', { name: 'Made by Ada' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
  await page.goto('/tasks');
  await row(page, 'Mine to delete').click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete task' }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await expect(row(page, 'Mine to delete')).toHaveCount(0);
  await page.goto(`/tasks/${mine}`);
  await expect(page.getByText("This page doesn't exist")).toBeVisible();
});
test('when the server cannot be reached, a click and a save say so and lose nothing', async ({ page }) => {
  const id = await seedTask({ title: 'Call the client back' });
  await signIn(page, 'member');
  await page.goto('/tasks');
  await row(page, 'Call the client back').click();
  await expect(page).toHaveURL(TASK_ADDRESS);
  await box(page, 'Description').fill('Half typed note');
  const restore = await cutOffActions(page);
  await save(page).click();
  await expect(shown(page.getByText(NOT_REACHED))).toBeVisible();
  await expect(box(page, 'Description')).toHaveValue('Half typed note');
  await restore();
  await save(page).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await page.goto('/tasks');
  await cutOffActions(page);
  await page.getByRole('button', { name: 'Mark done: Call the client back' }).click();
  await expect(shown(page.getByText(NOT_REACHED))).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mark done: Call the client back' })).toBeVisible();
  expect((await getTask(await viewerOf('member'), id)).status).toBe('todo');
});
test('a task keeps an assignee who was deactivated later, and offers them to nobody new', async ({ page }) => {
  const id = await seedTask({ title: 'Handover notes', assignee: 'member' }, 'admin');
  await deactivatePerson(await viewerOf('admin'), (await viewerOf('member')).id);
  await signIn(page, 'admin');
  await page.goto(`/tasks/${id}`);
  await expect(pick(page, 'Assigned to').locator('option:checked')).toHaveText(`${PEOPLE.member.name} (deactivated)`);
  await box(page, 'Description').fill('Still theirs');
  await save(page).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await page.goto('/tasks/new');
  await expect(box(page, 'Title')).toBeVisible();
  await expect(pick(page, 'Assigned to').locator('option').filter({ hasText: PEOPLE.member.name })).toHaveCount(0);
});
test('a malformed or unknown task address shows not-found inside the app', async ({ page }) => {
  await signIn(page, 'member');
  for (const address of ['/tasks/not-a-uuid', '/tasks/00000000-0000-4000-8000-000000000000', '/my-work/not-a-uuid', '/tasks?project=not-a-uuid']) {
    await page.goto(address);
    await expect(page.getByText("This page doesn't exist")).toBeVisible();
    await expect(page.getByRole('link', { name: 'Rapid Tech CRM' })).toBeVisible();
  }
});

// e2e/my-work.spec.ts
test.beforeEach(reseed);
test('My Work shows only my tasks, grouped, and the switch shows completed ones', async ({ page }, info) => {
  const today = e2eToday();
  await seedTask({ title: 'Mine today', dueDate: today });
  await seedTask({ title: 'Mine, late', dueDate: addDays(today, -3) });
  await seedTask({ title: 'Ada’s job', dueDate: today, assignee: 'admin' });
  await completeTask(await viewerOf('member'), await seedTask({ title: 'Mine, finished' }));
  await signIn(page, 'member');
  await page.goto('/my-work');
  await expect(page.getByRole('region', { name: 'Overdue' }).getByRole('link', { name: /Mine, late/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Today', exact: true }).getByRole('link', { name: /Mine today/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Ada’s job/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Mine, finished/ })).toHaveCount(0);
  await page.screenshot({ path: `test-results/my-work-${info.project.name}.png`, fullPage: true });
  const showCompleted = page.getByRole('switch', { name: 'Show completed' });
  await expect(showCompleted).toHaveAttribute('aria-checked', 'false');
  await showCompleted.click();
  await expect(page).toHaveURL(/\/my-work\?done=1$/);
  await expect(page.getByRole('switch', { name: 'Show completed' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('region', { name: 'Completed' }).getByRole('link', { name: /Mine, finished/ })).toBeVisible();
});
test('choosing a task in My Work opens it there; on a phone the list gives way to it', async ({ page }, info) => {
  await seedTask({ title: 'Mine today', dueDate: e2eToday() });
  await signIn(page, 'member');
  await page.goto('/my-work');
  await page.getByRole('link', { name: /Mine today/ }).click();
  await expect(page).toHaveURL(/\/my-work\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Mine today' })).toBeVisible();
  if (info.project.name === 'phone') {
    await expect(page.getByRole('switch', { name: 'Show completed' })).toBeHidden();
    await page.getByRole('link', { name: 'My Work', exact: true }).click();
    await expect(page.getByRole('switch', { name: 'Show completed' })).toBeVisible();
  } else {
    await expect(page.getByRole('link', { name: /Mine today/ })).toHaveAttribute('aria-current', 'true');
  }
});
test('a task finished in My Work leaves the list', async ({ page }) => {
  await seedTask({ title: 'Mine today', dueDate: e2eToday() });
  await signIn(page, 'member');
  await page.goto('/my-work');
  await page.getByRole('button', { name: 'Mark done: Mine today' }).click();
  await expect(page.getByRole('link', { name: /Mine today/ })).toHaveCount(0);
  await expect(shown(page.getByText('Nothing on your plate. Tasks assigned to you show up here.'))).toBeVisible();
});
test('the menu has My Work and Tasks, and + New offers a task', async ({ page }, info) => {
  await signIn(page, 'member');
  if (info.project.name === 'phone') await page.getByRole('button', { name: 'Open menu' }).click();
  for (const name of ['My Work', 'Projects', 'Tasks']) await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
  if (info.project.name === 'phone') await page.getByRole('button', { name: 'Close menu' }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Task' }).click();
  await expect(page).toHaveURL(/\/tasks\/new$/);
});
```

- [ ] **Step 3: Run them.** Run: `pnpm test` and `pnpm e2e e2e/tasks.spec.ts e2e/my-work.spec.ts`. Expected: FAIL.

- [ ] **Step 4: Implement** `seedTask`, `forms.ts`, `actions.ts`, `filter.ts`, `groups.ts`, `links.ts`, the task components, the five pages, the menu, and the project's Tasks tab and "New task" link.

- [ ] **Step 5: Run everything.** Run: `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e`. Expected: PASS on both projects.

- [ ] **Step 6: Compare by eye.** Look at `test-results/task-desktop.png`, `my-work-desktop.png` and the two phone ones: grouped rows read as the reference's list column ("Today", "Earlier" there); the done button is clearly a button; nothing is cut off at phone width. Adjust and re-run Step 5.

- [ ] **Step 7: Commit**

```bash
git add src/components src/server/tasks "src/app/(app)/tasks" "src/app/(app)/my-work" "src/app/(app)/projects" tests/tasks tests/shell e2e
git commit -m "feat: tasks screens and My Work"
```

---

### Task 7: The client page — Projects, Tasks, Activity

**Files:**
- Modify: `src/app/(app)/clients/[id]/page.tsx`, `src/app/(app)/clients/client-detail.tsx`, `e2e/clients.spec.ts`

**Interfaces:**
- Consumes: `getClientCounts`, `listProjects`, `listTasks`, `listActivity`, `TaskRows`, `Timeline`, `tab`, the seed helpers.
- Produces: `ClientDetailView` gains the props `tab: 'summary' | 'projects' | 'tasks' | 'activity'`, `counts: { openProjects: number; openTasks: number }`, `tabHrefs: Record<'summary' | 'projects' | 'tasks' | 'activity', string>` and `children` (the server-rendered body of the other three tabs).

**Decisions:**
- Tabs (parameter `tab`, kept with the list's filter): Summary, Projects, Tasks, Activity. An unknown value shows Summary.
- Summary keeps its cards and gains "At a glance": two links to their tabs whose accessible names are "Open projects {n}" and "Open tasks {n}". "Save" shows on Summary only; "Add contact", the status button and "Delete" show on every tab.
- Projects: card "Projects" listing all the client's projects, by name: name (a link to `/projects/{id}`, its accessible name the project's name), stage name, a status badge unless Active, the due date. Empty: "No projects yet." A `PillLink` "New project" to `/projects/new?client={id}`; for an inactive client it is replaced by the text "Set this client to Active to add a project."
- Tasks: card "Tasks" with `TaskRows` of `listTasks(viewer, { clientId, status: 'all' })` (so the tasks of its projects too), linking to `/tasks/{id}`; empty "No tasks yet."; a `PillLink` "New task" to `/tasks/new?client={id}`.
- Activity: card "Activity" with the `Timeline` of `listActivity(viewer, { clientId })`.
- Delete: the confirmation's description becomes "The client, its contacts and the tasks linked to it will be removed. This cannot be undone." A client with projects is refused by the server, and its message shows where a client's refusals show.

- [ ] **Step 1: Write the browser tests** (added to `e2e/clients.spec.ts`)

```ts
test('a client’s page shows its projects, its tasks and what happened', async ({ page }) => {
  const acme = await seedClient('Acme Trading');
  const project = await seedProject({ name: 'Website redesign', clientId: acme });
  await seedTask({ title: 'Draft the sitemap', projectId: project });
  await seedTask({ title: 'Renewal call', clientId: acme });
  await signIn(page, 'member');
  await page.goto(`/clients/${acme}`);
  await expect(page.getByRole('link', { name: 'Open projects 1' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open tasks 2' })).toBeVisible();
  await tab(page, 'Projects').click();
  await expect(page).toHaveURL(/tab=projects$/);
  await expect(page.getByRole('link', { name: 'Website redesign', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'New project' })).toHaveAttribute('href', `/projects/new?client=${acme}`);
  await tab(page, 'Tasks').click();
  await expect(page.getByRole('link', { name: /Draft the sitemap/ })).toBeVisible();   // through its project
  await page.getByRole('button', { name: 'Mark done: Renewal call' }).click();
  await expect(page.getByRole('button', { name: 'Reopen: Renewal call' })).toBeVisible();
  await tab(page, 'Activity').click();
  const timeline = page.getByRole('list', { name: 'Activity' });
  for (const line of ['completed task Renewal call', 'added task Draft the sitemap', 'created project Website redesign', 'added client Acme Trading'])
    await expect(timeline.getByText(line)).toBeVisible();
  await tab(page, 'Summary').click();
  await expect(page.getByRole('link', { name: 'Open tasks 1' })).toBeVisible();
});
test('New project from a client’s page starts with that client chosen', async ({ page }) => {
  const acme = await seedClient('Acme Trading'); await seedClient('Beta Labs');
  await signIn(page, 'member');
  await page.goto(`/clients/${acme}?tab=projects`);
  await page.getByRole('link', { name: 'New project' }).click();
  await expect(page.getByRole('combobox', { name: 'Client', exact: true }).locator('option:checked')).toHaveText('Acme Trading');
});
test('a client with a project cannot be deleted, and the page says why', async ({ page }) => {
  const acme = await seedClient('Acme Trading');
  await seedProject({ name: 'Website redesign', clientId: acme });
  await signIn(page, 'admin');
  await page.goto('/clients');
  await page.getByRole('link', { name: /Acme Trading/ }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('The client, its contacts and the tasks linked to it will be removed. This cannot be undone.')).toBeVisible();
  await page.getByRole('button', { name: 'Delete client' }).click();
  await expect(shown(page.getByText('This client has projects, so it cannot be deleted. Set it to Inactive instead.'))).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Acme Trading' })).toBeVisible();
  await page.getByRole('button', { name: 'Set inactive' }).click();
  await expect(page.getByRole('button', { name: 'Set active' })).toBeVisible();
});
test('an inactive client offers no New project', async ({ page }) => {
  const dormant = await seedClient('Dormant Co', { status: 'inactive' });
  await signIn(page, 'member');
  await page.goto(`/clients/${dormant}?tab=projects`);
  await expect(page.getByText('Set this client to Active to add a project.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'New project' })).toHaveCount(0);
});
```

- [ ] **Step 2: Run them.** Run: `pnpm e2e e2e/clients.spec.ts`. Expected: the four new tests FAIL.

- [ ] **Step 3: Implement** the tabs.

- [ ] **Step 4: Run everything.** Run: `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e`. Expected: PASS; every Phase 1 client test still passes.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(app)/clients" e2e/clients.spec.ts
git commit -m "feat: a client's projects, tasks and timeline on its page"
```

---

### Task 8: Home

**Files:**
- Modify: `src/app/(app)/home/page.tsx`
- Create: `e2e/home.spec.ts`

**Interfaces:**
- Consumes: `listTasks`, `countActiveProjectsByType`, `listProjectsDueSoon`, `listActivity`, `TaskRows`, `Timeline`, `businessToday`, `businessTimeZone`.

**Decisions:**
- Heading `h1` "Hello, {first name}". Three sections, each a `<section>` whose accessible name is its card's title:
  - **My day**: `TaskRows` of `listTasks(viewer, { assigneeId: viewer.id, dueOnOrBefore: today })` (my open tasks that are overdue or due today), linking to `/my-work/{id}`; empty "Nothing due today."; a link "Open My Work".
  - **Projects**: the three kinds of work, each a link to `/projects?type={type}` whose accessible name is "{label} {count of active projects}"; then "Due in the next 14 days": `listProjectsDueSoon(viewer, today)` as links to the project, with the client's name and the due date ("Overdue" badge when past due); empty "No projects are due in the next 14 days."
  - **Recent activity**: `Timeline` of `listActivity(viewer, 'all', 15)`; empty "Nothing has happened yet."
- The Leads and Money cards of spec 7.3 arrive with phases 3 and 4. Nothing on Home reads or shows a budget.

- [ ] **Step 1: Write the browser tests**

```ts
// e2e/home.spec.ts
test.beforeEach(reseed);
const section = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
test('My day shows my overdue and today’s tasks, and one click finishes one', async ({ page }, info) => {
  const today = e2eToday();
  await seedTask({ title: 'Mine today', dueDate: today });
  await seedTask({ title: 'Mine, late', dueDate: addDays(today, -2) });
  await seedTask({ title: 'Mine tomorrow', dueDate: addDays(today, 1) });
  await seedTask({ title: 'Mine, no date' });
  await seedTask({ title: 'Ada’s today', dueDate: today, assignee: 'admin' });
  await signIn(page, 'member');
  await expect(page.getByRole('heading', { name: 'Hello, Mo' })).toBeVisible();
  const myDay = section(page, 'My day');
  await expect(myDay.getByRole('link', { name: /Mine/ })).toHaveText([/Mine, late/, /Mine today/]);
  await expect(myDay.getByRole('link', { name: /Ada’s today/ })).toHaveCount(0);
  await page.screenshot({ path: `test-results/home-work-${info.project.name}.png`, fullPage: true });
  await myDay.getByRole('button', { name: 'Mark done: Mine, late' }).click();
  await expect(myDay.getByRole('link', { name: /Mine, late/ })).toHaveCount(0);
  await expect(section(page, 'Recent activity').getByText('completed task Mine, late')).toBeVisible();
});
test('with nothing due, Home says so', async ({ page }) => {
  await signIn(page, 'member');
  await expect(section(page, 'My day').getByText('Nothing due today.')).toBeVisible();
  await expect(section(page, 'Projects').getByText('No projects are due in the next 14 days.')).toBeVisible();
  await expect(section(page, 'Recent activity').getByText('Nothing has happened yet.')).toBeVisible();
});
test('Projects shows the count per kind of work and what is due soon', async ({ page }) => {
  const today = e2eToday(); const acme = await seedClient('Acme Trading');
  await seedProject({ name: 'Due this week', clientId: acme, dueDate: addDays(today, 5) });
  await seedProject({ name: 'Already late', clientId: acme, serviceType: 'marketing_design', dueDate: addDays(today, -1) });
  await seedProject({ name: 'Far away', clientId: acme, dueDate: addDays(today, 40) });
  await signIn(page, 'member');
  const projects = section(page, 'Projects');
  await expect(projects.getByRole('link', { name: 'Websites & software 2' })).toBeVisible();
  await expect(projects.getByRole('link', { name: 'Marketing & design 1' })).toBeVisible();
  await expect(projects.getByRole('link', { name: 'IT services & support 0' })).toBeVisible();
  await expect(projects.getByRole('link', { name: /Already late|Due this week|Far away/ })).toHaveText([/Already late/, /Due this week/]);
  await projects.getByRole('link', { name: 'Marketing & design 1' }).click();
  await expect(page).toHaveURL(/\/projects\?type=marketing_design$/);
});
test('Recent activity links to what it is about', async ({ page }) => {
  await seedProject({ name: 'Website redesign', clientId: await seedClient('Acme Trading') });
  await signIn(page, 'member');
  await section(page, 'Recent activity').getByRole('link', { name: 'created project Website redesign' }).click();
  await expect(page.getByRole('heading', { name: 'Website redesign' })).toBeVisible();
});
```

- [ ] **Step 2: Run them.** Run: `pnpm e2e e2e/home.spec.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** the page.

- [ ] **Step 4: Run everything.** Run: `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e`. Expected: PASS. Look at `test-results/home-work-desktop.png` and the phone one: calm and spacious, cards on the wash, nothing cut off.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(app)/home" e2e/home.spec.ts
git commit -m "feat: home with my day, projects and recent activity"
```

---

### Task 9: Search

**Files:**
- Create: `src/server/search/service.ts`, `src/components/shell/search-box.tsx`, `src/app/(app)/search/{page,loading}.tsx`, `e2e/search.spec.ts`
- Modify: `src/components/shell/top-bar.tsx`
- Test: `tests/search/service.test.ts`

**Interfaces:**
- Consumes: `cleanSearch`, `asPlainText`, `assertSignedIn`; the tables.
- Produces (`src/server/search/service.ts`):
  - `type SearchHit = { id: string; title: string; subtitle: string | null; href: string }`
  - `type SearchGroup = { hits: SearchHit[]; more: boolean }`
  - `type SearchResults = { clients: SearchGroup; contacts: SearchGroup; projects: SearchGroup; tasks: SearchGroup }`
  - `SEARCH_LIMIT = 8`
  - `searchEverything(viewer: Viewer, query: string): Promise<SearchResults>`
- `SearchBox({ className?: string })`: a `Form` to `/search` with one search box named "Search everything" (parameter `q`).

**Decisions:**
- The query is trimmed and cut to 200 characters; a blank one finds nothing. Matching is plain text, any capitals, anywhere in: a client's name; a contact's name; a project's name; a task's title. Inactive clients, finished projects and done tasks are found too. Each kind is ordered by name and cut to `SEARCH_LIMIT`, with `more` true when there were more. Leads and invoice numbers join in phases 3 and 4.
- A hit: client → `/clients/{id}`, subtitle "Inactive" or null; contact → its client's page, subtitle the client's name; project → `/projects/{id}`, subtitle the client's name; task → `/tasks/{id}`, subtitle its project's name, else its client's name, else "General task". `SearchHit` has no field that could hold money.
- Top bar: from 768 px the `SearchBox` sits between the app name and "+ New"; below that it is replaced by a round link named "Search" to `/search`. The `/search` page shows its own `SearchBox` below 768 px only, so one search box is on screen at any width.
- `/search`: heading "Search"; with no query, "Type a name or a title to find clients, contacts, projects and tasks."; otherwise one `<section>` per kind that has hits, named Clients, Contacts, Projects, Tasks, each a list of `ListCard`s, with "Showing the first 8." under a group whose `more` is true; when nothing matches, "Nothing found for “{query}”."

- [ ] **Step 1: Write the failing tests**

```ts
// tests/search/service.test.ts — `acme`: client "Acme Trading" with contact "Nadia Islam"; `site`: project "Acme website" for it;
// tasks "Call Acme about hosting" (on the project) and "Tidy the drive" (general).
const titles = (group: SearchGroup) => group.hits.map((h) => h.title);
it('finds clients, contacts, projects and tasks, grouped by kind', async () => {
  const found = await searchEverything(member, 'acme');
  expect(titles(found.clients)).toEqual(['Acme Trading']);
  expect(titles(found.contacts)).toEqual([]);
  expect(titles(found.projects)).toEqual(['Acme website']);
  expect(titles(found.tasks)).toEqual(['Call Acme about hosting']);
  expect(titles((await searchEverything(member, 'NADIA')).contacts)).toEqual(['Nadia Islam']);
});
it('a hit says where it leads and what it belongs to', async () => {
  const { contacts } = await searchEverything(member, 'nadia');
  expect(contacts.hits[0]).toEqual({ id: expect.any(String), title: 'Nadia Islam', subtitle: 'Acme Trading', href: `/clients/${acme}` });
  const { clients, projects, tasks } = await searchEverything(member, 'i');
  expect(clients.hits[0]).toEqual({ id: acme, title: 'Acme Trading', subtitle: null, href: `/clients/${acme}` });
  expect(projects.hits[0]).toEqual({ id: site, title: 'Acme website', subtitle: 'Acme Trading', href: `/projects/${site}` });
  expect(tasks.hits.map((h) => [h.title, h.subtitle])).toEqual([['Call Acme about hosting', 'Acme website'], ['Tidy the drive', 'General task']]);
  expect(tasks.hits[0].href).toMatch(/^\/tasks\/[0-9a-f-]{36}$/);
});
it('finds what is inactive, finished or done as well', async () => {
  await setClientStatus(member, acme, 'inactive');
  await setProjectStage(member, site, 4);
  for (const task of await listTasks(member)) await completeTask(member, task.id);
  expect((await searchEverything(member, 'acme')).clients.hits[0].subtitle).toBe('Inactive');
  expect(titles((await searchEverything(member, 'website')).projects)).toEqual(['Acme website']);
  expect(titles((await searchEverything(member, 'drive')).tasks)).toEqual(['Tidy the drive']);
});
it('a blank search finds nothing, and % _ and \\ are plain text', async () => {
  for (const query of ['', '   ', '%', '_', '\\']) {
    const found = await searchEverything(member, query);
    expect(Object.values(found).flatMap((g) => g.hits), query).toEqual([]);
  }
  await createClient(member, { name: '100% Cotton' });
  expect(titles((await searchEverything(member, '100%')).clients)).toEqual(['100% Cotton']);
});
it('shows at most eight of a kind and says when there are more', async () => {
  for (let n = 1; n <= 9; n += 1) await createClient(member, { name: `Zed Works ${n}` });
  const { clients } = await searchEverything(member, 'zed works');
  expect(clients.hits).toHaveLength(SEARCH_LIMIT);
  expect(clients.more).toBe(true);
  expect((await searchEverything(member, 'acme')).clients.more).toBe(false);
});
it('an over-long search is cut, not refused', async () => {
  await expect(searchEverything(member, 'x'.repeat(5000))).resolves.toBeDefined();
});
```

- [ ] **Step 2: Write the browser tests**

```ts
// e2e/search.spec.ts
test.beforeEach(reseed);
const seedAll = async () => {
  const acme = await seedClient('Acme Trading');
  const project = await seedProject({ name: 'Acme website', clientId: acme });
  await seedTask({ title: 'Call Acme about hosting', projectId: project });
  return { acme, project };
};
test('search from the top bar finds each kind and opens a result', async ({ page }, info) => {
  await seedAll();
  await signIn(page, 'member');
  if (info.project.name === 'phone') await page.getByRole('link', { name: 'Search', exact: true }).click();
  const search = page.getByRole('searchbox', { name: 'Search everything' });
  await search.fill('acme');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/search\?q=acme$/);
  await expect(page.getByRole('region', { name: 'Clients' }).getByRole('link', { name: /Acme Trading/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Tasks' }).getByRole('link', { name: /Call Acme about hosting/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Contacts' })).toHaveCount(0);
  await page.screenshot({ path: `test-results/search-${info.project.name}.png`, fullPage: true });
  await page.getByRole('region', { name: 'Projects' }).getByRole('link', { name: /Acme website/ }).click();
  await expect(page.getByRole('heading', { name: 'Acme website' })).toBeVisible();
});
test('searching for what does not exist says so, and an empty search explains itself', async ({ page }) => {
  await seedAll();
  await signIn(page, 'member');
  await page.goto('/search?q=zebra');
  await expect(page.getByText('Nothing found for “zebra”.')).toBeVisible();
  await page.goto('/search');
  await expect(page.getByText('Type a name or a title to find clients, contacts, projects and tasks.')).toBeVisible();
  await page.goto('/search?q=%25');
  await expect(page.getByText('Nothing found for “%”.')).toBeVisible();
});
test('one search box is on screen at any width', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/search');
  await expect(page.getByRole('searchbox', { name: 'Search everything' })).toHaveCount(1);
});
test('search needs a sign-in', async ({ page }) => {
  await page.goto('/search?q=acme');
  await expect(page).toHaveURL(/\/sign-in$/);
});
```

- [ ] **Step 3: Run them.** Run: `pnpm test tests/search` and `pnpm e2e e2e/search.spec.ts`. Expected: FAIL.

- [ ] **Step 4: Implement** the service, the box, the top bar and the page.

- [ ] **Step 5: Run everything.** Run: `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e`. Expected: PASS on both projects.

- [ ] **Step 6: Commit**

```bash
git add src/server/search src/components/shell "src/app/(app)/search" tests/search e2e/search.spec.ts
git commit -m "feat: search across clients, contacts, projects and tasks"
```

---

### Task 10: Money never reaches a member — the sweep

**Files:**
- Create: `tests/money/member-sees-no-money.test.ts`, `e2e/money.spec.ts`

**Interfaces:**
- Consumes: every service of Tasks 2 to 9 and every screen.

**Decisions:**
- This task adds no product code unless a test finds a leak; a leak is fixed in the service that leaks, never by hiding it in a page.
- The service sweep calls every function a member's page can call and looks at everything returned. A second test lists every function the service files export and fails when one is in neither the "swept" nor the "changes things" list, so a read added in a later phase cannot skip the sweep.
- The browser sweep records the body of every response the member's browser receives (pages, and the data Next.js sends for navigations and actions) and looks for the budget in all of them: hidden by styling would still be found.

- [ ] **Step 1: Write the tests**

```ts
// tests/money/member-sees-no-money.test.ts
const TRACE = /8[,.]?642[,.]?097|864209753|1[,.]?357[,.]?908|135790864|budget/i;
const SWEPT = ['listClients', 'getClient', 'getClientCounts', 'listPeople', 'listProjects', 'getProject', 'countActiveProjectsByType',
  'listProjectsDueSoon', 'listTasks', 'getTask', 'listActivity', 'searchEverything'];
const CHANGES = ['createClient', 'updateClient', 'setClientStatus', 'deleteClient', 'addContact', 'updateContact', 'makePrimaryContact',
  'removeContact', 'addPerson', 'changeRole', 'deactivatePerson', 'reactivatePerson', 'resetPassword', 'createProject', 'updateProject',
  'setProjectStage', 'setProjectStatus', 'deleteProject', 'createTask', 'updateTask', 'completeTask', 'reopenTask', 'deleteTask'];

it('nothing a member can ask for carries the budget', async () => {
  // Seeded as the admin: client `acme` with a contact; project `site` "Website redesign" with budget 8,642,097.53 and a due
  // date four days after `today`, moved one stage, its owner changed, its budget changed to 1,357,908.64 and back; a task
  // `task` on it, completed.
  const answers = {
    listClients: await listClients(member, { status: 'all' }), getClient: await getClient(member, acme),
    getClientCounts: await getClientCounts(member, acme), listPeople: await listPeople(member),
    listProjects: await listProjects(member, { status: 'all', search: 'website' }), getProject: await getProject(member, site),
    countActiveProjectsByType: await countActiveProjectsByType(member), listProjectsDueSoon: await listProjectsDueSoon(member, today),
    listTasks: await listTasks(member, { status: 'all' }), getTask: await getTask(member, task),
    listActivity: [await listActivity(member, 'all', 200), await listActivity(member, { projectId: site }), await listActivity(member, { clientId: acme })],
    searchEverything: [await searchEverything(member, 'website'), await searchEverything(member, '8642097'), await searchEverything(member, 'budget')],
  };
  expect(Object.keys(answers).sort()).toEqual([...SWEPT].sort());
  for (const [name, answer] of Object.entries(answers)) expect(JSON.stringify(answer), name).not.toMatch(TRACE);
  expect((await getProject(admin, site)).budget).toBe(864209753);          // it is there for the admin, so the sweep is not vacuous
});
it('every service function is either swept above or one that changes things', async () => {
  // The six service modules: clients, people, projects, tasks, activity, search (each `import * as`).
  const modules = [clientsService, peopleService, projectsService, tasksService, activityService, searchService];
  const exported = modules.flatMap((m) => Object.entries(m).filter(([, v]) => typeof v === 'function').map(([name]) => name));
  expect(exported.sort()).toEqual([...SWEPT, ...CHANGES].sort());
});

// e2e/money.spec.ts
test.beforeEach(reseed);
const TRACE = /8[,.]?642[,.]?097|864209753/;
test('no page and no data sent to a member contains a budget', async ({ page }) => {
  const acme = await seedClient('Acme Trading');
  const project = await seedProject({ name: 'Website redesign', clientId: acme, dueDate: addDays(e2eToday(), 4), budget: '8,642,097.53' }, 'admin');
  const task = await seedTask({ title: 'Draft the sitemap', projectId: project });
  const bodies: Promise<string>[] = [];
  page.on('response', (response) => {
    if (/text|json|x-component|javascript/.test(response.headers()['content-type'] ?? '')) bodies.push(response.text().catch(() => ''));
  });
  await signIn(page, 'member');
  for (const address of ['/home', '/my-work', '/projects', `/projects/${project}`, `/projects/${project}?tab=tasks`,
    `/projects/${project}?tab=activity`, '/projects/new', '/tasks', `/tasks/${task}`, `/clients/${acme}`, `/clients/${acme}?tab=projects`,
    `/clients/${acme}?tab=activity`, '/search?q=website', '/search?q=8642097']) {
    await page.goto(address);
    await expect(page.getByRole('link', { name: 'Rapid Tech CRM' })).toBeVisible();
    await expect(page.getByText(/budget/i)).toHaveCount(0);
    expect(await page.content(), address).not.toMatch(TRACE);
  }
  // Moving around inside the app fetches data instead of pages; an action answers with data too.
  await page.goto('/projects');
  await page.getByRole('link', { name: /Website redesign/ }).click();
  const design = page.getByRole('list', { name: 'Stage' }).getByRole('button', { name: 'Design', exact: true });
  await design.click();
  await expect(design).toHaveAttribute('aria-current', 'step');
  await shown(page.getByLabel('Description')).fill('Edited by a member');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  const received = await Promise.all(bodies);
  expect(received.length).toBeGreaterThan(20);
  for (const body of received) expect(body).not.toMatch(TRACE);
  // The member's save did not touch it.
  expect((await getProject(await viewerOf('admin'), project)).budget).toBe(864209753);
});
test('the same pages do show the budget to an admin', async ({ page }) => {
  const project = await seedProject({ name: 'Website redesign', clientId: await seedClient('Acme Trading'), budget: '8,642,097.53' }, 'admin');
  await signIn(page, 'admin');
  await page.goto(`/projects/${project}`);
  await expect(page.getByRole('textbox', { name: 'Budget', exact: true })).toHaveValue('8,642,097.53');
});
```

- [ ] **Step 2: Run them.** Run: `pnpm test tests/money` and `pnpm e2e e2e/money.spec.ts`. Expected: PASS if Tasks 3 to 9 kept the rule. A failure is a leak: fix it in the service that leaks, name the leaking answer in the commit message, and re-run.

- [ ] **Step 3: Prove the sweep can fail.** Temporarily add `budget: projects.budget` to the columns `listProjects` selects and returns; run both commands; expected: both FAIL (the first naming `listProjects`, the second the `/projects` address). Remove the line; run again; expected: PASS. Nothing of this step is committed.

- [ ] **Step 4: Commit**

```bash
git add tests/money e2e/money.spec.ts
git commit -m "test: a member is never sent a budget, by any route"
```

---

### Task 11: Phase check and the owner's how-to

**Files:**
- Modify: `README.md`

- [ ] **Step 1: README.** "What works so far" becomes phases 1 and 2 (add: projects with stages per kind of work, tasks, My Work, Home, search, the activity timeline). In "Start it on this PC", after the `.env` step, one line: `BUSINESS_TIME_ZONE` decides which day counts as "today" (leave it out to use this PC's time zone). In "Good to know" add: a client that has projects cannot be deleted, set it to Inactive instead; an inactive client gets no new projects until it is set Active again; a project's budget is seen by admins only and has no currency sign until Settings arrives; reaching a project's last stage marks it Completed. Keep the tone and the plain words of the page as it is.

- [ ] **Step 2: Full check.** The build goes to a folder of its own, so the build the owner starts the app from is left alone until they update on purpose.

Run: `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e && NEXT_DIST_DIR=.next/check pnpm build`
Expected: every command exits 0; no warning about a page that reads who is signed in outside a loading boundary.

- [ ] **Step 3: Start as the owner would, on a scratch database.** The owner's own data in `crm_dev` is not touched. Create a database `crm_check` in the running container, run the migrations against it (`DATABASE_URL` pointed at it), create an admin with `createAccount`, and start the built app with `NEXT_DIST_DIR=.next/check`, `DATABASE_URL` pointed at `crm_check`, `BETTER_AUTH_URL=http://127.0.0.1:3200` and `next start -H 127.0.0.1 -p 3200`. In a browser at `http://127.0.0.1:3200`: sign in; add a member on Team; create a client; create a project for it with a budget; click through its stages to the last; add a task due today and finish it from Home; search for the project; open the client's Activity tab; sign in as the member and open the project (no budget). Expected: each step works, with no error in the server's output. Stop the server and drop `crm_check`.

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "docs: what phase 2 adds and how it behaves"
```

---

## Calls the owner should check

Made by the planner to fit the design; each is easy to change now.

1. **Which day is "today".** The business time zone is a setting in the app's settings file; left out, the PC's own zone is used (Asia/Dhaka on this PC). The Settings screen that replaces it comes with phase 4.
2. **Completed follows the stage.** Reaching the last stage marks a project Completed; moving it back a stage makes it Active again. On hold and Cancelled are chosen by hand from a "Status" menu and never move the stage; "Resume" returns the project to Active (or Completed, at the last stage).
3. **A project's client can be changed later**, to an active client. Its timeline moves with it.
4. **A budget has no currency sign yet** (it shows as `8,642,097.53`); the sign arrives with Settings in phase 4. Budget changes are never written to the timeline.
5. **A task always belongs to one person**, and a new task suggests you. A task links to one project, one client, or nothing.
6. **Deleting a client that has no projects also deletes the tasks linked straight to it**; the confirmation says so.
7. **Home's "due in the next 14 days" also lists active projects that are already overdue**, marked Overdue.
8. **Search opens a results page** from a box in the top bar (a search button on a phone), showing up to eight of each kind.
9. **The timeline records exactly**: created, stage changed, owner changed, task added, task completed. Comments and files join it in phase 5, money events (admins only) in phase 4.
