# Phase 6: Going Online, and the Owner's Answers — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the CRM online on the owner's Oracle Cloud free-tier server with backups and a daily
job, after three changes the owner asked for: a won lead's client can be corrected (picked with a
search box), invoice PDFs print Bengali and ৳, and invoice numbers carry the year.

**Architecture:** One Docker image runs the app (`next start`) and its one-off commands (migrate,
create the admin, the daily job). On the server, Docker Compose runs the app, PostgreSQL 17 and
Caddy (HTTPS from Let's Encrypt) side by side; only Caddy is reachable from outside. Code reaches
the server by `git push` over SSH from the owner's PC, so the server never needs GitHub access.
systemd timers run the daily job at 08:00 Asia/Dhaka and a nightly backup.

**Tech Stack:** as before (Next.js 16.5, React 19.3, PostgreSQL 17, Drizzle, Better Auth,
@react-pdf/renderer 4.9); Docker, Docker Compose v2, Caddy 2, Ubuntu 24.04 on Ampere (arm64).

**Spec:** `docs/superpowers/specs/2026-12-20-rapid-tech-crm-design.md` (section 12, phase 6:
"choose hosting with the owner, deploy, set up backups, create the first admin, write a short
how-to for the owner").

**The owner's answers (22 Dec 2026), the design for this plan:**

- A lead won into the wrong client "should be flexible and the picker be a search box".
- Bengali font for PDFs: "yes do"; download approved: Hind Siliguri Regular and Bold and its
  licence (OFL) from github.com/google/fonts, folder ofl/hindsiliguri.
- Yearly invoice numbers, "add from 1363 instead of 0001", and on 1 January "keep counting,
  never restart": 2026-1363, 2026-1364… then 2027-1365.
- Lakh/crore grouping: no.
- Hosting: "Oracle Cloud Infrastructure free tier for now"; address: a free one for now.
- Merge pull request #1 first (done: a4d973c).

## Global Constraints

- Money never reaches a member, by any route (spec 6). New pages and actions keep the checks.
- No public sign-up; every page and action checks the signed-in, active person on the server.
- Secrets come only from environment variables; on the server they are generated there and never
  printed, committed, typed into a web form or baked into the image.
- The daily job can run twice on the same day without duplicates (spec 8.9).
- Every file download checks that the person is signed in (spec 8.8).
- Must not rely on a host's free plan that forbids business use; the app ships with a container
  definition so it runs on any host that runs containers (spec 10).
- English only, light theme only. Lines wrapped by hand at 100 columns; LF line endings.
- Never seed, run the daily job against, or change `crm_dev` (the owner's own database).

## Review Focus

1. Changing a won lead's client while someone deletes either client or edits the lead: the lead
   ends linked to exactly one existing client, and its lines follow the link.
2. A PDF mixing English, Bengali, ৳ and characters no font has (emoji, Chinese): every letter
   either prints as itself or as ?, never as a different letter; ৳ prints as ৳.
3. Invoice numbers across a year boundary and under concurrent sending: the year is the invoice
   date's, the count never repeats and never restarts.
4. The production container: no secret in the image or its layers; the database and the app are
   reachable only from inside the Compose network; a missing setting stops the app with a clear
   message.
5. A backup restores to a working CRM (people, data and files), and the daily job still runs
   once when the server was off at 08:00.

---

### Task 1: Correcting a won lead's client, with a client search box

**Files:**
- Create: `src/components/ui/client-picker.tsx`, `tests/leads/change-client.test.ts`
- Modify: `src/server/leads/service.ts`, `src/server/leads/actions.ts`,
  `src/app/(app)/leads/win-dialog.tsx`, `src/app/(app)/leads/lead-detail.tsx`,
  `src/db/schema/work.ts` (+ generated migration), `src/lib/activity-text.ts`,
  `e2e/leads.spec.ts`

**Interfaces:**
- Produces: `changeLeadClient(viewer: Viewer, id: string, choice: WinChoice): Promise<{ clientId: string }>`
  and `changeLeadClientAction(id: string, form: FormData)` (same result shape as `winLeadAction`).
- Produces: `ClientPicker({ label, name, clients: Choice[], error? })`: a combobox (type to
  filter, arrow keys, Enter, Escape) whose chosen id is posted under `name`.
- Produces: activity kind `lead_client_changed`, detail `{ from, to }` (client names then).

Rules: only a Won lead that has a client; anyone signed in (as for winning); a new client is made
as when winning; an existing one must be active; choosing the lead's own client changes nothing
and writes no line; the lead's lines that carry the old client move to the new one; one
`lead_client_changed` line, on the lead and the new client; "add as contact" as when winning.
The old client stays (an admin may delete it).

- [ ] **Step 1:** failing tests in `tests/leads/change-client.test.ts`: "moves a won lead to an
  existing client, with its lines", "makes a new client for a won lead", "adds the lead's person
  as a contact when asked", "refuses a lead that is not won", "refuses an inactive client",
  "choosing the same client changes nothing", "a member may change it", "an inactive person is
  refused".
- [ ] **Step 2:** run them: FAIL (`changeLeadClient` is not exported).
- [ ] **Step 3:** implement the service, the action, the enum value and its migration, the
  timeline text ("changed the client of {lead} from {from} to {to}").
- [ ] **Step 4:** run them: PASS; run `tests/leads` and `tests/activity`: PASS.
- [ ] **Step 5:** `ClientPicker`, used by the win dialog's "An existing client" and by a new
  "Change client" dialog on a won lead (same form, title "Change the client").
- [ ] **Step 6:** browser tests: the win test picks "Acme Trading" by typing "acm" and choosing
  the option; a new test changes a won lead's client and sees the lead's line on the new
  client's timeline. Run `e2e/leads.spec.ts`: PASS.
- [ ] **Step 7:** commit.

### Task 2: Bengali and ৳ in invoice PDFs

**Files:**
- Create (downloaded): `src/server/invoices/fonts/HindSiliguri-Regular.ttf`,
  `src/server/invoices/fonts/HindSiliguri-Bold.ttf`, `src/server/invoices/fonts/OFL.txt`
- Create: `src/server/invoices/font-coverage.ts`, `tests/invoices/font-coverage.test.ts`
- Modify: `src/server/invoices/pdf-model.ts`, `src/server/invoices/pdf.tsx`,
  `tests/invoices/pdf-model.test.ts`, `tests/invoices/pdf.test.ts`

**Interfaces:**
- Produces: `codePointsIn(fontBytes: Uint8Array): ReadonlySet<number>` (the font's cmap, formats
  4 and 12) and `bengaliFontFile(weight: 'regular' | 'bold'): string`.

The PDF keeps Helvetica for what Helvetica prints and falls back to Hind Siliguri for the rest
(react-pdf font stacks: `['Helvetica', 'HindSiliguri']`, bold `['Helvetica-Bold',
'HindSiliguri']` at weight 700). A letter is printable when Helvetica's encoding or Hind
Siliguri's cmap has it; anything else is ?.

- [ ] **Step 1:** failing tests: the coverage has U+0995 (ক), U+09F3 (৳), U+09E6 (০), U+0041 and
  not U+1F600; the model keeps "রহিম ট্রেডার্স" and shows ৳ as the symbol; "😀" and "漢" become ?;
  a PDF with Bengali embeds HindSiliguri, one without does not.
- [ ] **Step 2:** run: FAIL.
- [ ] **Step 3:** download the three files (approved), implement, register the fonts.
- [ ] **Step 4:** run `tests/invoices`: PASS.
- [ ] **Step 5:** look at a rendered PDF with Bengali names: letters joined and placed correctly.
- [ ] **Step 6:** commit.

### Task 3: Invoice numbers with the year in front

**Files:**
- Modify: `src/server/invoices/service.ts`, `src/db/schema/settings.ts` (+ migration),
  `src/app/(app)/settings/settings-form.tsx`, `scripts/demo-seed.ts`, the tests and browser tests
  that name invoice numbers.

Number: `{prefix}{year of the issue date}-{count, at least 4 digits}`; the count is Settings'
"next invoice number" and keeps counting across years. New installs start with no prefix. The
production database gets "next invoice number" 1363 at go-live (Task 7).

- [ ] **Step 1:** failing tests in `tests/invoices/sending.test.ts`: "the number is the issue
  date's year and the next count", "the count runs on into the next year", "a prefix goes in
  front".
- [ ] **Step 2:** run: FAIL. **Step 3:** implement; settings page shows "Next number: 2026-1363"
  as a preview. **Step 4:** run `tests/invoices` and `tests/settings`: PASS; update the browser
  tests' expected numbers; run `e2e/invoices.spec.ts`: PASS. **Step 5:** commit.

### Task 4: The production container

**Files:**
- Create: `Dockerfile`, `.dockerignore`, `deploy/compose.yaml`, `deploy/Caddyfile`,
  `deploy/env.example`

The image: `node:22-bookworm-slim`, pnpm via corepack, `pnpm install --frozen-lockfile`,
`next build` with placeholder build-time settings (never real secrets), run as user `node`, CMD
`next start -H 0.0.0.0 -p 3000`. Compose: `db` (postgres:17, no published port), `app` (env from
the server's `/srv/rapid-tech-crm/.env`, files in a volume, `stop_grace_period: 30s`), `caddy`
(ports 80 and 443, `reverse_proxy app:3000`, HSTS). One-off commands use the app image:
`docker compose run --rm app pnpm exec tsx scripts/migrate.ts` (likewise create-admin, daily).

- [ ] **Step 1:** build the image on this PC; Expected: success, `docker history` shows no
  secret.
- [ ] **Step 2:** start the stack locally (Caddy on https://localhost with its own local
  certificate), migrate, create an admin from piped input, sign in, add a client, attach a file,
  download it, open an invoice PDF, run the daily job, restart the stack: data and file remain.
- [ ] **Step 3:** commit.

### Task 5: Server setup, deploys, the daily job and backups

**Files:**
- Create: `deploy/setup-server.sh`, `deploy/deploy.sh`, `deploy/backup.sh`, `deploy/restore.sh`,
  `deploy/systemd/` (daily and backup services and timers), `scripts/deploy.ps1`,
  `scripts/backup-pull.ps1`

- setup-server.sh (once, as root, idempotent): Docker and Compose from Ubuntu's packages,
  timezone Asia/Dhaka, ports 80 and 443 opened in Oracle's iptables rules, automatic security
  updates, the bare repository `/srv/rapid-tech-crm/repo.git`, a `.env` with secrets generated on
  the server (never printed), the timers.
- deploy.sh: check out the pushed commit, build, migrate, `up -d`, then check that the site
  answers.
- Timers: daily job `08:00 Asia/Dhaka`, backup `02:30 Asia/Dhaka`, both `Persistent=true`.
- backup.sh: `pg_dump -Fc` and a tar of the files, 14 days kept. restore.sh: the reverse, into
  a stopped app.
- On the PC: `scripts/deploy.ps1` (push, then run deploy.sh), `scripts/backup-pull.ps1` (copy the
  newest backup to `storage/backups`).

- [ ] **Step 1:** shellcheck-style review by reading; run backup.sh and restore.sh against the
  local stack from Task 4: restore into a fresh database and sign in. **Step 2:** commit.

### Task 6: The owner's how-to

- Create `docs/owner-guide.md`: the address, signing in, first steps in Settings, adding the
  team, everyday use, morning reminders, backups and getting a copy, putting an update online,
  what the free tier means (Pay As You Go, idle servers), what to do if the site is down.
- README: a "Going online" section pointing at `deploy/` and the guide. Commit.

### Task 7: Go live (needs the owner)

Owner: Oracle account (Mumbai), the server (VM.Standard.A1.Flex, Ubuntu 24.04, this PC's
public key), ports 80 and 443 in the subnet's security list, DuckDNS name pointing at the server.
Then: setup-server.sh, first deploy, Settings: no prefix and next number 1363, the owner types
their own admin account into create-admin, a check of the site from outside, an Oracle backup
policy for the boot volume, and the owner registers the PC's backup copy in Task Scheduler.

Checks at go-live, added by the final review (the server scripts' first real run is here):

- Server size: 2 OCPUs and 12 GB of memory, the whole free allowance since Oracle halved it in
  2026 (1,500 OCPU hours and 9,000 GB hours a month); a larger one is charged for or switched off.
  It is created in the account's home region, whichever that is: free servers live only there.
- Boot volume: 100 GB or more (the free allowance is 200 GB); 14 nights of files are kept on it.
  Oracle's backup policy for it keeps at most four copies: five volume backups are free.
- The deploy's last line is `Live: https://…`, and `docker compose ps` shows db, app and caddy.
- Start both services once by hand (`systemctl start rapid-tech-crm-backup.service`, then
  `…-daily.service`) and read `systemctl status`; `systemctl list-timers` shows both timers.
- Restart the server once: the site comes back by itself, and `iptables -S INPUT` still has
  ports 80 and 443 above REJECT.
- Visitors' real addresses must reach the app: two wrong sign-ins from two networks (office and
  mobile data) are counted apart, and Caddy's log shows each one's own address. If every visitor
  looked like one address, 20 wrong tries from anyone would pause sign-in for everyone.
- The limiter's numbers are now 5 for an email at an address, 20 for an email from all
  addresses, 20 for an address (see the decisions document); Task 8 below gives the first ones.

How it went, 22 December 2026 (the decisions document has the reasons):

- Online at `https://rapidtechcrm.duckdns.org`, on a temporary server: Oracle had no free server
  of either kind in Mumbai, so it is a VM.Standard.E5.Flex (1 OCPU, 8 GB, 100 GB disk) on the
  trial credit, which Oracle takes back when the trial ends on 19 January 2027. This PC asks
  Oracle for the permanent free server every 5 minutes (`scripts/free-server-retry.ps1`).
- Checked: the deploy ended with `Live:`; db, app and caddy run; both services ran by hand and
  both timers are listed; after a restart the site came back in half a minute with ports 80 and
  443 above REJECT; a visit from the PC and one from the server reached the app as two addresses;
  the first backup was made on the server and copied to the PC.
- Still to do: the owner creates their admin account and fills Settings (next number 1363);
  the PC's daily backup copy in Task Scheduler; the owner's two-network sign-in try; the move to
  the permanent server, with Oracle's backup policy for its disk.

### Task 8: Closing the doors before going online (added while building; done before Task 4's check)

The README's "Before it goes online" list names three things no task above does. The app must
not face the internet without them.

**Files:**
- Create: `src/server/auth/throttle.ts`, `tests/auth/throttle.test.ts`
- Modify: `src/server/auth/actions.ts`, `src/proxy.ts`, `src/env.ts`, `tests/env.test.ts`,
  `tests/auth/api.test.ts` (its comment), `e2e/auth.spec.ts`
- Delete: `src/app/api/auth/[...all]/route.ts`

- Sign-in attempts are limited: after 5 failed sign-ins for one email, or 20 from one address
  (the last entry of X-Forwarded-For, which Caddy sets), within 15 minutes, the next try is
  refused without checking the password: "Too many attempts. Try again in N minutes." A
  successful sign-in clears the email's count. Kept in memory (one server; a restart clears it).
- The sign-in library's own web address, `/api/auth/*`, is gone: the app signs in through
  server actions. A signed-out request there is sent to sign-in like any other address.
- The app refuses to start with the example secret from `.env.example`. (Not the image's build
  placeholder: `next build` itself runs with it, and it is never set when the app runs.)
- Cookies are Secure when the address is https (the library's own rule): checked on the local
  https stack in Task 4.

- [ ] **Step 1:** failing tests: `tests/auth/throttle.test.ts` ("five wrong passwords for one
  email, then a wait", "a right password clears the count", "twenty failures from one address
  stop it for every email", "after 15 minutes it may try again"); `tests/env.test.ts` ("the
  example secret is refused"); `e2e/auth.spec.ts` ("the sign-in library has no web address",
  "the sixth wrong password in a row is refused without being checked").
- [ ] **Step 2:** run: FAIL. **Step 3:** implement. **Step 4:** run `tests/auth`, `tests/env`
  and `e2e/auth.spec.ts`: PASS. **Step 5:** commit.
