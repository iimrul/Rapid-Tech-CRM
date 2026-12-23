# Rapid Tech CRM

A private CRM for Rapid Tech: one place for the team to keep leads, clients, projects, tasks and invoices. Each person signs in with their own account; there is no public sign-up.

**What works so far (phases 1 to 4):**

- Signing in, your profile, the Team screen (admins add people, set roles, reset passwords, deactivate), and Clients with their contacts.
- Projects, each moving along the stages of its kind of work (websites & software, marketing & design, IT services & support): click a stage to move the project there.
- Tasks: for one person, with a due date, linked to a project, a client or nothing. One click marks a task done.
- My Work: your own tasks, grouped by when they are due.
- Leads: the people and companies who might become clients, from New to Won or Lost. A won lead becomes a client.
- Invoices and payments, for admins only: drafts, a number when sent, part payments, Paid and Overdue, a PDF to send, and what each client and project was billed and has paid.
- Settings, for admins only: the business's details and logo for invoices, the currency, invoice numbering and the time zone.
- Home: what is due today, the open leads, the projects due soon, the tasks finished this month, what happened lately, and for admins the money owed.
- Analytics, third in the menu: how the business is doing, in bubble and bar charts. Pointing at a column of bubbles, or tapping it, shows its exact figures. **Work** (tasks finished each week, open and overdue tasks, active projects by kind of work and by stage) and **Team** (each person's open, overdue and finished tasks) are for everyone; **Money** (invoiced and received by month, what is outstanding and overdue, the clients invoiced most) is for admins only. "This month" is set against the same days of last month.
- Search, in the bar at the top: leads, clients, contacts, projects and tasks by name, and for admins invoices by number.
- A timeline of what happened, on every lead, client and project.

> For now the app and its database can be opened **only from the PC they run on** — not from other devices on the same network, and not from the internet. Making it reachable by the team is the last phase; the list of what that needs is at the end of this page.

## Start it on this PC

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/), [Node.js 22](https://nodejs.org/) and [pnpm](https://pnpm.io/installation). Run the commands in a terminal opened in this folder.

1. Open Docker Desktop and wait until it says it is running.
2. Install what the app needs:

   ```powershell
   pnpm install
   ```

3. Start the database:

   ```powershell
   pnpm db:up
   ```

4. Create your settings file (first time only):

   ```powershell
   Copy-Item .env.example .env
   ```

   Then make a secret:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```

   Open `.env` and put the line it printed after `BETTER_AUTH_SECRET=`, replacing what is there. Keep `.env` to yourself; it is never saved to git.

   The line `BUSINESS_TIME_ZONE=` in the same file decides which day counts as "today" (for due dates and what is overdue). Leave the line out to use this PC's own time zone.

5. Prepare the database (first time, and again after every update of the app):

   ```powershell
   pnpm db:migrate
   ```

6. Create your own admin account (first time only). It asks for your name, email and a password; the password is not shown while you type.

   ```powershell
   pnpm setup:admin
   ```

7. Build the app (first time, and again after every update of the app):

   ```powershell
   pnpm build
   ```

8. Start it:

   ```powershell
   pnpm start
   ```

9. Open <http://localhost:3000> and sign in.

Everyone else gets an account from you: **Team → Add person**. You give them a temporary password yourself, and they choose their own the first time they sign in.

## Stop it

- Stop the app: press `Ctrl+C` in the terminal where `pnpm start` is running.
- Stop the database (your data is kept):

  ```powershell
  docker compose stop
  ```

To start again later: open Docker Desktop, then `pnpm db:up` and `pnpm start`.

## Good to know

- **A page says "Something went wrong":** most often the database is not running. Open Docker Desktop, run `pnpm db:up`, then press **Try again**.
- **Someone forgot their password:** an admin opens Team, then the person's menu, then **Reset password**.
- **The only admin is locked out:** run `pnpm setup:admin --force` to add another admin.
- **Someone leaves:** deactivate them on the Team screen. Accounts are never deleted, so their name stays on what they worked on.
- **Money** is for admins only. Members never see it: not a project's budget, a lead's estimated value, an invoice, a payment or Settings. Amounts are shown with the currency chosen in Settings; in forms you type plain numbers, like `1,500.50`.
- **A client that has projects cannot be deleted.** Set it to Inactive instead: it leaves the everyday lists and everything about it is kept.
- **An inactive client gets no new projects** until it is set to Active again. Its existing projects stay and can still be worked on.
- **The look** is Rapid Tech's own colours: navy text on a pale page, white cards, and one strong blue for the main button of a screen, links and charts. Whatever is selected (the menu entry, a list card, a tab) is pale blue. Green, amber and red are kept for done, needs attention and overdue. The design is in `docs/superpowers/specs/2026-12-23-brand-look-and-analytics-design.md`.
- **Night mode:** the menu under your initials (top right) has **Night mode**, which turns every screen dark; the same entry then reads **Day mode**. Each browser remembers its own choice (clearing the saved data it keeps for the CRM returns it to following the device). A device where nobody has used the switch follows its own setting: dark if the device is set to dark. Invoice PDFs and emails stay as they are. The two looks are two short lists of colours in `src/app/globals.css`; the design is in `docs/superpowers/specs/2026-12-23-night-mode-design.md`.
- **A project's last stage finishes it:** reaching the last stage marks the project Completed, and moving it back a stage makes it Active again. On hold and Cancelled are chosen by hand from the project's Status menu.

## Phase 3: Sales

**Leads**, under Sales in the menu, are the people and companies who might become clients. A lead moves along five stages: New, Contacted, Proposal sent, then Won or Lost.

- **Adding a lead:** **+ New**, then **Lead**. Only the contact's name is needed. The company, the kinds of work it is after, where it came from and its owner are optional; you are suggested as the owner.
- **The list** shows the open leads, grouped by stage. **All leads** adds the won and lost ones. Search it by name or company, and filter it by owner or kind of work.
- **Moving a lead:** click a stage on its stage bar, as on a project.
- **Lost** asks why it was lost. Clicking Lost again on a lost lead changes the reason.
- **Won** asks who the lead became:
  - **a new client**, made from the lead's company and contact (you can change them first), or
  - **an existing client**, which must be Active. The lead's contact is added to it unless you untick the box.

  Either way the lead is linked to that client: the lead's page links to the client, and the client's Summary lists its leads.
- **Reopening:** a won or lost lead can be moved back to an open stage. A won lead keeps its client. Marked Won again, it goes back to that same client without asking, and no second client is made.
- **Follow-ups** are ordinary tasks linked to the lead: **New task** on the lead's page.
- **The estimated value** of a lead is for admins only, like a project's budget. Members never see it on any page and cannot set it. It is not shown in any list, on Home or in search, for admins either.
- **Home** counts the open leads at each stage and lists the leads added in the last 7 days.
- **Deleting a lead** is for admins. It also removes the lead's tasks and its timeline; a client it was won into stays. Deleting a client keeps the leads won into it, with their whole history; each then says its client was deleted.

## Phase 4: Money

**Invoices**, under Money in the menu, and **Settings**, under Admin, are for admins only. A member has neither in the menu, and every invoice and Settings address answers "This page doesn't exist" for them.

- **Settings first:** the business's name, address, phone, email and tax number, and its logo (a PNG or JPEG of up to 500 KB), go on every invoice. Choose the currency there: a 3-letter code (like USD or BDT) and the sign to show (like $ or ৳). The default tax %, the invoice number prefix (`INV-` unless you change it), the payment instructions printed on invoices, and the business time zone, which decides what "today" and "overdue" mean, are there too.
- **A new invoice:** **+ New**, then **Invoice**, or **New invoice** on a client's or a project's Invoices tab. Choose the client (and a project if you like) and add lines: a description, a quantity (like 1 or 2.5) and a price. A discount and a tax % are optional; the totals add up as you type. It is kept as a **Draft**: no number yet, changed freely, or deleted.
- **Mark as sent** gives it the next number: INV-0001, INV-0002 and on. A number is never used twice, not even after a void. The next number can be moved forward in Settings, never back to one already used.
- **Record payment** when money arrives: the amount (no more than is still owed), the day it was paid (not a future day) and how. A part payment makes the invoice **Partly paid**; when nothing is owed it is **Paid**. A payment recorded by mistake can be deleted, and the status moves back.
- **Overdue** shows on a sent invoice past its due date while something is still owed.
- **Changing a sent invoice:** while it has no payments it can be edited; once it has any, only its notes can change. A sent invoice is never deleted: **Void** it instead, which needs it to have no payments (delete them first). A voided invoice keeps its number and stays in the list, and counts for nothing. Voiding cannot be undone.
- **Download PDF** on an invoice gives a printable PDF named after its number (like `INV-0001.pdf`), with the logo and business details from Settings.
- **The Invoices list** filters by status (Unpaid and Overdue among them) and by client, and adds up what it shows: invoiced, paid, outstanding and overdue. Drafts and voided invoices count for nothing anywhere.
- **Where else money shows, for admins:** Home's Money card (outstanding, overdue, and received this month); a client's Summary (invoiced, paid, still due); a project's Summary (its budget beside what was invoiced and paid); an Invoices tab on both; search, by invoice number; and the timeline, which notes each invoice created, sent or voided and each payment recorded or deleted.
- **A client with invoices cannot be deleted,** like one with projects: set it to Inactive instead.

## Phase 5: Working together

Everyone signed in can comment on, and attach files to, any lead, client, project or task. None of it is money, so members can too.

- **Comments:** on a lead, client or project, open its **Comments** tab; on a task, they are under the task. You can edit your own comments; you, or an admin, can delete them. Each comment is noted on the timeline.
- **Files:** the **Files** tab, or under a task. Any kind of file, up to 25 MB. A file is always downloaded, never opened in the browser, and only by someone signed in. Whoever added it, or an admin, can remove it. Files are kept on this PC in `storage/files` (see `FILES_DIR` below), not in the database.
- **Deleting** a lead, client, project or task also deletes its comments and files.
- **Repeating tasks:** on a task, set **Repeat** to Days, Weeks or Months and **Every** to how many (left empty, 1). A repeating task needs a due date. When it is marked done, the next one is added at once, with the same details, due one interval later. Finished late, the missed ones are skipped and it keeps its rhythm: a Monday task stays on Mondays, and a task on the 31st falls on the last day of shorter months. **Reopening** a done one removes its next one while nobody has started it, commented on it or attached a file to it; after that it cannot be reopened. Set Repeat to **Does not repeat** to stop it.
- **The bell**, at the top, says how many notifications are unread. You are told when someone else gives you a task or comments on one of yours, and, from the daily job, when a task of yours is due tomorrow, due today, and once when it is overdue. Choosing one opens its task; **Mark all as read** clears the count. Everyone sees only their own.
- **The daily job** adds the due-date reminders (and sends the morning emails). Without it, nobody is told when a task is due. Run it once a day, in the morning: by hand with `pnpm daily` in this folder, or every morning on its own (see the next section). Running it twice on the same day changes nothing, so it is always safe to run it again.
  - **Online:** the server runs it itself, every day at 08:00 Dhaka time, and catches up when it was off at that time (see "Going online" below). A host where only a web address can be called could use `https://<your address>/jobs/daily` instead, with the header `Authorization: Bearer <CRON_SECRET>`; without `CRON_SECRET` set, that address does not exist.
- **The morning email** (optional) lists a person's tasks due today and overdue, with a link to each; with nothing due, there is no email. It needs an email account to send from (the `SMTP_` settings and `MAIL_FROM` below). Once those are set, each person switches it on in **Profile**; until then Profile has no switch.

### The daily job every morning, on this PC

Open PowerShell in this folder and run this block once. It adds a task to Windows Task Scheduler that runs `pnpm daily` here at 8:00 every morning (or as soon as the PC is on, if it was off at 8:00), and writes how each run went to `storage\daily-job.log`:

```powershell
New-Item -ItemType Directory -Force storage | Out-Null
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument '/c pnpm daily >> storage\daily-job.log 2>&1' -WorkingDirectory (Get-Location).Path
$trigger = New-ScheduledTaskTrigger -Daily -At 8am
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable
Register-ScheduledTask -TaskName 'Rapid Tech CRM daily job' -Action $action -Trigger $trigger -Settings $settings
```

- **The database must be running** (Docker Desktop open) when it runs. If it was not, the log shows an error for that morning: run `pnpm daily` by hand that day.
- **To see that it ran,** open `storage\daily-job.log`. Each run adds a line like `Daily job for 2026-12-22: 3 reminders added, 0 emails sent, 0 failed.`
- **It runs while you are signed in to Windows.** To run it now, without waiting for the morning: `Start-ScheduledTask -TaskName 'Rapid Tech CRM daily job'`.
- **To stop it,** or before setting it up again at another time (like `-At 7:30am`): `Unregister-ScheduledTask -TaskName 'Rapid Tech CRM daily job'`.

### Settings for Phase 5

All optional; add them to `.env` and start the app again.

| Setting | What it is |
| --- | --- |
| `FILES_DIR` | The folder attached files are kept in. Left out: `storage/files` in this folder. Back it up with the database. |
| `CRON_SECRET` | A password of at least 32 characters for the `/jobs/daily` address. Make one with the same command as `BETTER_AUTH_SECRET`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` | The email account's sending (SMTP) server, from your email provider. The port is 587 unless you set it; set `SMTP_SECURE=true` for port 465. |
| `MAIL_FROM` | Who the email is from, like `Rapid Tech CRM <crm@example.com>`. |

## Try the demo copy

A separate copy of the app filled with sample clients, projects, leads, tasks, invoices, comments, files and notifications, to try everything without touching your real data. It has its own database (`crm_demo`) and its own files folder (`storage/demo-files`), and answers on this PC only, at http://localhost:3200.

```powershell
pnpm demo:seed
```

```powershell
pnpm demo:build
```

```powershell
pnpm demo:start
```

The demo people (an admin and two members) and their passwords are at the top of `scripts/demo-seed.ts`. Sign in as the admin to see everything, or as a member to see the app as your team does, without money. Running `pnpm demo:seed` again puts the sample data back as it was; `pnpm demo:build` is needed again only after the app's code changes. To stop the demo, press Ctrl+C in its window.

## Run the checks

The browser checks need a browser of their own, installed once:

```powershell
pnpm exec playwright install chromium
```

```powershell
pnpm test
```

```powershell
pnpm e2e
```

`pnpm test` checks the rules (who may do what, what is stored). `pnpm e2e` drives the real screens in a browser, at desktop and phone size; it takes several minutes. Both need the database running (`pnpm db:up`).

The checks use two separate throwaway databases, `crm_test` and `crm_e2e`, which they empty as they go. They never touch `crm_dev`, where your real data lives.

Two more, used before saving changes to the code:

```powershell
pnpm lint
```

```powershell
pnpm typecheck
```

For working on the code, `pnpm dev` starts the app in development mode instead of `pnpm build` and `pnpm start`.

## Where things are

- `docs/superpowers/specs/` — the design: what the CRM does and why.
- `docs/superpowers/plans/` — the build plan for each phase.
- `src/app/` — the screens. `src/server/` — the rules and data. `src/db/` and `drizzle/` — the database tables.
- `tests/` and `e2e/` — the checks.

## Going online

Online, the CRM is three containers on one server (`deploy/compose.yaml`): the database, the app
and Caddy, which serves it over https with a free certificate. Only Caddy can be reached from
outside. The app is built from the `Dockerfile` on this PC and sent to the server ready to run,
because a free server with 1 GB of memory can run the CRM but not build it.

- `deploy/setup-server.sh` gets a new Ubuntu server ready, once: 2 GB of swap, Docker, its
  firewall, automatic security updates, the settings file `/srv/rapid-tech-crm/.env` with freshly
  made secrets, and the timers for the daily job (08:00) and the backup (02:30).
- `scripts/deploy.ps1` puts this folder's last commit live. It needs Docker Desktop running, and
  sends the server only the parts of the app it does not have yet. When the new version does not
  answer, the server puts the one before it back online (`deploy/deploy.sh`).
  `scripts/deploy.ps1 -Setup -Site …` runs the setup above on a new server.
- `deploy/backup.sh` and `deploy/restore.sh` save and put back the database and the files;
  `scripts/backup-pull.ps1` copies the newest backup to this PC.
- [docs/owner-guide.md](docs/owner-guide.md): running it day to day.

Done before it went online:

- Sign-in attempts are limited: within 15 minutes, after 5 failures for one email from one
  address, 20 for one email from all addresses, or 20 from one address, the next try waits. A
  wrong current password on the change-password screen counts the same way.
- https only. The sign-in cookies are then sent over https only (the sign-in library's own rule
  when its address starts with https).
- The database has its own strong password, made on the server, and so does
  `BETTER_AUTH_SECRET`; the app refuses to start with the example secret.
- The sign-in library's own web address (`/api/auth/…`) is gone: the app's screens sign in
  through the app itself.
- Nightly backups of the database and of the files, kept 14 days, and a way to put one back.
- The daily job runs on the server from a timer, so `/jobs/daily` stays closed (no `CRON_SECRET`).
