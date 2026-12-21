# Rapid Tech CRM — Phase 5: Working Together Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Comments and files on leads, clients, projects and tasks; tasks that repeat; a bell with reminders; a daily job that creates due-date reminders and sends an optional morning email.

**Architecture:** Comments and files each live in one table with four nullable links (lead, client, project, task) and a check that exactly one is set, cascading with their record, like tasks' own links. A file's bytes sit behind a small storage interface (a local folder now); its row's id is the storage key, and every delete that cascades file rows removes their bytes after the transaction. A repeating task keeps its rhythm in three columns (every, unit, anchor); completing it creates the next occurrence in the same transaction, linked back by a unique `previous_id`, so there is only ever one. Notifications are rows for one person with an optional unique dedupe key; the daily job inserts reminders with `on conflict do nothing` and claims each morning email in a table keyed by person and day, so running it twice changes nothing.

**Tech Stack:** As Phase 4, plus `nodemailer` (SMTP) for the morning email.

**Spec:** `docs/superpowers/specs/2026-12-20-rapid-tech-crm-design.md` — sections 7.8 (recurring tasks), 7.9, 7.10, 7.11, 7.12, 7.15 (Profile), 8 rules 6–9, 10 (files, daily job, email, configuration).

## Global Constraints

- Everyone signed in and active may comment on, and attach files to, any lead, client, project or task (members see everything except money; none of this is money). A comment is edited only by its author and deleted by its author or an admin. A file is removed by whoever added it or an admin.
- A file is at most 25 MB (26,214,400 bytes), any type. Every download checks that the person is signed in and active; it is sent as an attachment with `nosniff`, never shown inline. Upload size is checked before the body is read.
- Deleting a lead, client, project or task deletes its comments and files, and the files' stored bytes.
- A recurring task repeats every N days, weeks or months (N from 1 to 99) and must have a due date. Exactly one open occurrence at a time; the next is created when the current one is marked done (by the tick, the Done status or the edit form), never by the daily job. The next due date keeps the rhythm: the anchor plus whole intervals, the first that is after the current due date and on or after today; a month that has no such day uses its last day. Each occurrence copies title, description, assignee, priority, link, rhythm and creator; comments and files stay with their occurrence. Reopening a done occurrence removes its next occurrence only while that one is untouched (To do, no comments, no files); otherwise it is refused with an explanation. Setting the open occurrence to "Does not repeat" stops future ones.
- The bell: a person is told when a task is given to them by someone else, when someone else comments on a task of theirs, and by the daily job when a task of theirs is due tomorrow, due today, and once when it is overdue. An unread count shows on the bell; choosing a notification marks it read and opens the task. People see only their own notifications.
- The daily job: one address, `/jobs/daily`, accepted only with `Authorization: Bearer <CRON_SECRET>` and not found when `CRON_SECRET` is not set; on this PC the same job runs with `pnpm daily`. Running it twice on one day creates nothing new and sends nothing twice. "Today" and "tomorrow" use the business time zone.
- The morning email is optional: sent only when SMTP is set up (`SMTP_HOST` and `MAIL_FROM`) and the person switched it on in Profile, listing their open tasks due today and overdue; with nothing due, no email. With SMTP not set up, the Profile switch is hidden.
- Configuration only through environment variables, all optional here: `FILES_DIR` (default `storage/files`, git-ignored), `CRON_SECRET` (at least 32 characters), `SMTP_HOST`, `SMTP_PORT` (default 587), `SMTP_SECURE` (`true` for port 465), `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`.
- Conventions as before: services own the rules and take the `Viewer` first; actions are thin (`requireViewer` → `runAction` → `redrawApp`); route handlers check the viewer themselves; field refusals with `refuseField`; every new page has `loading.tsx`; lines wrapped by hand at 100 columns; one migration per task that changes tables, applied to `crm_dev` with `pnpm db:migrate`; commits with explicit file lists.

## Review Focus

1. Two people ticking the same repeating task done at the same moment create exactly one next occurrence. → Task 3, `two people completing it at once create one next occurrence`.
2. A file's download is refused to a signed-out or deactivated person even with an old cookie, is always an attachment with `nosniff`, and a name with quotes, a line break or non-English letters neither breaks the header nor changes it. → Task 2, `the download header survives any file name` and `a deactivated person gets no file`.
3. Deleting a project, client, lead or task removes the stored bytes of every file under it, its tasks' files included; removing one file removes its bytes. → Task 2, `deleting a record removes the stored files under it`.
4. The daily job run twice on one day (or twice at once) creates no second reminder and sends no second email; a failed send is tried again on the next run. → Task 5 and Task 6 tests.
5. A monthly task on the 31st comes back on the 28th or 29th in February and on the 31st again in March; a weekly Monday task finished late skips the missed weeks and stays on Mondays. → Task 3, `nextDueDate` cases.

---

### Task 1: Comments

**Files:**
- Create: `src/db/schema/collab.ts` (`comments`), `src/server/targets.ts`, `src/server/comments/{schema,service,actions}.ts`, `src/components/collab/comments-card.tsx` (server), `src/components/collab/comment-thread.tsx` (client)
- Modify: `src/db/schema/index.ts`, `src/db/schema/work.ts` (activity kinds `comment_added`, `file_added`), `src/lib/activity-text.ts`, the task page (a Comments card), the lead, client and project pages and views (a Comments tab), `src/app/(app)/clients/filter.ts`
- Test: `tests/comments/service.test.ts`, `tests/lib/activity-text.test.ts`, `e2e/comments.spec.ts`

**Interfaces:**
- Produces: `type TargetKind = 'lead' | 'client' | 'project' | 'task'`; `type Target = { kind: TargetKind; id: string }`; `targetColumns(target): { leadId, clientId, projectId, taskId }` (one set, the rest null); `resolveTarget(tx, target): Promise<{ timeline: { leadId, clientId, projectId, taskId }; taskTitle: string | null }>` (NotFoundError when gone; a task's timeline is its link, a project's names its client, a lead's the client it was won into).
- Produces: `listComments(viewer, target): Promise<CommentView[]>` oldest first, `CommentView = { id, body, authorId, authorName, createdAt: Date, editedAt: Date | null, canEdit, canDelete }`; `addComment(viewer, target, { body }): Promise<{ id }>`; `editComment(viewer, id, { body })`; `deleteComment(viewer, id)`.
- Produces: `<CommentsCard target={…} />`, used by Task 2's pages too.

- [ ] **Step 1: Write the failing tests** (`tests/comments/service.test.ts`): `a comment on each kind of record is listed oldest first with its author`; `an empty comment or one over 5,000 characters is refused under its field` (`fieldErrors.body`); `only the author edits a comment; the author or an admin deletes it` (member editing an admin's comment → ForbiddenError; admin editing a member's → ForbiddenError; admin deleting it → gone); `a comment on a task writes a line on the timelines of its project and client` (kind `comment_added`, detail `{ title }`); `a comment on a record that no longer exists is refused` (NotFoundError); `deleting a project deletes the comments on it and on its tasks`. In `activity-text.test.ts`: `comment_added` reads "Sara commented" and, with a title, "Sara commented on the task “Draft the sitemap”".
- [ ] **Step 2: Run** `pnpm vitest run tests/comments tests/lib/activity-text.test.ts` — Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** the table (`body`, `authorId`, four links with `on delete cascade`, `createdAt`, `updatedAt`, `editedAt`; check `comments_one_target`: `num_nonnulls(...) = 1`; an index per link), `db:generate`, `db:migrate`; the targets module; the service (body trimmed, 1–5,000 characters: "Write a comment." / "A comment can be at most 5,000 characters."); the activity wording; actions `addCommentAction(kind, id, _prev, formData)`, `editCommentAction(id, _prev, formData)`, `deleteCommentAction(id)`.
- [ ] **Step 4: Run** the tests — Expected: PASS.
- [ ] **Step 5: Screens:** the thread (author, time in the business zone, "edited", the text with its line breaks; Edit and Delete for whoever may; Delete asks first) and a box with **Add comment**. Task page: a Comments card under the details. Lead, client and project pages: a **Comments** tab after Activity. E2E `e2e/comments.spec.ts`: `a comment on a task is added, edited and deleted` and `a project's Comments tab keeps the thread`, at both sizes.
- [ ] **Step 6: Run** lint, typecheck, `pnpm test`, the new e2e file — Expected: all pass. **Commit** `feat: comments on leads, clients, projects and tasks`.

### Task 2: Files

**Files:**
- Create: `src/server/files/{storage,service,actions,names}.ts`, `src/app/files/[id]/route.ts` (download), `src/app/files/upload/route.ts` (upload), `src/components/collab/files-card.tsx` (server), `src/components/collab/file-upload.tsx` and `file-remove.tsx` (client)
- Modify: `src/db/schema/collab.ts` (`files`), `src/env.ts` (`FILES_DIR`), `.env.test`, `.env.e2e`, `src/proxy.ts` (upload excluded from the matcher), the delete functions of projects, clients, leads and tasks, `src/lib/activity-text.ts`, the four pages (a Files card or tab)
- Test: `tests/files/service.test.ts`, `tests/files/names.test.ts`, `e2e/files.spec.ts`

**Interfaces:**
- Consumes: Task 1's `Target`, `targetColumns`, `resolveTarget`.
- Produces: `interface FileStore { put(key: string, bytes: Uint8Array): Promise<void>; get(key: string): Promise<Uint8Array | null>; remove(key: string): Promise<void> }`; `fileStore(): FileStore` (local folder `FILES_DIR`); `MAX_FILE_BYTES = 26_214_400`; `listFiles(viewer, target): Promise<FileView[]>` newest first, `FileView = { id, name, size, addedById, addedByName, createdAt: Date, canRemove }`; `addFile(viewer, target, { name, type, bytes }): Promise<{ id }>`; `readFileForDownload(viewer, id): Promise<{ name, bytes }>`; `removeFile(viewer, id)`; `storedFilesUnder(tx, { projectId } | { clientId } | { leadId } | { taskId }): Promise<string[]>` and `removeStoredFiles(ids): Promise<void>` (best effort, after commit); `cleanFileName(name): string`; `attachmentHeader(name): string`.

- [ ] **Step 1: Write the failing tests:** `a file is kept, listed newest first with its size and who added it, and read back byte for byte`; `an empty file and one over 25 MB are refused`; `only the person who added a file, or an admin, removes it, and its bytes go too`; `deleting a record removes the stored files under it` (a project with a file on it and one on its task; a lead; a client; a task — each time the bytes are gone from the folder); `a deactivated person gets no file` (ForbiddenError or NotFound from `readFileForDownload`); `names.test.ts`: `cleanFileName` drops folders, control characters and trims to 200 characters (empty → "file"); `the download header survives any file name` (quotes, `\r\n`, "রিপোর্ট.pdf": one line, `filename="…"` ASCII-only, `filename*=UTF-8''…` percent-encoded).
- [ ] **Step 2: Run** `pnpm vitest run tests/files` — Expected: FAIL.
- [ ] **Step 3: Implement** the table (`name`, `size` 1–26,214,400, `contentType`, `addedById`, four cascading links, one-target check, `createdAt`), migration; storage; service (the bytes are written inside the transaction that inserts the row, so a failed write keeps no row); `file_added` timeline line ("Sara added the file “brief.pdf”", plus "to the task “…”" on a task); the deletes collect `storedFilesUnder` before deleting and remove the bytes after the transaction.
- [ ] **Step 4: Run** the tests — Expected: PASS.
- [ ] **Step 5: Routes and screens.** Upload `POST /files/upload` (form fields `kind`, `id`, `file`): no viewer → 401 JSON; no `Content-Length` → 411; over 25 MB plus 1 MB of form overhead → 413 "A file can be at most 25 MB."; otherwise `addFile`, `redrawApp`, JSON `{ ok }` or `{ ok: false, error }`. The proxy matcher leaves `/files/upload` out, so the body is not cut at the proxy's 10 MB. Download `GET /files/{id}`: no active viewer → 404; `Content-Type: application/octet-stream`, `Content-Disposition: attachment…`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, `Content-Security-Policy: default-src 'none'; sandbox`. Screens: a list (name as a download link, size, who, when, Remove for whoever may, asking first) and an upload box that says what went wrong. Task page: a Files card; lead, client, project pages: a **Files** tab. The delete confirmations of a project, client, lead and task say that its comments and files go too. E2E `e2e/files.spec.ts`: `a file attached to a task downloads as it was and can be removed`, `a file over 25 MB is refused with a message`, `a file asked for while signed out leads to signing in`.
- [ ] **Step 6: Run** lint, typecheck, `pnpm test`, the e2e file — Expected: pass. **Commit** `feat: files on leads, clients, projects and tasks`.

### Task 3: Recurring tasks

**Files:**
- Create: `src/lib/repeat.ts`
- Modify: `src/db/schema/work.ts` (tasks: `repeatEvery`, `repeatUnit` enum `repeat_unit`, `repeatAnchor`, `previousId` unique, checks), `src/server/tasks/{schema,service}.ts`, the task form and task page
- Test: `tests/lib/repeat.test.ts`, `tests/tasks/recurring.test.ts`, `e2e/recurring.spec.ts`

**Interfaces:**
- Produces: `type RepeatUnit = 'day' | 'week' | 'month'`; `addInterval(date, every, unit): string`; `nextDueDate({ anchor, every, unit, currentDue, today }): string`; `describeRepeat(every, unit): string` ("Every day", "Every 2 weeks", "Every month"). `TaskInput` gains `repeatEvery?: string` and `repeatUnit?: RepeatUnit | ''`; `TaskDetail` gains `repeatEvery`, `repeatUnit`, `hasNext`.

- [ ] **Step 1: Write the failing tests.** `repeat.test.ts`: weekly from Monday 2026-12-07, current due 2026-12-07, today 2026-12-05 → 2026-12-14 (early: one interval); today 2026-12-23 → 2026-12-28 (late: missed weeks skipped, still Monday); monthly anchor 2027-01-31: current 2027-01-31 → 2027-02-28, current 2027-02-28 → 2027-03-31; 2028 → 2028-02-29; every 2 days; `describeRepeat` wording. `recurring.test.ts`: `completing a repeating task creates the next one, due one interval later, with the same details`; `two people completing it at once create one next occurrence` (two `completeTask` in parallel → one row with `previousId`); `marking it done from the edit form repeats it too`; `a repeating task needs a due date` (`fieldErrors.dueDate`); `reopening removes an untouched next occurrence`; `reopening is refused once the next one was started, commented on or given a file` (each case: RuleError with the explanation, nothing changed); `setting the open one to Does not repeat stops future ones`.
- [ ] **Step 2: Run** `pnpm vitest run tests/lib/repeat.test.ts tests/tasks/recurring.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** the columns (checks: every and unit both set or both null, every 1–99, a repeating task has a due date and an anchor; `previous_id` unique, `on delete set null`), migration; `repeat.ts`; the schema (a unit with an empty every means 1; refusal "A repeating task needs a due date."); create sets the anchor to the due date; an update that changes the due date or the rhythm moves the anchor to the new due date; complete (tick, status, form) creates the next occurrence in the same transaction under the row lock unless one exists, writing no "task added" line; reopen (Reopen, status, form) deletes an untouched next occurrence or refuses: "This task repeats, and its next one has already been started or has comments or files, so this one cannot be reopened."
- [ ] **Step 4: Run** the tests — Expected: PASS; then `pnpm test`.
- [ ] **Step 5: Screens:** the task form gets **Repeat** (Does not repeat / Days / Weeks / Months) and **Every** (a number); the task page shows "Repeats every 2 weeks". E2E `e2e/recurring.spec.ts`: `a weekly task ticked done comes back a week later`.
- [ ] **Step 6: Run** lint, typecheck, the e2e file — Expected: pass. **Commit** `feat: tasks that repeat`.

### Task 4: Notifications and the bell

**Files:**
- Create: `src/server/notifications/{notify,service,actions}.ts`, `src/lib/notification-text.ts`, `src/app/(app)/notifications/{page,loading}.tsx`, `src/app/notifications/unread/route.ts`, `src/components/shell/bell.tsx`
- Modify: `src/db/schema/collab.ts` (`notifications`, enum `notification_kind`), `src/server/tasks/service.ts` (create, assignee change), `src/server/comments/service.ts` (comment on a task), `src/components/shell/top-bar.tsx`
- Test: `tests/notifications/service.test.ts`, `tests/lib/notification-text.test.ts`, `e2e/notifications.spec.ts`

**Interfaces:**
- Produces: `notify(tx, { userId, kind, taskId, actorId?, dedupeKey? }): Promise<void>` (on conflict do nothing); `listNotifications(viewer, limit?): Promise<NotificationView[]>` newest first, `NotificationView = { id, kind, taskId, taskTitle, actorName: string | null, createdAt: Date, read: boolean }`; `countUnread(viewer): Promise<number>`; `openNotification(viewer, id): Promise<{ taskId: string }>`; `markAllRead(viewer): Promise<void>`; `describeNotification(view): string`.

- [ ] **Step 1: Write the failing tests:** `giving someone else a task tells them; giving one to yourself does not`; `changing the assignee tells the new one`; `a comment on a task tells its assignee, not the commenter`; `the next occurrence of a repeating task tells no one`; `people see only their own notifications, newest first, and opening one marks it read` (someone else's id → NotFoundError); `mark all as read leaves nothing unread`; wording: "Sara gave you a task: Draft the sitemap", "Due tomorrow: …", "Due today: …", "Overdue: …", "Sara commented on …".
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** the table (`userId`, `kind`, `taskId` cascading, `actorId`, `dedupeKey` unique, `createdAt`, `readAt`; index on user and time), migration, the service and the hooks.
- [ ] **Step 4: Run** — Expected: PASS; then `pnpm test`.
- [ ] **Step 5: Screens:** a bell in the top bar, a link to `/notifications` named "Notifications" or "Notifications, 3 unread", with the count on it; it asks `GET /notifications/unread` (`{ unread }`, `no-store`; 401 without a viewer) when the page changes, on focus and every minute. `/notifications`: newest first, unread ones marked, each a button that opens the task (`openNotificationAction` → redirect), and **Mark all as read**. E2E `e2e/notifications.spec.ts`: `a task given by the admin shows on the member's bell and opens from there`.
- [ ] **Step 6: Run** lint, typecheck, the e2e file — Expected: pass. **Commit** `feat: the bell: told when a task is given to you or commented on`.

### Task 5: The daily job and reminders

**Files:**
- Create: `src/server/jobs/daily.ts`, `src/app/jobs/daily/route.ts`, `scripts/daily.ts`
- Modify: `src/env.ts` (`CRON_SECRET`), `src/proxy.ts` (`/jobs/daily` open), `package.json` (`"daily": "tsx --env-file=.env scripts/daily.ts"`)
- Test: `tests/jobs/daily.test.ts`, `tests/jobs/route.test.ts`

**Interfaces:**
- Consumes: Task 4's `notify`.
- Produces: `runDailyJob(options?: { send?: MailSender }): Promise<{ day: string; reminders: number; emails: number; failed: number }>` (Task 6 fills in `emails` and `failed`).

- [ ] **Step 1: Write the failing tests:** `reminds the assignee of tasks due tomorrow, due today and overdue`; `running it twice on one day adds nothing` (also two runs at once); `an overdue task is reminded once, and a new due date gets its own reminders`; `a done task, a task with no due date and an inactive person's task get none`; `route.test.ts`: without `CRON_SECRET` → 404; with it, no or a wrong bearer → 404, the right one → 200 with the counts (the module re-imported after `vi.stubEnv`).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** the job (`businessToday()`, open tasks of active people due tomorrow, today or before today; dedupe keys `due_tomorrow:{task}:{date}`, `due_today:{task}:{date}`, `overdue:{task}:{date}`), the route (GET and POST, constant-time comparison of the secret), the script (prints the counts).
- [ ] **Step 4: Run** — Expected: PASS; `pnpm test`. **Commit** `feat: the daily job: due-date reminders on the bell`.

### Task 6: The morning email

**Files:**
- Create: `src/server/mail/mailer.ts`, `src/server/jobs/morning-email.ts`, `src/server/people/preferences.ts`
- Modify: `src/db/schema/auth.ts` (`user.morningEmail`), `src/db/schema/collab.ts` (`morning_emails`: user and day, primary key), `src/env.ts` (SMTP variables, `MAIL_FROM`), `src/server/jobs/daily.ts`, the Profile page, `package.json` (`nodemailer`, `@types/nodemailer`)
- Test: `tests/jobs/morning-email.test.ts`, `tests/people/preferences.test.ts`, `e2e/shell.spec.ts`

**Interfaces:**
- Produces: `type MailMessage = { to: string; subject: string; text: string; html: string }`; `type MailSender = (message: MailMessage) => Promise<void>`; `mailConfigured(): boolean`; `smtpSender(): MailSender`; `morningEmailFor({ name, tasks, today, appUrl }): MailMessage`; `setMorningEmail(viewer, on: boolean): Promise<void>`; `getMorningEmail(viewer): Promise<boolean>`.

- [ ] **Step 1: Write the failing tests:** `each person who switched it on gets one email listing their tasks due today and overdue` (a fake sender records messages); `nobody gets a second email on the same day, and a failed send is tried again on the next run`; `no email when nothing is due, when it is switched off, or when email is not set up`; `the email escapes titles and links each task`; `a person switches their own morning email on and off`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** the column and table, migration; the mailer (nodemailer transport from the environment); the email (subject "Your tasks for {date}", "Due today" and "Overdue" lists with links to `{BETTER_AUTH_URL}/tasks/{id}`); the job claims `(person, day)` before sending and releases it when sending fails; the Profile switch (**Morning email**, on or off), shown only when `mailConfigured()`.
- [ ] **Step 4: Run** — Expected: PASS; `pnpm test`. E2E in `shell.spec.ts`: `Profile has no morning email switch while email is not set up`. **Commit** `feat: the morning email of tasks due today and overdue`.

### Task 7: Sweep, README and the full check

**Files:**
- Modify: `tests/money/member-sees-no-money.test.ts` (the new modules' reads swept, their changes listed), `README.md` ("Phase 5: Working together", setting up the daily job and the email), `.env.example`
- [ ] **Step 1:** Extend the sweep; run it — Expected: PASS.
- [ ] **Step 2:** README and `.env.example`.
- [ ] **Step 3: Full check:** `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm e2e`, `NEXT_DIST_DIR=.next/check pnpm build` — Expected: every command exits 0. **Commit** `test: …` and `docs: what phase 5 adds and how it behaves`.
