# Rapid Tech CRM — Phase 1 (Foundation) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A running web app with the reference look where an admin signs in, manages team accounts with two roles, and the team keeps clients and their contacts.

**Architecture:** One Next.js App Router app. Pages are server components that call a service layer (`src/server/**`), which owns every rule and permission check and takes the signed-in person (`Viewer`) as its first argument. Server actions are thin wrappers around services. PostgreSQL through Drizzle; sign-in through Better Auth with sessions in the database.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, Radix UI (`radix-ui`), `lucide-react`, PostgreSQL 17 in Docker, Drizzle ORM 0.45 with drizzle-kit 0.31, node-postgres (`pg`), Better Auth 1.7 with `@better-auth/drizzle-adapter`, Zod 4, Vitest 5, Playwright 1.66, pnpm, Node 22.

**Spec:** `docs/superpowers/specs/2026-12-20-rapid-tech-crm-design.md`. This plan implements build-order phase 1 (section 12): sections 6, 7.1, 7.2, 7.6, the Team and Profile parts of 7.15, and the rules in sections 5 and 8 that apply to them.

**Scope:** Phase 1 of 6. Phases 2 to 6 each get their own plan when they start. Out of this phase: projects, tasks, leads, invoices, comments, files, activity, search, reminders, Settings, deployment.

## Global Constraints

- Node 22 and pnpm only. No npm or yarn lockfiles.
- Install the current release of each library in the Tech Stack line and follow its current documentation. Where this plan spells a library call, the installed version's documentation wins over the plan's spelling; the tests in each task are what must hold.
- TypeScript: the version `create-next-app` installs, strict mode on.
- PostgreSQL only, reached only through `DATABASE_URL`. The local database runs in Docker on host port **5433** (5432 belongs to the PostgreSQL already installed on this PC).
- Hosting-neutral: no API that exists on only one host, no edge runtime.
- Secrets and host-specific values come from environment variables. `.env` is never committed.
- The app is named "Rapid Tech CRM" in the UI. No Microsoft or "Dynamics" naming anywhere.
- English only. Light theme only. Typeface: Outfit.
- Every page and every server action requires a signed-in, active person, checked on the server.
- No public sign-up. Accounts are never deleted, only deactivated. The last active admin cannot be demoted or deactivated.
- Roles are exactly `admin` and `member`, shown as "Admin" and "Member".
- Passwords are 8 to 128 characters.
- Only admins delete clients.
- Money is admin-only everywhere (spec section 5). Phase 1 has no money fields, but it ships the helpers later phases use. No data type that reaches a member's browser may carry a money field.
- Below 768 px wide the three panels stack (spec 7.1, "Phone").
- `docs/reference/ui-reference.png` is someone else's artwork: it stays out of git and out of the app.
- Files named `service.ts`, `accounts.ts`, `permissions.ts`, `result.ts` and `schema.ts` under `src/server/` never import from `next/*`, so Vitest can run them. Only `actions.ts` and `viewer.ts` do.
- Each task ends with `pnpm lint`, `pnpm typecheck` and `pnpm test` passing before its commit.

## Review Focus

Inputs the spec implies but does not spell out. Each has a test in the task that owns the code.

1. An email typed with capitals or stray spaces, at sign-in or when adding a person, is the same account as its lower-case form; no duplicate is created (Tasks 3 and 5).
2. A person who is deactivated while signed in is refused on their very next page load or action, not only at their next sign-in (Task 5).
3. Two admins demoting or deactivating each other at the same moment never leaves zero active admins (Task 5).
4. A record address with a malformed or unknown id (`/clients/not-a-uuid`) shows the not-found page inside the shell, never a crash page (Tasks 6 and 7).
5. Names in non-Latin scripts or starting with an emoji produce whole-character avatar initials, never half a character (Task 2).

## File Map

```
docker-compose.yml, docker/init/01-databases.sql   local PostgreSQL with crm_dev, crm_test, crm_e2e
.env.example, .env.test, .env.e2e                  configuration (.env itself is git-ignored)
drizzle.config.ts, drizzle/                        migration generator config and generated migrations
vitest.config.ts, playwright.config.ts
scripts/migrate.ts, scripts/create-admin.ts
src/env.ts                                         reads and validates environment variables
src/db/index.ts, src/db/migrate.ts                 connection pool, Drizzle instance, migration runner
src/db/schema/{index,auth,clients}.ts              tables
src/lib/avatar.ts                                  initials and avatar colour
src/components/ui/*                                shared look: Panel, Card, PillButton, ...
src/components/shell/*                             AppShell, TopBar, SideMenu, ListDetail, menu.ts
src/server/result.ts                               ActionResult, error classes, runAction
src/server/auth/{auth,viewer,permissions,actions}.ts
src/server/people/{accounts,service,schema,actions}.ts
src/server/clients/{service,schema,actions}.ts
src/app/layout.tsx, globals.css, page.tsx
src/app/(auth)/{sign-in,change-password}/          signed-out screens
src/app/(app)/layout.tsx, not-found.tsx            the shell
src/app/(app)/{home,profile,team}/page.tsx
src/app/(app)/clients/{page,new/page,[id]/page}.tsx
src/app/api/auth/[...all]/route.ts
src/app/ui-kit/page.tsx                            development-only showcase of the shared components
tests/**                                           Vitest, against the real crm_test database
e2e/**                                             Playwright, against crm_e2e on port 3100
```

---

### Task 1: Project scaffold, database and test harness

**Files:**
- Create: everything `create-next-app` generates, plus `docker-compose.yml`, `docker/init/01-databases.sql`, `.env.example`, `.env.test`, `.env.e2e`, `.gitattributes`, `drizzle.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `src/env.ts`, `src/db/index.ts`, `src/db/schema/index.ts`, `tests/helpers/db.ts`, `e2e/smoke.spec.ts`
- Modify: `.gitignore`, `package.json`, `next.config.ts`, `src/app/page.tsx`
- Test: `tests/env.test.ts`, `tests/db.test.ts`

**Interfaces:**
- Produces:
  - `src/env.ts`: `type Env = { DATABASE_URL: string; BETTER_AUTH_SECRET: string; BETTER_AUTH_URL: string }`, `parseEnv(source: Record<string, string | undefined>): Env`, `env: Env`
  - `src/db/index.ts`: `pool: Pool` (from `pg`), `db` (Drizzle over `pool`, `casing: 'snake_case'`, all tables from `src/db/schema/index.ts`). Both cached on `globalThis` so dev hot-reload does not open a new pool each time.
  - `tests/helpers/db.ts`: `assertTestDatabase(name: string): void`, `resetDb(): Promise<void>`
  - package scripts: `dev`, `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `e2e` (`playwright test`), `db:up` (`docker compose up -d --wait`), `db:generate` (`drizzle-kit generate`)

- [ ] **Step 1: Scaffold.** The folder name "Rapid Tech CRM" is not a valid package name, so `create-next-app` cannot run in place. Run it in a scratch folder and copy the result in:

```bash
pnpm create next-app@latest rapid-tech-crm --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-pnpm --disable-git --yes
```

Copy everything except `node_modules` into the repository root, set `"name": "rapid-tech-crm"`, run `pnpm install`. Then `pnpm add pg drizzle-orm zod` and `pnpm add -D drizzle-kit @types/pg vitest @playwright/test tsx`, and `pnpm exec playwright install chromium`.

- [ ] **Step 2: Repository hygiene.** `.gitattributes`: `* text=auto eol=lf`. Add to `.gitignore`: `.env`, `.env.local`, `docs/reference/`, `.next-e2e/`, `test-results/`, `playwright-report/`, `storage/`. In `next.config.ts` set `distDir: process.env.NEXT_DIST_DIR ?? '.next'` so the e2e server and the owner's dev server can run at the same time.

- [ ] **Step 3: Local database.** `docker-compose.yml`: one service `db`, image `postgres:17`, ports `5433:5432`, `POSTGRES_USER=crm`, `POSTGRES_PASSWORD=crm`, `POSTGRES_DB=crm_dev`, named volume `crm_pgdata`, `./docker/init` mounted read-only at `/docker-entrypoint-initdb.d`, healthcheck `pg_isready -U crm -d crm_dev`. `docker/init/01-databases.sql` creates databases `crm_test` and `crm_e2e`.

Run: `pnpm db:up`
Expected: exits 0 with the `db` container healthy. If Docker Desktop is not running, start it first; if it cannot be started, stop and ask the owner to open it.

- [ ] **Step 4: Environment files.**

| File | DATABASE_URL | BETTER_AUTH_URL | Committed |
|---|---|---|---|
| `.env.example` | `postgres://crm:crm@localhost:5433/crm_dev` | `http://localhost:3000` | yes |
| `.env` | same as example | same as example | no |
| `.env.test` | `postgres://crm:crm@localhost:5433/crm_test` | `http://localhost:3000` | yes |
| `.env.e2e` | `postgres://crm:crm@localhost:5433/crm_e2e` | `http://localhost:3100` | yes |

`BETTER_AUTH_SECRET`: a placeholder in `.env.example`; a freshly generated 32-byte random value in `.env`; fixed throwaway values in `.env.test` and `.env.e2e`, each containing the words `not-for-production`.

- [ ] **Step 5: Write the failing tests**

```ts
// tests/env.test.ts
it('names the missing variable', () => {
  expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
});
it('accepts a complete environment', () => {
  const full = { DATABASE_URL: 'postgres://u:p@h:1/d', BETTER_AUTH_SECRET: 'x'.repeat(32), BETTER_AUTH_URL: 'http://localhost:3000' };
  expect(parseEnv(full)).toEqual(full);
});

// tests/db.test.ts
it('talks to the test database', async () => {
  const { rows } = await pool.query('select current_database() as name');
  expect(rows[0].name).toBe('crm_test');
});
it('refuses to wipe anything that is not a test database', () => {
  expect(() => assertTestDatabase('crm_dev')).toThrow('not a test database');
  expect(() => assertTestDatabase('crm_test')).not.toThrow();
  expect(() => assertTestDatabase('crm_e2e')).not.toThrow();
});
```

- [ ] **Step 6: Run them.** Run: `pnpm test`. Expected: FAIL, `parseEnv` and `assertTestDatabase` not found.

- [ ] **Step 7: Implement.**
  - `vitest.config.ts`: node environment, `fileParallelism: false` (the test files share one database), alias `@` to `src`, and `process.loadEnvFile('.env.test')` at the top of the config.
  - `src/env.ts` and `src/db/index.ts` as in Interfaces. `parseEnv` requires `BETTER_AUTH_SECRET` to be at least 32 characters.
  - `assertTestDatabase` throws `Error('resetDb refused: "<name>" is not a test database')` unless the name ends in `_test` or `_e2e`. `resetDb` reads `current_database()`, calls `assertTestDatabase`, then truncates every table in schema `public` with `RESTART IDENTITY CASCADE` (a no-op while there are no tables).
  - `drizzle.config.ts`: dialect `postgresql`, schema `./src/db/schema/index.ts`, out `./drizzle`, `casing: 'snake_case'`.

- [ ] **Step 8: Run them.** Run: `pnpm test`. Expected: PASS, 4 tests.

- [ ] **Step 9: Browser test harness.** `playwright.config.ts`: `testDir: 'e2e'`, `workers: 1`, `process.loadEnvFile('.env.e2e')` at the top, `use.baseURL: 'http://localhost:3100'`, two projects named `desktop` (Chromium, 1440x900) and `phone` (Chromium with the Pixel 7 device), and `webServer: { command: 'pnpm exec next dev -p 3100', url: 'http://localhost:3100', env: { ...process.env, NEXT_DIST_DIR: '.next-e2e' } }`. Replace `src/app/page.tsx` with a page whose only content is the heading "Rapid Tech CRM".

```ts
// e2e/smoke.spec.ts
test('the app answers', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Rapid Tech CRM' })).toBeVisible();
});
```

Run: `pnpm e2e`. Expected: PASS, 2 tests (one per project).

- [ ] **Step 10: Commit.** Run `pnpm lint && pnpm typecheck`, then:

```bash
git add -A
git commit -m "chore: scaffold app, local database and test harness"
```

Before committing, confirm `git status` lists neither `.env` nor `docs/reference/`.

---

### Task 2: The look — tokens and shared components

**Files:**
- Create: `src/lib/avatar.ts`, `src/components/ui/{panel,card,pill-button,icon-button,avatar,badge,tabs,list-card,fields,menu,dialog,confirm-dialog,empty-state}.tsx`, `src/app/ui-kit/page.tsx`, `e2e/ui-kit.spec.ts`
- Modify: `src/app/globals.css`, `src/app/layout.tsx`
- Test: `tests/lib/avatar.test.ts`

**Interfaces:**
- Produces (every component also accepts `className`):
  - `initials(name: string): string`, `avatarColor(name: string): string`, `AVATAR_COLORS: readonly string[]`
  - `Panel({ tone?: 'plain' | 'wash', children })`
  - `Card({ tone?: 'white' | 'glass' | 'lime', title?: string, actions?: ReactNode, children })`
  - `PillButton({ variant?: 'primary' | 'outline' | 'lime' | 'danger', icon?: LucideIcon, type?, form?, disabled?, onClick?, children })` and `PillLink({ href, variant?, icon?, children })`
  - `IconButton({ icon: LucideIcon, label: string, variant?: 'outline' | 'solid', onClick?, disabled? })`; `label` becomes the accessible name
  - `Avatar({ name: string, size?: 'sm' | 'md' | 'lg' })`
  - `Badge({ tone?: 'neutral' | 'lime' | 'teal' | 'danger', children })`
  - `Tabs({ tabs: { id: string; label: string; href: string }[], activeId: string })`; link-based, the active tab is a near-black pill
  - `ListCard({ href: string, selected: boolean, title: string, subtitle?: string, avatarName?: string, meta?: ReactNode, badge?: ReactNode })`
  - `TextField`, `TextAreaField`, `SelectField`: `({ label: string, name: string, defaultValue?: string, error?: string, required?: boolean, ... })`; small label above, value on an underline, as in the reference's Contact card
  - `Menu({ trigger: ReactNode, items: { label: string; href?: string; onSelect?: () => void; tone?: 'danger' }[] })`; built on Radix's dropdown menu, so each item has the role `menuitem`
  - `Dialog({ trigger: ReactNode, title: string, children })`, `ConfirmDialog({ trigger: ReactNode, title: string, description: string, confirmLabel: string, tone?: 'primary' | 'danger', onConfirm: () => void | Promise<void> })`; both built on Radix
  - `EmptyState({ icon: LucideIcon, title: string, hint?: string, action?: ReactNode })`

- [ ] **Step 1: Add libraries.** `pnpm add radix-ui lucide-react`.

- [ ] **Step 2: Write the failing test**

```ts
// tests/lib/avatar.test.ts
it('takes the first letters of the first and last words', () => {
  expect(initials('Gabriela Christiansen')).toBe('GC');
  expect(initials('  Josiah   van der Love ')).toBe('JL');
  expect(initials('madonna')).toBe('M');
});
it('keeps whole characters in any script', () => {
  expect(initials('আব্দুল করিম')).toBe('আক');
  expect(initials('😀 Smile')).toBe('😀S');
});
it('never returns nothing', () => {
  expect(initials('')).toBe('?');
  expect(initials('   ')).toBe('?');
});
it('gives a person the same colour every time', () => {
  expect(avatarColor('Halle Griffiths')).toBe(avatarColor('Halle Griffiths'));
  expect(AVATAR_COLORS).toContain(avatarColor('anyone at all'));
});
```

- [ ] **Step 3: Run it.** Run: `pnpm test tests/lib/avatar.test.ts`. Expected: FAIL, `initials` not found.

- [ ] **Step 4: Implement `src/lib/avatar.ts`.** Split words on whitespace; take the first grapheme of the first and of the last word with `Intl.Segmenter` (granularity `grapheme`), upper-cased. `avatarColor` hashes the name into `AVATAR_COLORS`, six soft pastels.

- [ ] **Step 5: Run it.** Expected: PASS.

- [ ] **Step 6: Tokens.** In `src/app/globals.css`, define these in Tailwind's `@theme`. The values are starting points, to be adjusted by eye against `docs/reference/ui-reference.png`:

| Token | Start value | Used for |
|---|---|---|
| `--color-page` | `#E3E3E5` | page background |
| `--color-panel` | `#F1F1F2` | menu and list panels |
| `--color-card` | `#FFFFFF` | cards, list cards |
| `--color-ink` | `#141414` | text, primary pills, active tab |
| `--color-ink-soft` | `#6F6F76` | labels, secondary text |
| `--color-line` | `#D9D9DD` | outlines, underlines |
| `--color-lime` | `#E6F86C` | selected menu item, selected list card, highlight cards |
| `--color-teal` | `#2E9E8F` | current stage (used from phase 2), success |
| `--color-danger` | `#D14B4B` | destructive actions |
| `--color-wash-lime` / `-cream` / `-pink` | `#EEF9A6` / `#FBF6E6` / `#FADADB` | the detail panel's diagonal wash |
| `--radius-panel` / `--radius-card` | `28px` / `20px` | panels / cards |

Load Outfit through `next/font/google` in `src/app/layout.tsx` and make it the default sans font. Set the document title to "Rapid Tech CRM".

- [ ] **Step 7: Build the components** listed in Interfaces, and `src/app/ui-kit/page.tsx`, which calls `notFound()` when `NODE_ENV` is `production` and otherwise shows every component under an `<h2>` bearing its name, arranged as a mock of the reference: a `Panel tone="wash"` holding a header with an `Avatar`, a row of `PillButton`s, `Tabs`, and three `Card`s containing fields.

- [ ] **Step 8: Browser check**

```ts
// e2e/ui-kit.spec.ts
test('the showcase renders every shared component', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/ui-kit');
  for (const name of ['Panel', 'Card', 'PillButton', 'IconButton', 'Avatar', 'Badge', 'Tabs', 'ListCard', 'Fields', 'Menu', 'Dialog', 'ConfirmDialog', 'EmptyState']) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  }
  await page.screenshot({ path: `test-results/ui-kit-${testInfo.project.name}.png`, fullPage: true });
  expect(errors).toEqual([]);
});
```

Run: `pnpm e2e e2e/ui-kit.spec.ts`. Expected: PASS on both projects.

- [ ] **Step 9: Compare by eye.** Open `test-results/ui-kit-desktop.png` beside `docs/reference/ui-reference.png`. Adjust tokens and component styles until rounded panels, the lime accent, near-black pills, outlined toolbar pills, underlined fields and the diagonal wash read as the same family as the reference. Re-run Step 8.

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "feat: design tokens and shared components"
```

---

### Task 3: Sign-in, sessions and permission helpers

**Files:**
- Create: `src/db/schema/auth.ts`, `src/db/migrate.ts`, `scripts/migrate.ts`, `scripts/create-admin.ts`, `src/server/result.ts`, `src/server/auth/{auth,viewer,permissions,actions}.ts`, `src/server/people/accounts.ts`, `src/app/api/auth/[...all]/route.ts`, `src/app/(auth)/layout.tsx`, `src/app/(auth)/sign-in/{page,sign-in-form}.tsx`, `src/app/(auth)/change-password/{page,change-password-form}.tsx`, `src/app/(app)/layout.tsx`, `src/app/(app)/home/page.tsx`, `tests/global-setup.ts`, `e2e/{global-setup,fixtures,helpers}.ts`, `e2e/auth.spec.ts`
- Modify: `src/db/schema/index.ts`, `src/app/page.tsx`, `vitest.config.ts`, `playwright.config.ts`, `package.json`
- Delete: `e2e/smoke.spec.ts`
- Test: `tests/server/result.test.ts`, `tests/auth/permissions.test.ts`, `tests/auth/accounts.test.ts`

**Interfaces:**
- Consumes: `db`, `pool`, `env`, `resetDb`, and the UI components from Task 2.
- Produces:
  - `src/server/result.ts`: `type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string> }`; classes `ForbiddenError`, `NotFoundError`, `RuleError` (each extends `Error`); `runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>>`
  - `src/server/auth/auth.ts`: `auth` (the Better Auth instance)
  - `src/server/auth/viewer.ts`: `type Role = 'admin' | 'member'`; `type Viewer = { id: string; name: string; email: string; role: Role; mustChangePassword: boolean }`; `getViewer(): Promise<Viewer | null>`; `requireViewer(): Promise<Viewer>`; `requirePendingViewer(): Promise<Viewer>`; `requireAdmin(): Promise<Viewer>`
  - `src/server/auth/permissions.ts`: `isAdmin(v: Viewer): boolean`; `assertAdmin(v: Viewer): void`; `canSeeMoney(v: Viewer): boolean`; `withoutMoney<T extends object, K extends keyof T>(v: Viewer, record: T, moneyKeys: readonly K[]): T | Omit<T, K>`
  - `src/server/people/accounts.ts`: `createAccount(input: { name: string; email: string; role: Role; password: string; mustChangePassword: boolean }): Promise<{ id: string }>`; `setPassword(userId: string, password: string, opts: { mustChangePassword: boolean }): Promise<void>`; `setMustChangePassword(userId: string, value: boolean): Promise<void>`; `endSessions(userId: string): Promise<void>`. These check no permissions. Only `scripts/`, tests, `src/server/auth/actions.ts` and `src/server/people/service.ts` may call them.
  - `src/server/auth/actions.ts`: `signInAction(prev: { error?: string }, form: FormData): Promise<{ error?: string }>`; `signOutAction(): Promise<void>`; `changeOwnPasswordAction(prev: ActionResult, form: FormData): Promise<ActionResult>`
  - `src/db/migrate.ts`: `runMigrations(): Promise<void>` (applies `./drizzle` to the database in `DATABASE_URL`)
  - `e2e/fixtures.ts`: `PEOPLE = { admin, member, newcomer }`, each `{ name, email, password }` with emails `admin@rapidtech.test`, `member@rapidtech.test`, `new@rapidtech.test`; `e2e/helpers.ts`: `reseed(): Promise<void>`, `signIn(page: Page, who: keyof typeof PEOPLE): Promise<void>`
  - package scripts: `db:migrate` (`tsx --env-file=.env scripts/migrate.ts`), `setup:admin` (`tsx --env-file=.env scripts/create-admin.ts`)

**Decisions:**
- Better Auth configuration: Drizzle adapter with provider `pg`; `emailAndPassword` enabled with public sign-up disabled and a minimum password length of 8; `nextCookies()` as the last plugin; session cookie cache left off, so every request reads the session from the database.
- Three extra `user` fields, none settable from the browser (`input: false`): `role` (string, default `member`), `active` (boolean, default `true`), `mustChangePassword` (boolean, default `true`).
- Better Auth's admin plugin is **not** used. It only accepts the role names `admin` and `user`, and it would add account endpoints that bypass the last-admin rule. Accounts are created and changed only through `accounts.ts`, written with Better Auth's server context (`await auth.$context`): its password hasher and its internal adapter for creating the user, linking the `credential` account, updating the password and deleting sessions. Never write a password hash produced any other way.
- A person whose `active` is false is refused a session, by a Better Auth database hook that runs before a session is created, with the message "This account has been deactivated. Ask an admin to reactivate it."
- Generate `src/db/schema/auth.ts` with Better Auth's CLI (`pnpm dlx auth@latest generate`), then `pnpm db:generate`. If the CLI cannot load the config, write the `user`, `session`, `account` and `verification` tables by hand from Better Auth's core-schema documentation plus the three extra columns.
- Database column names are snake_case (`user_id`, `must_change_password`); the tests' SQL relies on it. If the generator emits other column names, rename the columns in the schema file and keep the property names.
- If `nextCookies()` makes `auth.api` calls fail under Vitest, export a factory from `auth.ts` and build the test instance without that plugin.
- If `signInEmail`'s returned `user` lacks the three extra fields in the installed version, the tests read them from the `user` row instead; the values asserted stay the same.
- `getViewer` wraps `auth.api.getSession({ headers: await headers() })` in React's `cache`, returns `null` for a missing session or an inactive person, and maps any role other than `admin` to `member`.
- `requireViewer` redirects to `/sign-in` when there is no viewer and to `/change-password` when `mustChangePassword` is true. `requirePendingViewer` skips the second redirect. `requireAdmin` is `requireViewer` plus `notFound()` for a member.
- `runAction` returns: for a `ZodError`, `fieldErrors` keyed by field with error "Please check the highlighted fields."; for a `RuleError`, its own message; for a `ForbiddenError`, "You don't have permission to do that."; for a `NotFoundError`, "This record no longer exists."; for anything else it logs the error and returns "Something went wrong. Please try again." Next's redirect and not-found signals are re-thrown untouched.
- `/` redirects to `/home` when signed in and to `/sign-in` otherwise. In this task `(app)/layout.tsx` only calls `requireViewer()` and renders its children, and `/home` shows "Signed in as {name}" with a "Sign out" button. Task 4 replaces both.
- `scripts/create-admin.ts` asks for name, email and password (typed without echo), creates an admin with `mustChangePassword: false`, and refuses with "An admin already exists. Run again with --force to add another." when one does.

- [ ] **Step 1: Add libraries.** `pnpm add better-auth @better-auth/drizzle-adapter`.

- [ ] **Step 2: Write the failing unit tests**

```ts
// tests/server/result.test.ts
it('turns a broken rule into its own message', async () => {
  expect(await runAction(async () => { throw new RuleError('There must be at least one active admin.'); }))
    .toEqual({ ok: false, error: 'There must be at least one active admin.' });
});
it('hides the details of unexpected errors', async () => {
  expect(await runAction(async () => { throw new Error('connect ECONNREFUSED 10.0.0.5'); }))
    .toEqual({ ok: false, error: 'Something went wrong. Please try again.' });
});
it('maps forbidden and not-found', async () => {
  expect((await runAction(async () => { throw new ForbiddenError(); }) as any).error).toBe("You don't have permission to do that.");
  expect((await runAction(async () => { throw new NotFoundError(); }) as any).error).toBe('This record no longer exists.');
});
it('returns field errors for invalid input', async () => {
  const r = await runAction(async () => z.object({ name: z.string().min(1) }).parse({ name: '' }));
  expect(r).toMatchObject({ ok: false, error: 'Please check the highlighted fields.', fieldErrors: { name: expect.any(String) } });
});
it('passes a result through', async () => {
  expect(await runAction(async () => 7)).toEqual({ ok: true, data: 7 });
});

// tests/auth/permissions.test.ts
const admin: Viewer = { id: 'a', name: 'A', email: 'a@x.test', role: 'admin', mustChangePassword: false };
const member: Viewer = { ...admin, id: 'm', role: 'member' };
it('only admins see money', () => {
  expect(canSeeMoney(admin)).toBe(true);
  expect(canSeeMoney(member)).toBe(false);
});
it('removes money fields for members and keeps them for admins', () => {
  const project = { name: 'Site', budget: 500000 };
  expect(withoutMoney(member, project, ['budget'])).toEqual({ name: 'Site' });
  expect(withoutMoney(admin, project, ['budget'])).toEqual(project);
});
it('assertAdmin refuses a member', () => {
  expect(() => assertAdmin(member)).toThrow(ForbiddenError);
  expect(() => assertAdmin(admin)).not.toThrow();
});
```

- [ ] **Step 3: Write the failing account tests**

```ts
// tests/auth/accounts.test.ts
const asha = { name: 'Asha Rahman', email: 'asha@example.test', role: 'member' as const, password: 'first-pass-123', mustChangePassword: true };
const signIn = (email: string, password: string) => auth.api.signInEmail({ body: { email, password } });
beforeEach(resetDb);

it('a created account can sign in and carries its flags', async () => {
  await createAccount(asha);
  const res = await signIn(asha.email, asha.password);
  expect(res.user).toMatchObject({ email: 'asha@example.test', role: 'member', active: true, mustChangePassword: true });
});
it('a wrong password is refused', async () => {
  await createAccount(asha);
  await expect(signIn(asha.email, 'wrong-pass-123')).rejects.toThrow();
});
it('trims and lower-cases the email, and sign-in ignores case', async () => {
  await createAccount({ ...asha, email: '  Asha@Example.TEST ' });
  expect((await signIn('ASHA@example.test', asha.password)).user.email).toBe('asha@example.test');
});
it('refuses a second account whose email differs only by case', async () => {
  await createAccount(asha);
  await expect(createAccount({ ...asha, email: 'ASHA@EXAMPLE.TEST' })).rejects.toThrow(RuleError);
  await expect(createAccount({ ...asha, email: 'ASHA@EXAMPLE.TEST' })).rejects.toThrow('Someone with this email already exists.');
});
it('public sign-up is off', async () => {
  await expect(auth.api.signUpEmail({ body: { name: 'X', email: 'x@example.test', password: 'whatever-123' } })).rejects.toThrow();
  expect((await pool.query('select count(*)::int as n from "user"')).rows[0].n).toBe(0);
});
it('an inactive person cannot sign in', async () => {
  const { id } = await createAccount(asha);
  await pool.query('update "user" set active = false where id = $1', [id]);
  await expect(signIn(asha.email, asha.password)).rejects.toThrow(/deactivated/);
});
it('setPassword replaces the password and sets the flag', async () => {
  const { id } = await createAccount({ ...asha, mustChangePassword: false });
  await setPassword(id, 'second-pass-456', { mustChangePassword: true });
  await expect(signIn(asha.email, asha.password)).rejects.toThrow();
  expect((await signIn(asha.email, 'second-pass-456')).user.mustChangePassword).toBe(true);
});
it('endSessions removes every session of that person only', async () => {
  const { id } = await createAccount(asha);
  await createAccount({ ...asha, email: 'other@example.test' });
  await signIn(asha.email, asha.password); await signIn(asha.email, asha.password);
  await signIn('other@example.test', asha.password);
  await endSessions(id);
  expect((await pool.query('select count(*)::int as n from session where user_id = $1', [id])).rows[0].n).toBe(0);
  expect((await pool.query('select count(*)::int as n from session')).rows[0].n).toBe(1);
});
```

- [ ] **Step 4: Run them.** Run: `pnpm test`. Expected: the three new files FAIL on missing modules.

- [ ] **Step 5: Implement** `result.ts`, `permissions.ts`, `auth.ts`, the schema and first migration, `migrate.ts`, `accounts.ts`, and `tests/global-setup.ts` (calls `runMigrations()`; register it as `globalSetup` in `vitest.config.ts`). Extend `resetDb` if needed so it leaves Drizzle's own migration bookkeeping alone.

- [ ] **Step 6: Run them.** Run: `pnpm test`. Expected: PASS.

- [ ] **Step 7: Screens and actions.** Build `viewer.ts`, `actions.ts`, the route handler, both `(auth)` screens (a centred `Card` on the wash, app name above), the temporary `(app)` layout and `/home`, the `/` redirect, and both scripts.
  - Sign-in failure message, the same for an unknown email and a wrong password: "Email or password is incorrect."
  - Change password asks for "Current password", "New password", "Confirm new password". Refusals: "The two new passwords do not match."; "Choose a password different from your current one."; "Use at least 8 characters."; a wrong current password gives "Your current password is incorrect.". The submit button is "Save password". On success: Better Auth's change-password with other sessions revoked, then `setMustChangePassword(id, false)`. If the person had `mustChangePassword` set, the action then redirects to `/home`; otherwise it returns `{ ok: true, data: undefined }` and the form shows "Password changed." (Task 4's Profile uses that second path.)
  - Submit buttons are disabled while their action is pending.

- [ ] **Step 8: Browser tests.** `e2e/global-setup.ts` runs `runMigrations()` then `reseed()`; register it in `playwright.config.ts`. `reseed()` calls `resetDb()` and creates the three `PEOPLE` with `createAccount`: `admin` (role admin) and `member` with `mustChangePassword: false`, `newcomer` (role member) with `true`. `signIn` fills the form and waits for the address to leave `/sign-in`.

```ts
// e2e/auth.spec.ts
test.beforeEach(reseed);
test('a signed-out visitor is sent to sign-in', async ({ page }) => {
  await page.goto('/home');
  await expect(page).toHaveURL(/\/sign-in$/);
});
test('a wrong password shows one neutral message', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(PEOPLE.admin.email);
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Email or password is incorrect.')).toBeVisible();
});
test('an admin signs in and out', async ({ page }) => {
  await signIn(page, 'admin');
  await expect(page).toHaveURL(/\/home$/);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
});
test('a newcomer must set a new password before anything else', async ({ page }) => {
  await signIn(page, 'newcomer');
  await expect(page).toHaveURL(/\/change-password$/);
  await page.goto('/home');
  await expect(page).toHaveURL(/\/change-password$/);
  await page.getByLabel('Current password').fill(PEOPLE.newcomer.password);
  await page.getByLabel('New password', { exact: true }).fill('brand-new-pass-789');
  await page.getByLabel('Confirm new password').fill('brand-new-pass-78');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByText('The two new passwords do not match.')).toBeVisible();
  await page.getByLabel('Confirm new password').fill('brand-new-pass-789');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page).toHaveURL(/\/home$/);
});
```

Run: `pnpm e2e`. Expected: PASS on both projects.

- [ ] **Step 9: First-admin script.** Run `pnpm db:migrate`, then `pnpm setup:admin` twice against `crm_dev`. Expected: the first run prints "Admin created."; the second prints the "already exists" refusal and exits non-zero. Remove that admin afterwards with `delete from "user"` in `crm_dev` (the owner creates the real one in Task 8).

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "feat: sign-in, sessions, first-admin setup and permission helpers"
```

---

### Task 4: The three-panel shell, Home and Profile

**Files:**
- Create: `src/components/shell/{menu.ts,app-shell.tsx,top-bar.tsx,side-menu.tsx,list-detail.tsx}`, `src/app/(app)/not-found.tsx`, `src/app/(app)/profile/{page,profile-forms}.tsx`, `e2e/shell.spec.ts`
- Modify: `src/app/(app)/layout.tsx`, `src/app/(app)/home/page.tsx`, `src/server/auth/actions.ts`, `e2e/auth.spec.ts` (sign out now lives in the avatar menu)
- Test: `tests/shell/menu.test.ts`

**Interfaces:**
- Consumes: `Viewer`, `requireViewer`, `signOutAction`, `changeOwnPasswordAction`, `runAction`, the UI components.
- Produces:
  - `menu.ts`: `type MenuItem = { id: string; label: string; href: string; icon: LucideIcon }`; `type MenuSection = { id: string; label: string | null; items: MenuItem[] }`; `menuFor(viewer: Viewer): MenuSection[]`; `newItemsFor(viewer: Viewer): { label: string; href: string }[]`
  - `AppShell({ viewer: Viewer, children: ReactNode })`
  - `ListDetail({ list: ReactNode, detail: ReactNode, hasSelection: boolean, backHref: string, backLabel: string })`
  - `updateOwnNameAction(prev: ActionResult, form: FormData): Promise<ActionResult>` in `src/server/auth/actions.ts`

**Decisions:**
- Phase 1 menu: section `main` (no heading) with Home `/home`; section `customers` "Customers" with Clients `/clients`; section `admin` "Admin" with Team `/team`, for admins only. Later phases add their items here.
- `newItemsFor` returns `[{ label: 'Client', href: '/clients/new' }]` in this phase.
- Top bar, left to right: menu button (phone only, accessible name "Open menu"), "Rapid Tech CRM", a "+ New" menu built from `newItemsFor`, and the viewer's `Avatar` opening a menu with "Profile" and "Sign out".
- Side menu: the active item is a lime pill. A round button collapses it to icons; the choice is remembered in `localStorage` under `crm.menu.collapsed`. Below 768 px it is a drawer opened by the menu button and closed by choosing an item; while closed, the drawer is not rendered at all, so its links are absent from the page.
- `ListDetail`: from 768 px up, `list` (about 360 px wide, on the plain panel) beside `detail` (the wash panel). Below 768 px it shows `list` when `hasSelection` is false; otherwise `detail` under a back link to `backHref` labelled `backLabel`.
- Record screens compose `ListDetail` inside each `page.tsx`. Do not put the list in a nested `layout.tsx`: layouts do not receive the search parameters the list's search box and filter need.
- Home in this phase: a card greeting the viewer by first name and a card linking to Clients. Phase 2 replaces it.
- Profile: a card with the field "Your name" (1 to 100 characters, saved through Better Auth's update-user call, button "Save name") and a "Password" card with the same three fields and "Save password" button as `/change-password`, using `changeOwnPasswordAction` and showing "Password changed." on success.
- `(app)/not-found.tsx` shows `EmptyState` titled "This page doesn't exist" with the hint "It may have been removed, or you may not have access to it." inside the shell.

- [ ] **Step 1: Write the failing test**

```ts
// tests/shell/menu.test.ts
const admin: Viewer = { id: 'a', name: 'A', email: 'a@x.test', role: 'admin', mustChangePassword: false };
const member: Viewer = { ...admin, id: 'm', role: 'member' };
it('admins get the Admin section', () => {
  expect(menuFor(admin).map((s) => s.id)).toEqual(['main', 'customers', 'admin']);
});
it('members never get a link to Team', () => {
  expect(menuFor(member).map((s) => s.id)).toEqual(['main', 'customers']);
  expect(menuFor(member).flatMap((s) => s.items).map((i) => i.href)).not.toContain('/team');
});
it('everyone can start a new client', () => {
  expect(newItemsFor(member)).toEqual([{ label: 'Client', href: '/clients/new' }]);
});
```

- [ ] **Step 2: Run it.** Expected: FAIL, `menuFor` not found.

- [ ] **Step 3: Implement** `menu.ts`, then the shell components, the `(app)` layout, Home, Profile and `not-found.tsx`.

- [ ] **Step 4: Run it.** Run: `pnpm test`. Expected: PASS.

- [ ] **Step 5: Browser tests**

```ts
// e2e/shell.spec.ts
test.beforeEach(reseed);
const openMenuIfPhone = async (page: Page, project: string) => {
  if (project === 'phone') await page.getByRole('button', { name: 'Open menu' }).click();
};
test('an admin sees Home, Clients and Team', async ({ page }, info) => {
  await signIn(page, 'admin');
  await openMenuIfPhone(page, info.project.name);
  for (const name of ['Home', 'Clients', 'Team']) await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
});
test('a member sees no Team link', async ({ page }, info) => {
  await signIn(page, 'member');
  await openMenuIfPhone(page, info.project.name);
  await expect(page.getByRole('link', { name: 'Clients', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Team', exact: true })).toHaveCount(0);
});
test('on a phone the menu is a drawer', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  await signIn(page, 'admin');
  await expect(page.getByRole('link', { name: 'Clients', exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('link', { name: 'Clients', exact: true }).click();
  await expect(page).toHaveURL(/\/clients$/);
  await expect(page.getByRole('link', { name: 'Team', exact: true })).toBeHidden();
});
test('changing your name updates the top bar', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/profile');
  await page.getByLabel('Your name').fill('Morgan Example');
  await page.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByRole('button', { name: 'Morgan Example' })).toBeVisible();
});
test('an unknown address shows not-found inside the shell', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/nowhere');
  await expect(page.getByText("This page doesn't exist")).toBeVisible();
  await expect(page.getByText('Rapid Tech CRM')).toBeVisible();
});
```

The avatar button's accessible name is the viewer's name. Update `e2e/auth.spec.ts` so "Sign out" is reached through that button. Run: `pnpm e2e`. Expected: PASS on both projects.

- [ ] **Step 6: Compare by eye.** Screenshot `/home` at 1440x900 and compare with the reference's top bar and menu column; adjust.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: three-panel shell, home and profile"
```

---

### Task 5: Team — accounts and roles

**Files:**
- Create: `src/server/people/{schema,service,actions}.ts`, `src/app/(app)/team/{page,team-list,add-person-dialog,person-menu}.tsx`, `e2e/team.spec.ts`
- Test: `tests/people/service.test.ts`

**Interfaces:**
- Consumes: `Viewer`, `Role`, `assertAdmin`, `createAccount`, `setPassword`, `endSessions`, `RuleError`, `ForbiddenError`, `NotFoundError`, `runAction`, `requireAdmin`.
- Produces (`src/server/people/service.ts`):
  - `type Person = { id: string; name: string; email: string; role: Role; active: boolean; mustChangePassword: boolean; createdAt: Date }`
  - `listPeople(viewer: Viewer): Promise<Person[]>` — any signed-in person (later phases use it for owner and assignee pickers); ordered by name, case-insensitive
  - `addPerson(viewer: Viewer, input: { name: string; email: string; role: Role; temporaryPassword: string }): Promise<Person>`
  - `changeRole(viewer: Viewer, personId: string, role: Role): Promise<void>`
  - `deactivatePerson(viewer: Viewer, personId: string): Promise<void>`
  - `reactivatePerson(viewer: Viewer, personId: string): Promise<void>`
  - `resetPassword(viewer: Viewer, personId: string, temporaryPassword: string): Promise<void>`
- `actions.ts` exports one action per mutation, each `requireAdmin()` then `runAction(...)` then `revalidatePath('/team')`.

**Decisions:**
- Every function except `listPeople` starts with `assertAdmin(viewer)`.
- `schema.ts` (Zod): name trimmed, 1 to 100 characters; email trimmed, lower-cased, valid; role `admin` or `member`; temporary password 8 to 128 characters.
- `addPerson` creates the account with `mustChangePassword: true`.
- The last-admin rule: `changeRole` to `member` and `deactivatePerson` run in one transaction that first locks every active admin row (`select ... for update`), then throws `RuleError('There must be at least one active admin.')` if the change would leave none.
- `deactivatePerson` sets `active` to false and calls `endSessions`. `resetPassword` calls `setPassword(id, temp, { mustChangePassword: true })` and `endSessions`. An unknown `personId` throws `NotFoundError`.
- Team screen: one `ListCard`-style row per person with `Avatar`, name, email, a role `Badge`, a "Deactivated" badge when inactive, and "Has not set a password yet" when `mustChangePassword` is true. "Add person" opens a dialog whose temporary-password field shows what is typed, with the hint "Give this password to them yourself. They will be asked to change it when they first sign in." Each row's menu offers: "Make admin" or "Make member", "Reset password", and "Deactivate" (confirmed: "They will be signed out and will not be able to sign in. Their name stays on everything they worked on.") or "Reactivate".

- [ ] **Step 1: Write the failing tests**

```ts
// tests/people/service.test.ts
let admin: Viewer; let member: Viewer;
const signIn = (email: string, password: string) => auth.api.signInEmail({ body: { email, password } });
const asViewer = async (role: Role, email: string): Promise<Viewer> => {
  const { id } = await createAccount({ name: email, email, role, password: 'seed-pass-123', mustChangePassword: false });
  return { id, name: email, email, role, mustChangePassword: false };
};
beforeEach(async () => { await resetDb(); admin = await asViewer('admin', 'boss@example.test'); member = await asViewer('member', 'staff@example.test'); });
const newPerson = { name: 'Rafi Khan', email: 'rafi@example.test', role: 'member' as const, temporaryPassword: 'temp-pass-123' };

it('a member cannot manage accounts', async () => {
  await expect(addPerson(member, newPerson)).rejects.toThrow(ForbiddenError);
  await expect(changeRole(member, admin.id, 'member')).rejects.toThrow(ForbiddenError);
  await expect(deactivatePerson(member, admin.id)).rejects.toThrow(ForbiddenError);
  await expect(reactivatePerson(member, admin.id)).rejects.toThrow(ForbiddenError);
  await expect(resetPassword(member, admin.id, 'whatever-123')).rejects.toThrow(ForbiddenError);
});
it('anyone signed in can list people, ordered by name', async () => {
  await addPerson(admin, { ...newPerson, name: 'aaron First' });
  expect((await listPeople(member)).map((p) => p.name)[0]).toBe('aaron First');
});
it('an added person signs in with the temporary password and must change it', async () => {
  const p = await addPerson(admin, newPerson);
  expect(p).toMatchObject({ role: 'member', active: true, mustChangePassword: true });
  expect((await signIn(newPerson.email, newPerson.temporaryPassword)).user.mustChangePassword).toBe(true);
});
it('refuses a duplicate email in any case or spacing', async () => {
  await addPerson(admin, newPerson);
  await expect(addPerson(admin, { ...newPerson, email: ' RAFI@Example.test ' })).rejects.toThrow('Someone with this email already exists.');
});
it('refuses a short temporary password', async () => {
  await expect(addPerson(admin, { ...newPerson, temporaryPassword: 'short' })).rejects.toThrow(ZodError);
});
it('the last active admin cannot be demoted or deactivated', async () => {
  await expect(changeRole(admin, admin.id, 'member')).rejects.toThrow('There must be at least one active admin.');
  await expect(deactivatePerson(admin, admin.id)).rejects.toThrow('There must be at least one active admin.');
});
it('an admin can be demoted once another admin exists', async () => {
  await changeRole(admin, member.id, 'admin');
  await changeRole(admin, admin.id, 'member');
  expect((await listPeople(member)).filter((p) => p.role === 'admin').map((p) => p.id)).toEqual([member.id]);
});
it('two admins demoting each other at once leaves one admin', async () => {
  await changeRole(admin, member.id, 'admin');
  const second: Viewer = { ...member, role: 'admin' };
  const results = await Promise.allSettled([changeRole(admin, second.id, 'member'), changeRole(second, admin.id, 'member')]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect((await listPeople(admin)).filter((p) => p.role === 'admin' && p.active)).toHaveLength(1);
});
it('deactivating signs the person out at once and blocks sign-in; reactivating restores it', async () => {
  await signIn(member.email, 'seed-pass-123');
  await deactivatePerson(admin, member.id);
  expect((await pool.query('select count(*)::int as n from session where user_id = $1', [member.id])).rows[0].n).toBe(0);
  await expect(signIn(member.email, 'seed-pass-123')).rejects.toThrow(/deactivated/);
  expect((await listPeople(admin)).find((p) => p.id === member.id)).toMatchObject({ name: member.name, active: false });
  await reactivatePerson(admin, member.id);
  await expect(signIn(member.email, 'seed-pass-123')).resolves.toBeTruthy();
});
it('resetting a password ends sessions and forces a change', async () => {
  await signIn(member.email, 'seed-pass-123');
  await resetPassword(admin, member.id, 'new-temp-456');
  await expect(signIn(member.email, 'seed-pass-123')).rejects.toThrow();
  expect((await signIn(member.email, 'new-temp-456')).user.mustChangePassword).toBe(true);
});
it('an unknown person is not found', async () => {
  await expect(deactivatePerson(admin, 'no-such-id')).rejects.toThrow(NotFoundError);
});
```

- [ ] **Step 2: Run them.** Expected: FAIL, service not found.

- [ ] **Step 3: Implement** `schema.ts` and `service.ts`.

- [ ] **Step 4: Run them.** Run: `pnpm test`. Expected: PASS.

- [ ] **Step 5: Build** `actions.ts` and the Team screen (`requireAdmin()` at the top of `page.tsx`).

- [ ] **Step 6: Browser tests**

```ts
// e2e/team.spec.ts
test.beforeEach(reseed);
test('an admin adds a person, who then signs in and sets a password', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/team');
  await page.getByRole('button', { name: 'Add person' }).click();
  await page.getByLabel('Name').fill('Rafi Khan');
  await page.getByLabel('Email').fill('Rafi@RapidTech.test');
  await page.getByLabel('Temporary password').fill('temp-pass-123');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('rafi@rapidtech.test')).toBeVisible();
  await expect(page.getByText('Has not set a password yet')).toBeVisible();
  await page.getByRole('button', { name: PEOPLE.admin.name }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await page.getByLabel('Email').fill('rafi@rapidtech.test');
  await page.getByLabel('Password').fill('temp-pass-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/change-password$/);
});
test('a member who opens /team gets not-found', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/team');
  await expect(page.getByText("This page doesn't exist")).toBeVisible();
});
test('a person deactivated while signed in is refused on their next page', async ({ browser, baseURL }) => {
  const staff = await (await browser.newContext({ baseURL })).newPage();
  await signIn(staff, 'member');
  const boss = await (await browser.newContext({ baseURL })).newPage();
  await signIn(boss, 'admin');
  await boss.goto('/team');
  await boss.getByRole('button', { name: `Actions for ${PEOPLE.member.name}` }).click();
  await boss.getByRole('menuitem', { name: 'Deactivate' }).click();
  await boss.getByRole('button', { name: 'Deactivate' }).click();
  await expect(boss.getByText('Deactivated')).toBeVisible();
  await staff.goto('/home');
  await expect(staff).toHaveURL(/\/sign-in$/);
});
```

Each row's menu button has the accessible name "Actions for {name}". Run: `pnpm e2e`. Expected: PASS on both projects.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: team accounts, roles, deactivation and password reset"
```

---

### Task 6: Clients and contacts — data and rules

**Files:**
- Create: `src/db/schema/clients.ts`, a new migration in `drizzle/`, `src/server/clients/{schema,service}.ts`
- Modify: `src/db/schema/index.ts`
- Test: `tests/clients/service.test.ts`

**Interfaces:**
- Consumes: `db`, `Viewer`, `assertAdmin`, `RuleError`, `NotFoundError`, `ForbiddenError`.
- Produces (`src/server/clients/service.ts`):
  - `type ClientStatus = 'active' | 'inactive'`
  - `type Contact = { id: string; clientId: string; name: string; jobTitle: string | null; email: string | null; phone: string | null; mobile: string | null; isPrimary: boolean }`
  - `type ClientSummary = { id: string; name: string; industry: string | null; status: ClientStatus; ownerName: string | null; primaryContactName: string | null }`
  - `type ClientDetail = { id: string; name: string; industry: string | null; website: string | null; address: string | null; status: ClientStatus; ownerId: string | null; ownerName: string | null; notes: string | null; createdAt: Date; updatedAt: Date; contacts: Contact[] }`
  - `type ClientInput = { name: string; industry?: string; website?: string; address?: string; ownerId?: string | null; notes?: string }`
  - `type ContactInput = { name: string; jobTitle?: string; email?: string; phone?: string; mobile?: string }`
  - `listClients(viewer: Viewer, filter?: { search?: string; status?: ClientStatus | 'all' }): Promise<ClientSummary[]>`
  - `getClient(viewer: Viewer, id: string): Promise<ClientDetail>`
  - `createClient(viewer: Viewer, input: ClientInput & { firstContact?: ContactInput }): Promise<{ id: string }>`
  - `updateClient(viewer: Viewer, id: string, input: ClientInput): Promise<void>`
  - `setClientStatus(viewer: Viewer, id: string, status: ClientStatus): Promise<void>`
  - `deleteClient(viewer: Viewer, id: string): Promise<void>`
  - `addContact(viewer: Viewer, clientId: string, input: ContactInput): Promise<{ id: string }>`
  - `updateContact(viewer: Viewer, contactId: string, input: ContactInput): Promise<void>`
  - `makePrimaryContact(viewer: Viewer, contactId: string): Promise<void>`
  - `removeContact(viewer: Viewer, contactId: string): Promise<void>`

**Decisions:**
- Table `clients`: `id` uuid (database-generated), `name`, `industry`, `website`, `address`, `status` (Postgres enum `client_status`, default `active`), `owner_id` (references `user`, nullable), `notes`, `created_by_id` (references `user`), `created_at`, `updated_at` (both `timestamptz`).
- Table `contacts`: `id` uuid, `client_id` (references `clients`, cascade on delete), `name`, `job_title`, `email`, `phone`, `mobile`, `is_primary` (default false), `created_at`, `updated_at`. A partial unique index on `client_id` where `is_primary` allows at most one main contact per client.
- Validation (Zod, all strings trimmed, empty optional strings stored as null): client name 1 to 200; industry up to 100; website up to 200, `https://` added when no scheme is given, and it must then parse as a URL; address up to 500; notes up to 5000. Contact name 1 to 200; job title up to 100; email valid when given, lower-cased; phone and mobile up to 50.
- A new `ownerId` must be an active person, else `RuleError('Choose an active team member as owner.')`. An owner who was deactivated later stays as owner, and saving the client without changing the owner is accepted.
- `listClients`: default status filter is `active`; ordered by name, case-insensitive. `search` matches client names and contact names, case-insensitive, as plain text: `%` and `_` in the search are matched literally.
- Main contact: a client's first contact becomes main automatically. `makePrimaryContact` moves the flag in one transaction. Removing the main contact promotes the oldest remaining one. A client may have no contacts.
- `deleteClient` is admin-only and removes the client with its contacts. The rule "a client with projects or invoices cannot be deleted" is added by the phases that add projects and invoices.
- Any id that is not a well-formed uuid, and any well-formed id with no record, throws `NotFoundError`.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/clients/service.test.ts
// Setup as in tests/people/service.test.ts: resetDb, then `admin` and `member` viewers.
const acme = { name: 'Acme Trading', industry: 'Retail', website: 'acme.example', firstContact: { name: 'Nadia Islam', email: 'Nadia@Acme.example' } };

it('creates a client with its first contact as the main contact', async () => {
  const { id } = await createClient(member, acme);
  const c = await getClient(member, id);
  expect(c).toMatchObject({ name: 'Acme Trading', status: 'active', website: 'https://acme.example' });
  expect(c.contacts).toEqual([expect.objectContaining({ name: 'Nadia Islam', email: 'nadia@acme.example', isPrimary: true })]);
});
it('requires a name and a usable website', async () => {
  await expect(createClient(member, { name: '   ' })).rejects.toThrow(ZodError);
  await expect(createClient(member, { name: 'X', website: 'not a web address' })).rejects.toThrow(ZodError);
});
it('lists active clients by name and filters by status', async () => {
  const { id } = await createClient(member, { name: 'zeta' });
  await createClient(member, { name: 'Alpha' });
  await setClientStatus(member, id, 'inactive');
  expect((await listClients(member)).map((c) => c.name)).toEqual(['Alpha']);
  expect((await listClients(member, { status: 'inactive' })).map((c) => c.name)).toEqual(['zeta']);
  expect((await listClients(member, { status: 'all' })).map((c) => c.name)).toEqual(['Alpha', 'zeta']);
});
it('searches client and contact names as plain text', async () => {
  await createClient(member, acme);
  await createClient(member, { name: 'Beta Labs' });
  expect((await listClients(member, { search: 'acme' })).map((c) => c.name)).toEqual(['Acme Trading']);
  expect((await listClients(member, { search: 'NADIA' })).map((c) => c.name)).toEqual(['Acme Trading']);
  expect(await listClients(member, { search: '%' })).toEqual([]);
  expect(await listClients(member, { search: '_' })).toEqual([]);
});
it('summaries carry the owner and main contact names', async () => {
  await createClient(member, { ...acme, ownerId: admin.id });
  expect((await listClients(member))[0]).toMatchObject({ ownerName: admin.name, primaryContactName: 'Nadia Islam' });
});
it('members edit but only admins delete', async () => {
  const { id } = await createClient(member, acme);
  await updateClient(member, id, { name: 'Acme Group' });
  await expect(deleteClient(member, id)).rejects.toThrow(ForbiddenError);
  await deleteClient(admin, id);
  await expect(getClient(admin, id)).rejects.toThrow(NotFoundError);
  expect((await pool.query('select count(*)::int as n from contacts')).rows[0].n).toBe(0);
});
it('a malformed or unknown id is not found', async () => {
  await expect(getClient(member, 'not-a-uuid')).rejects.toThrow(NotFoundError);
  await expect(getClient(member, '00000000-0000-4000-8000-000000000000')).rejects.toThrow(NotFoundError);
  await expect(updateContact(member, 'not-a-uuid', { name: 'X' })).rejects.toThrow(NotFoundError);
});
it('keeps exactly one main contact', async () => {
  const { id } = await createClient(member, acme);
  const second = await addContact(member, id, { name: 'Omar Faruk' });
  const third = await addContact(member, id, { name: 'Lina Das' });
  const mains = async () => (await getClient(member, id)).contacts.filter((c) => c.isPrimary).map((c) => c.name);
  expect(await mains()).toEqual(['Nadia Islam']);
  await makePrimaryContact(member, third.id);
  expect(await mains()).toEqual(['Lina Das']);
  await removeContact(member, third.id);
  expect(await mains()).toEqual(['Nadia Islam']);
  await removeContact(member, second.id);
  await removeContact(member, (await getClient(member, id)).contacts[0].id);
  expect((await getClient(member, id)).contacts).toEqual([]);
});
it('only an active person can be made owner, but an existing owner may stay', async () => {
  const { id } = await createClient(member, { name: 'Owned', ownerId: member.id });
  await deactivatePerson(admin, member.id);
  await expect(createClient(admin, { name: 'New', ownerId: member.id })).rejects.toThrow('Choose an active team member as owner.');
  await expect(updateClient(admin, id, { name: 'Owned Ltd', ownerId: member.id })).resolves.toBeUndefined();
});
```

- [ ] **Step 2: Run them.** Expected: FAIL, service not found.

- [ ] **Step 3: Implement** the schema, run `pnpm db:generate`, then `schema.ts` and `service.ts`.

- [ ] **Step 4: Run them.** Run: `pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: clients and contacts data and rules"
```

---

### Task 7: Clients screens

**Files:**
- Create: `src/server/clients/actions.ts`, `src/app/(app)/clients/{page,client-list,client-form,client-detail,contact-dialog}.tsx`, `src/app/(app)/clients/new/page.tsx`, `src/app/(app)/clients/[id]/page.tsx`, `e2e/clients.spec.ts`

**Interfaces:**
- Consumes: everything Task 6 produces, `listPeople`, `ListDetail`, the UI components, `requireViewer`, `runAction`, `isAdmin`.
- Produces: `src/server/clients/actions.ts` with one action per service mutation (`createClientAction`, `updateClientAction`, `setClientStatusAction`, `deleteClientAction`, `addContactAction`, `updateContactAction`, `makePrimaryContactAction`, `removeContactAction`). Each calls `requireViewer()`, then `runAction(...)`, then `revalidatePath('/clients', 'layout')`. `createClientAction` redirects to `/clients/{id}`; `deleteClientAction` redirects to `/clients`.

**Decisions:**
- Three pages, each rendering `ListDetail` with the same `ClientList`: `/clients` (detail is `EmptyState` "Select a client", hint "Or add a new one with New client."), `/clients/new` (detail is the new-client form), `/clients/[id]` (detail is the client). `hasSelection` is false only on `/clients`. `backHref` is `/clients`, `backLabel` "Clients".
- `ClientList`: heading "Clients", a search box with the accessible name "Search clients" (address parameter `q`, applied on submit), a status filter (parameter `status`: Active, Inactive, All), a "New client" `PillLink`, then one `ListCard` per client: avatar from the client name, title the name, subtitle the main contact or "No contact yet", an "Inactive" badge when inactive. The list keeps `q` and `status` in every link it renders. Empty result: "No clients match."
- New-client form: Name (required), Industry, Website, Address, Owner (active people; defaults to the viewer), Notes, and a `<fieldset>` with the legend "First contact": Name, Job title, Email, Phone, Mobile. Contact fields are all optional, but if any is filled the contact's Name is required. Submit button "Create client".
- Client detail, top to bottom, following the reference:
  - Action bar: "Save" (submits the details form), "Add contact", "Set inactive" or "Set active", and for admins only "Delete" (confirm: title "Delete this client?", description "The client and its contacts will be removed. This cannot be undone.").
  - Header: large `Avatar`, client name, an "Inactive" badge when inactive, then Owner and Industry as small facts.
  - `Tabs` with the single tab "Summary".
  - Cards: "Contacts" (each contact: name, job title, email, phone, mobile, a "Main contact" badge, and a menu with "Edit", "Make main contact", "Remove"); "Company" (the details form: Name, Industry, Website, Address, Owner); "Notes" (part of the same form).
- A `NotFoundError` from `getClient` becomes `notFound()`.
- Every submit button is disabled while its action is pending. Field errors from `ActionResult.fieldErrors` appear under their fields; `error` appears above the form.

- [ ] **Step 1: Write the browser tests**

```ts
// e2e/clients.spec.ts
test.beforeEach(reseed);
const newClient = async (page: Page, name: string, contact?: string) => {
  await page.goto('/clients/new');
  await page.getByLabel('Name', { exact: true }).first().fill(name);
  if (contact) await page.getByRole('group', { name: 'First contact' }).getByLabel('Name').fill(contact);
  await page.getByRole('button', { name: 'Create client' }).click();
  await expect(page).toHaveURL(/\/clients\/[0-9a-f-]{36}$/);
};
test('create a client with a first contact', async ({ page }) => {
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading', 'Nadia Islam');
  await expect(page.getByRole('heading', { name: 'Acme Trading' })).toBeVisible();
  await expect(page.getByText('Nadia Islam')).toBeVisible();
  await expect(page.getByText('Main contact')).toBeVisible();
});
test('a double click creates one client', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/clients/new');
  await page.getByLabel('Name', { exact: true }).first().fill('Solo Ltd');
  await page.getByRole('button', { name: 'Create client' }).dblclick();
  await expect(page).toHaveURL(/\/clients\/[0-9a-f-]{36}$/);
  await page.goto('/clients');
  await expect(page.getByRole('link', { name: /Solo Ltd/ })).toHaveCount(1);
});
test('edit company details', async ({ page }) => {
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading');
  await page.getByLabel('Industry').fill('Retail');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.reload();
  await expect(page.getByLabel('Industry')).toHaveValue('Retail');
});
test('search and status filter', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'list and detail are separate screens on a phone');
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading');
  await newClient(page, 'Beta Labs');
  await page.getByRole('searchbox', { name: 'Search clients' }).fill('beta');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('link', { name: /Beta Labs/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Acme Trading/ })).toHaveCount(0);
});
test('a member has no Delete; an admin deletes after confirming', async ({ page }) => {
  await signIn(page, 'member');
  await newClient(page, 'Short Lived');
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
  const url = page.url();
  await page.context().clearCookies();
  await signIn(page, 'admin');
  await page.goto(url);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete client' }).click();
  await expect(page).toHaveURL(/\/clients$/);
  await page.goto(url);
  await expect(page.getByText("This page doesn't exist")).toBeVisible();
});
test('a malformed client address shows not-found', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/clients/not-a-uuid');
  await expect(page.getByText("This page doesn't exist")).toBeVisible();
});
test('on a phone the list and the detail are separate screens', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading');
  await expect(page.getByRole('searchbox', { name: 'Search clients' })).toBeHidden();
  await page.getByRole('link', { name: 'Clients', exact: true }).click();
  await expect(page.getByRole('searchbox', { name: 'Search clients' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Acme Trading' })).toBeHidden();
});
```

The delete confirmation's confirm button is labelled "Delete client".

- [ ] **Step 2: Run them.** Run: `pnpm e2e e2e/clients.spec.ts`. Expected: FAIL, `/clients/new` is not found.

- [ ] **Step 3: Implement** `actions.ts` and the three pages with their components.

- [ ] **Step 4: Run them.** Run: `pnpm e2e`. Expected: PASS on both projects.

- [ ] **Step 5: Compare by eye.** Screenshot a client with two contacts at 1440x900 and at the phone size. Compare the desktop one with the reference's list column and detail panel (action bar, header, tab pills, card grid on the wash) and adjust.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: clients and contacts screens"
```

---

### Task 8: Phase check and owner how-to

**Files:**
- Create: `README.md` (replacing the generated one)

- [ ] **Step 1: README.** Sections: what this is (two sentences); "Start it on this PC" as numbered steps (open Docker Desktop; `pnpm install`; `pnpm db:up`; copy `.env.example` to `.env` and set a generated `BETTER_AUTH_SECRET`; `pnpm db:migrate`; `pnpm setup:admin`; `pnpm dev`; open `http://localhost:3000`); "Stop it"; "Run the checks" (`pnpm test`, `pnpm e2e`); and a note that tests use the separate `crm_test` and `crm_e2e` databases and never touch `crm_dev`.

- [ ] **Step 2: Full check.**

Run: `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e && pnpm build`
Expected: every command exits 0.

- [ ] **Step 3: Start as the owner would.** With `.env` pointing at `crm_dev`: `pnpm db:migrate`, `pnpm setup:admin` (create a throwaway admin), `pnpm start`. In a browser at `http://localhost:3000`: sign in, add a member on Team, create a client with a contact, sign out. Expected: each step works with no error in the server output. Remove the throwaway rows afterwards so the owner starts clean.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "docs: how to start and check the app"
```
