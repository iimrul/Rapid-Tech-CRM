# Rapid Tech CRM

A private CRM for Rapid Tech: one place for the team to keep clients, projects and tasks, and later leads and invoices. Each person signs in with their own account; there is no public sign-up.

**What works so far (phases 1 to 3):**

- Signing in, your profile, the Team screen (admins add people, set roles, reset passwords, deactivate), and Clients with their contacts.
- Projects, each moving along the stages of its kind of work (websites & software, marketing & design, IT services & support): click a stage to move the project there.
- Tasks: for one person, with a due date, linked to a project, a client or nothing. One click marks a task done.
- My Work: your own tasks, grouped by when they are due.
- Leads: the people and companies who might become clients, from New to Won or Lost. A won lead becomes a client.
- Home: what is due today, the open leads, the projects due soon, and what happened lately.
- Search, in the bar at the top: leads, clients, contacts, projects and tasks by name.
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
- **Money** is for admins only. Members never see it. Today that is a project's budget and a lead's estimated value; invoices and payments come in a later phase. A budget has no currency sign yet (it shows as `1,500.00`); the sign arrives with the Settings screen.
- **A client that has projects cannot be deleted.** Set it to Inactive instead: it leaves the everyday lists and everything about it is kept.
- **An inactive client gets no new projects** until it is set to Active again. Its existing projects stay and can still be worked on.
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

## Before it goes online

Not done yet, on purpose: these belong to the last phase ("going online"), and the app must not be opened to a network or the internet before them.

- Limit repeated sign-in attempts (today nothing slows down password guessing).
- Serve it over https, with cookies that are only sent over https.
- A database with its own strong password instead of the throwaway `crm`/`crm` of this PC's test database.
- A freshly generated `BETTER_AUTH_SECRET` and the real address in `BETTER_AUTH_URL`; refuse to start with the example secret.
- Close the sign-in library's own web address (`/api/auth/…`), which the app's screens do not use.
- Backups of the database, and a way to restore them.
