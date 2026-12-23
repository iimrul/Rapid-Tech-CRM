# The Rapid Tech Look and Analytics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put every screen of the CRM in the Rapid Tech colours (the logo's blue and navy), in day and night mode, and add an Analytics screen with Money (admins only), Work and Team.

**Architecture:** The look is two lists of named colours in `src/app/globals.css`; the lime and teal names are replaced by role names (`brand`, `brand-soft`, `good`, …), the shared pieces are restyled once, and every screen follows. Analytics is one server-rendered page: pure date rules in `src/lib/analytics.ts`, counting queries in `src/server/analytics/service.ts`, and charts drawn as plain HTML bars by server components, each with its figures as a table. No database change, no new dependency, no browser code for the charts.

**Tech Stack:** Next.js 16 (App Router, server components), React 19, Tailwind 4 (`@theme`, `@utility`), drizzle on PostgreSQL, vitest, Playwright (desktop 1440×900 and phone 412×839), lucide-react icons.

**Spec:** `docs/superpowers/specs/2026-12-23-brand-look-and-analytics-design.md` (builds on `docs/superpowers/specs/2026-12-23-night-mode-design.md`).

## Global Constraints

- Every page and every figure checks the signed-in, active person on the server (`requireViewer()`; `assertSignedIn(viewer)` in each service function).
- Money is admin-only everywhere: `assertAdmin(viewer)` inside every money query; the page asks for money only when `canSeeMoney(viewer)`; a member's Analytics has no Money part, not in the screen and not in the page's data.
- A screen never names a colour by number, and never a fixed white or black. Colours live only in the two lists in `src/app/globals.css`.
- Text is readable at 4.5 to 1 against what is behind it (3 to 1 for text of 24 px, or 18.66 px bold), in both looks, on every screen. `e2e/contrast.ts` is the measure, with **no list of exceptions**.
- A figure on Analytics must equal the same figure on Invoices and Home (`moneyTotals`, `receivedThisMonth` in `src/server/invoices/totals.ts`).
- Months, weeks and "today" follow the business's time zone (`businessToday()`, `businessTimeZone()` in `src/server/today.ts`).
- Nothing is stored for Analytics; no migration; no new package.
- Tests first: watch each new test fail before writing the code. vitest for rules, Playwright at both sizes for screens. On the development server a dialog opened as the very first action after `page.reload()` can be shut again by React strict mode: do not write tests that way (use `openAndChoose` from `e2e/helpers.ts`).
- `AGENTS.md`: this is Next.js 16; read the relevant guide under `node_modules/next/dist/docs/` before writing page code (for Task 8: pages, `searchParams`, `loading`). `src/app/(app)/search/page.tsx` is the house pattern for reading the address.
- The owner's hooks stay on: GateGuard refuses the first edit of each file until the facts are stated; `eslint.config.mjs` is not edited. Never touch `.env` or the database `crm_dev`.
- Commit only the files of the task, by path (`git add -- <paths>`), never `git add -A`. Nothing is pushed or deployed.
- Do not start Task 1 before night mode's final check is recorded (it runs the browser tests against these same files).

## Review Focus

1. **Nothing to count.** A new business, or a period with no invoices, payments or finished tasks: each chart says so in words; no division by zero; a zero bar draws nothing. (Tests: Task 5 `changeOf(0, 0)`, Task 7 `niceMax(0)` and the empty chart, Task 8 "says so when there is nothing yet".)
2. **Awkward days.** The 29th to 31st after a shorter month, the 1st, January (last month is in last year), a leap February. (Tests: Task 5.)
3. **Midnight in the business's zone.** A task finished at 00:30 in Dhaka is still "yesterday" in UTC: it must count on the business's day, week and month. (Test: Task 6, tasks A and E.)
4. **Long and large on a phone.** Twelve months of two bars, amounts like 12,345,678.00 and a 60-letter client name at 412 px: no sideways scroll, nothing cut off. (Test: Task 8 "fits a phone".)
5. **The wrong visitor and the wrong address.** A member opening `/analytics?months=12`; `months=abc`; `months` given twice; a person switched off who still has open tasks. (Tests: Task 5 `periodOf`, Task 6 team, Task 8 member and junk-address tests.)

---

## The colours (reference for Tasks 1 to 4)

Starting values. Task 4 tunes them against the tests and records the final ones in the spec.

| Name | Day | Night | Used for |
| --- | --- | --- | --- |
| `page` | `#eef2f8` | `#0b1220` | behind everything |
| `panel` | `#f7f9fc` | `#111a2c` | menu, list and record areas |
| `card` | `#ffffff` | `#18233a` | cards |
| `ink` | `#0e1726` | `#eef2f8` | text |
| `ink-soft` | `#4f5a6e` | `#a9b4c7` | labels, hints |
| `line` | `#dce3ee` | `#2a3650` | edges, dividers |
| `brand` | `#0063fd` | `#3a86ff` | main button, current stage, unread dot |
| `brand-deep` | `#0047b8` | `#9cc2ff` | blue text on pale blue |
| `brand-soft` | `#e1ecff` | `#16305f` | selected menu entry, card, tab, chip |
| `good` | `#116b45` | `#6fd3a2` | finished, paid, "Saved", up |
| `attention` | `#8a5300` | `#f0b45a` | needs attention |
| `danger` | `#b42b2b` | `#f29494` | overdue, delete, down |
| `wash` | `#e4edff` | `#14254a` | the blue end of the record's wash |
| `chart` | `#0063fd` | `#6fa8ff` | a chart's main bars |
| `chart-soft` | `#8db8ff` | `#1f4fa8` | a chart's second bars |
| `on-solid` | `#ffffff` | `#0b1220` | text on `brand`, `good`, `danger` fills |
| `scrim` | `#0e1726` | `#000000` | dim layer behind a dialog |
| `focus` | `#0e1726` | `#eef2f8` | the keyboard ring |
| `brand-panel` | `#0b1730` | `#0b1730` | behind the white-lettered logo |
| `brand-panel-ink` | `#9cc2ff` | `#9cc2ff` | the word "CRM" on that panel |

Gone at the end of Task 3: `lime`, `teal`, `teal-deep`, `wash-lime`, `wash-cream`, `wash-pink`.

**Old to new, by place** (Tasks 2 and 3 apply this table; nothing else about a class list changes):

| Place | Today | Becomes |
| --- | --- | --- |
| Side menu, current entry (`side-menu.tsx`) | `on-light bg-lime font-medium text-ink` | `bg-brand-soft font-medium text-brand-deep` |
| Selected list card (`list-card.tsx`) | `on-light bg-lime` | `border border-brand/30 bg-brand-soft text-brand-deep`; not selected: `border border-line bg-card hover:bg-card/60` |
| Selected task row (`task-row.tsx:77`) | `on-light bg-lime` | `bg-brand-soft` |
| Current tab (`tabs.tsx`), chosen filter chip (`client-list`, `lead-list`, `project-list`, `task-list`) | `bg-ink text-on-solid` | `bg-brand-soft font-medium text-brand-deep` |
| Main button (`pill-button.tsx` `primary`), solid icon button (`icon-button.tsx`) | `bg-ink text-on-solid hover:bg-ink/85` | `bg-brand text-on-solid hover:bg-brand/90` |
| Pill variant `lime` ("Mark done") | `on-light bg-lime text-ink hover:bg-lime/80` | variant renamed `soft`: `bg-brand-soft text-brand-deep hover:bg-brand-soft/70` |
| Card (`card.tsx`) | `white: 'bg-card'`, `glass: 'bg-card/60 backdrop-blur-sm'`, `lime` | `white: 'border border-line bg-card'`, `glass: 'border border-line/60 bg-card/60 backdrop-blur-sm'`, tone `lime` renamed `soft`: `bg-brand-soft` |
| Badge (`badge.tsx`) | tones `neutral`, `lime`, `teal`, `danger` | tones `neutral` (as is), `brand`: `bg-brand/12 text-brand-deep`, `good`: `bg-good/12 text-good`, `attention`: `bg-attention/12 text-attention`, `danger` (as is). Export `type BadgeTone`. |
| Stage bar (`stage-bar.tsx`) | passed `bg-teal/15 text-teal-deep`; current `bg-teal-deep text-on-solid`; hovers `bg-teal-deep/90`, `bg-teal/25` | passed `bg-brand-soft text-brand-deep`; current `bg-brand text-on-solid`; hovers `bg-brand/90`, `bg-brand-soft/70` |
| Round icon holder (`empty-state.tsx`, `app/error.tsx`) | `on-light bg-lime` | `bg-brand-soft text-brand-deep` |
| Bell count (`bell.tsx`) | `bg-ink … text-on-solid` | `bg-brand … text-on-solid` |
| "Saved" lines (`text-teal-deep`, 9 places) | `text-teal-deep` | `text-good` |
| Radio and tick accents (`lead-form`, `win-dialog`) | `accent-teal-deep` | `accent-brand` |
| Unread dot (`notification-list.tsx`) | `bg-teal` | `bg-brand` |
| Done tick (`task-row.tsx:63-64`) | `border-teal-deep bg-teal-deep text-on-solid hover:bg-teal`; `hover:border-teal-deep hover:text-teal-deep` | `border-good bg-good text-on-solid hover:bg-good/80`; `hover:border-good hover:text-good` |
| Switch (`profile-forms.tsx`, `task-list.tsx`) | on `bg-teal-deep`, off `bg-ink/25`, knob `bg-on-solid` | on `bg-brand` with knob `bg-on-solid`; off `bg-ink-soft` with knob `bg-card` |
| "CRM" under the logo (`(auth)/layout.tsx`) | `text-lime` | `text-brand-panel-ink` |
| Avatar (`avatar.tsx`) | `on-light … text-ink` | unchanged: the one place `on-light` stays |

**What a status tone means now** (blue: under way; green: finished well; red: bad; grey: nothing yet):

| Meaning | Today | Becomes |
| --- | --- | --- |
| Task in progress; project active; invoice sent or partly paid; "Admin"; "Main contact"; any other tone that is `lime` today | `teal` / `lime` | `brand` |
| Task done; project completed; invoice paid; lead won | `lime` / `teal` | `good` |
| "You" on Team | `teal` | `neutral` |

---

### Task 1: The brand colours join the two lists

**Files:**
- Modify: `src/app/globals.css`
- Test: `tests/shell/colours.test.ts`

**Interfaces:**
- Produces: the names `brand`, `brand-deep`, `brand-soft`, `good`, `attention`, `wash`, `chart`, `chart-soft`, `brand-panel-ink` in both lists, with the values of the table above (so `bg-brand`, `text-brand-deep`, `bg-good/12` and the rest exist). The old names and the values of the names that stay are **not** touched in this task: nothing on screen changes yet.

- [ ] **Step 1: Write the failing tests** (append to `tests/shell/colours.test.ts`)

```ts
const BRAND_ROLES = ['brand', 'brand-deep', 'brand-soft', 'good', 'attention', 'wash', 'chart', 'chart-soft', 'brand-panel-ink'];

/** `top` at that strength over `under`, as the browser mixes a tint such as bg-good/12. */
function over(top: string, strength: number, under: string): string {
  const part = (hex: string, at: number): number => parseInt(hex.slice(at, at + 2), 16);
  return `#${[1, 3, 5]
    .map((at) => Math.round(part(top, at) * strength + part(under, at) * (1 - strength)).toString(16).padStart(2, '0'))
    .join('')}`;
}

// Text, then what it is drawn on: a name, or [tint, strength, what the tint lies on].
type Ground = string | [string, number, string];
const BRAND_PAIRS: [string, Ground][] = [
  ['on-solid', 'brand'],
  ['on-solid', 'good'],
  ['brand-deep', 'brand-soft'],
  ['ink', 'brand-soft'],
  ['ink-soft', 'brand-soft'],
  ['brand-deep', ['brand', 0.12, 'card']],
  ['brand-deep', ['brand', 0.12, 'brand-soft']],
  ['good', 'card'],
  ['good', ['good', 0.12, 'card']],
  ['good', ['good', 0.12, 'brand-soft']],
  ['attention', 'card'],
  ['attention', ['attention', 0.12, 'card']],
  ['ink', 'wash'],
  ['ink-soft', 'wash'],
  ['brand-panel-ink', 'brand-panel'],
];

describe.each([
  ['by day', day],
  ['by night', night],
])('the brand colours %s', (_when, look) => {
  it('are all named', () => {
    for (const role of BRAND_ROLES) expect(look, role).toHaveProperty(role);
  });

  it('carry readable text, at least 4.5 to 1', () => {
    const colourOf = (ground: Ground): string =>
      typeof ground === 'string'
        ? (look[ground] ?? '#000000')
        : over(look[ground[0]] ?? '#000000', ground[1], look[ground[2]] ?? '#000000');
    const tooFaint = BRAND_PAIRS.map(([text, ground]) => ({
      pair: `${text} on ${JSON.stringify(ground)}`,
      ratio: contrast(look[text] ?? '#000000', colourOf(ground)),
    }))
      .filter(({ ratio }) => ratio < 4.5)
      .map(({ pair, ratio }) => `${pair}: ${ratio.toFixed(2)}`);
    expect(tooFaint).toEqual([]);
  });

  it('give a chart bars that stand out from the card, at least 3 to 1', () => {
    expect(contrast(look.chart ?? '#000000', look.card ?? '#000000')).toBeGreaterThanOrEqual(3);
  });
});

it('the brand colour is the logo’s blue: the vivid one by day, the lighter one by night', () => {
  expect(day.brand).toBe('#0063fd');
  expect(night.brand).toBe('#3a86ff');
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `pnpm exec vitest run tests/shell/colours.test.ts`
Expected: FAIL: the new tests report the missing names (`expected { … } to have property "brand"`); the tests that were there still pass.

- [ ] **Step 3: Add the nine names to the day list (`@theme`) and to the night list (`[data-theme='dark']`)**, with the table's values. If a pair is under 4.5 with a name that stays at its present value (`ink`, `ink-soft`, `card`, `danger`, `on-solid`), move the **new** colour, not the old one.

- [ ] **Step 4: Run the tests and see them pass**

Run: `pnpm exec vitest run tests/shell/colours.test.ts tests/lib/theme.test.ts`
Expected: PASS, no failures.

- [ ] **Step 5: Commit**

```bash
git add -- src/app/globals.css tests/shell/colours.test.ts
git commit -m "feat: the Rapid Tech colours join the day and night lists"
```

### Task 2: The shared pieces wear the brand colours

**Files:**
- Modify: `src/components/ui/{badge,card,pill-button,tabs,stage-bar,list-card,icon-button,empty-state}.tsx`, `src/components/shell/{side-menu,bell}.tsx`, `src/app/error.tsx`
- Modify (tones): `src/lib/invoice-status.ts`, `src/lib/lead-stages.ts`, `src/lib/project-stages.ts`, `src/app/(app)/tasks/task-detail.tsx`, `src/app/(app)/team/team-list.tsx`, `src/app/(app)/clients/contacts-card.tsx`
- Modify (showcase): `src/app/ui-kit/page.tsx`
- Test: `tests/shell/colours.test.ts`, `e2e/ui-kit.spec.ts`

**Interfaces:**
- Consumes: Task 1's names.
- Produces: `export type BadgeTone = 'neutral' | 'brand' | 'good' | 'attention' | 'danger'` from `badge.tsx` (every tone map in `src/lib` is typed with it); `PillVariant = 'primary' | 'outline' | 'soft' | 'danger'`; `Card` tones `white | glass | soft`.

- [ ] **Step 1: Write the failing tests** (append to `tests/shell/colours.test.ts`)

```ts
const SHARED_PIECES = [
  ...['badge', 'card', 'pill-button', 'tabs', 'stage-bar', 'list-card', 'icon-button', 'empty-state'].map(
    (name) => `src/components/ui/${name}.tsx`,
  ),
  'src/components/shell/side-menu.tsx',
  'src/components/shell/bell.tsx',
  'src/app/error.tsx',
  'src/app/ui-kit/page.tsx',
];
const OLD_COLOUR = /(?:^|[\s"'`:-])(?:lime|teal)(?:[\s"'`/-]|$)/;

it('the shared pieces name no lime and no teal', () => {
  const left = lines.filter(({ path, text }) => SHARED_PIECES.includes(path) && OLD_COLOUR.test(text));
  expect(left.map(({ at }) => at)).toEqual([]);
});

it('the main button is the brand blue, and what is selected is the pale blue', () => {
  const read = (path: string): string => readFileSync(path, 'utf8');
  expect(read('src/components/ui/pill-button.tsx')).toContain("primary: 'bg-brand text-on-solid hover:bg-brand/90'");
  for (const path of ['src/components/ui/tabs.tsx', 'src/components/ui/list-card.tsx', 'src/components/shell/side-menu.tsx']) {
    expect(read(path), path).toContain('bg-brand-soft');
    expect(read(path), path).toContain('text-brand-deep');
  }
  expect(read('src/components/ui/card.tsx')).toContain("white: 'border border-line bg-card'");
});

it('a status tone is one of the five the badge knows', async () => {
  const { PROJECT_STATUS_TONES } = await import('@/lib/project-stages');
  const { LEAD_STAGE_TONES } = await import('@/lib/lead-stages');
  expect(PROJECT_STATUS_TONES.active).toBe('brand');
  expect(PROJECT_STATUS_TONES.completed).toBe('good');
  expect(LEAD_STAGE_TONES.won).toBe('good');
  const known = ['neutral', 'brand', 'good', 'attention', 'danger'];
  for (const tone of [...Object.values(PROJECT_STATUS_TONES), ...Object.values(LEAD_STAGE_TONES)]) {
    expect(known).toContain(tone);
  }
});
```

In `e2e/ui-kit.spec.ts`, in "the showcase renders every shared component", expect the showcase's new samples by name: a button "Soft", and badges "Brand", "Good" and "Attention".

- [ ] **Step 2: Run them and see them fail**

Run: `pnpm exec vitest run tests/shell/colours.test.ts`
Expected: FAIL in the three new tests (lime and teal still named; `primary` is still `bg-ink`).

- [ ] **Step 3: Apply the two tables above to the files of this task.** Rename as the Interfaces say and follow the type checker to every caller (`variant="lime"` in `task-detail.tsx` becomes `variant="soft"`). The invoice tone map in `src/lib/invoice-status.ts` follows the meaning table too. On `/ui-kit`, show each badge tone, each button variant and each card tone under its new name.

- [ ] **Step 4: Remove the test the shared pieces have outgrown.** In `tests/shell/colours.test.ts`, "what sits on lime or on an avatar keeps the day colours" counted the lime pieces: cut it down to its last line, that `avatar.tsx` contains `on-light`, under the name "an avatar keeps the day colours at night".

- [ ] **Step 5: Run the checks**

Run: `pnpm lint && pnpm typecheck && pnpm exec vitest run tests/shell tests/lib && pnpm e2e e2e/ui-kit.spec.ts e2e/shell.spec.ts`
Expected: exit 0, no failed and no flaky test.

- [ ] **Step 6: Commit**

```bash
git add -- src/components/ui src/components/shell/side-menu.tsx src/components/shell/bell.tsx src/app/error.tsx src/lib/invoice-status.ts src/lib/lead-stages.ts src/lib/project-stages.ts "src/app/(app)/tasks/task-detail.tsx" "src/app/(app)/team/team-list.tsx" "src/app/(app)/clients/contacts-card.tsx" src/app/ui-kit/page.tsx tests/shell/colours.test.ts e2e/ui-kit.spec.ts
git commit -m "feat: the shared pieces wear the Rapid Tech colours"
```

### Task 3: The screens follow, and lime and teal are gone

**Files:**
- Modify: every remaining file that names `lime`, `teal`, `teal-deep` or `on-light` (list them with `grep -rnE "lime|teal|on-light" src`): the "Saved" lines, the two switches, the radio accents, the unread dot, the done tick and selected row in `task-row.tsx`, the filter chips, `(auth)/layout.tsx`
- Modify: `src/app/globals.css`
- Test: `tests/shell/colours.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces: `globals.css` without `lime`, `teal`, `teal-deep`, `wash-lime`, `wash-cream`, `wash-pink`; `bg-wash` drawn as `linear-gradient(135deg, var(--color-wash) 0%, var(--color-panel) 60%)`; `on-light` reduced to `color: var(--color-ink); --color-ink: <the day ink>;` (no other name, no nested rule).

- [ ] **Step 1: Write the failing tests** (append)

```ts
it('only an avatar keeps the day colours at night', () => {
  const users = lines.filter(({ path, text }) => path.endsWith('.tsx') && /\bon-light\b/.test(text)).map(({ path }) => path);
  expect([...new Set(users)]).toEqual(['src/components/ui/avatar.tsx']);
});

it('no screen names lime or teal any more', () => {
  expect(lines.filter(({ text }) => OLD_COLOUR.test(text)).map(({ at }) => at)).toEqual([]);
});

it('the two lists name no lime, teal or three-colour wash', () => {
  for (const look of [day, night]) {
    for (const gone of ['lime', 'teal', 'teal-deep', 'wash-lime', 'wash-cream', 'wash-pink']) {
      expect(look, gone).not.toHaveProperty(gone);
    }
  }
  expect(css).toContain('var(--color-wash) 0%');
});
```

Rewrite the tests this change makes untrue, keeping what they guard: "the on-light class puts the day colours back" now expects exactly `{ ink: day.ink }`; `PAIRS` swaps the three `wash-*` names for `wash` and drops the two `teal-deep` pairs (`BRAND_PAIRS` covers the new names); delete "inside a lime element it is the day colour again" and "what sits on lime is drawn in the day colours, and reads on it".

- [ ] **Step 2: Run them and see them fail**

Run: `pnpm exec vitest run tests/shell/colours.test.ts`
Expected: FAIL: the three new tests list the remaining lime, teal and `on-light` uses.

- [ ] **Step 3: Apply the rest of the "Old to new" table, then remove the six names from both lists and simplify `on-light` and `bg-wash` as the Interfaces say.** Rewrite the stylesheet's opening comment for the new look.

- [ ] **Step 4: Run the checks**

Run: `pnpm lint && pnpm typecheck && pnpm exec vitest run tests/shell tests/lib && pnpm e2e e2e/tasks.spec.ts e2e/shell.spec.ts e2e/ui-kit.spec.ts`
Expected: exit 0, no failed and no flaky test.

- [ ] **Step 5: Commit** (`git add --` the files changed, by path) with `feat: every screen is in the Rapid Tech colours; lime and teal are gone`.

### Task 4: The pale page, the navy ink, and readable in both looks

**Files:**
- Modify: `src/app/globals.css` (the values of `page`, `panel`, `card`, `ink`, `ink-soft`, `line`, `danger`, `on-solid`, `scrim`, `focus`, `brand-panel` from the table; the night list inside `@media screen`; one hint rule)
- Modify: the nine files with a `placeholder:` class (`grep -rln "placeholder:" src`); `src/components/ui/dialog.tsx`, `src/components/ui/confirm-dialog.tsx`, `src/components/shell/app-shell.tsx`
- Modify: `e2e/night-mode.spec.ts`, `tests/shell/colours.test.ts`
- Modify: the spec, section 8.1 (final values)

**Interfaces:**
- Produces: the finished look. `e2e/night-mode.spec.ts` constants `DAY_PAGE` and `NIGHT_PAGE` hold the final `page` colours; the readability sweep runs for both looks.

- [ ] **Step 1: Write the failing tests.**

In `tests/shell/colours.test.ts`:

```ts
it('a printed page uses the day colours', () => {
  expect(css).toMatch(/@media screen\s*\{\s*\[data-theme='dark'\]\s*\{/);
});

it('the hint in an empty field is one rule, not a class on each field', () => {
  expect(lines.filter(({ text }) => /placeholder:text-/.test(text)).map(({ at }) => at)).toEqual([]);
  expect(css).toMatch(/::placeholder\s*\{[^}]*color:\s*var\(--color-ink-soft\)[^}]*opacity:\s*1/);
});

it('a dialog and the phone’s menu have a hairline edge, which shows at night', () => {
  for (const path of ['src/components/ui/dialog.tsx', 'src/components/ui/confirm-dialog.tsx', 'src/components/shell/app-shell.tsx']) {
    expect(readFileSync(path, 'utf8'), path).toContain('border border-line');
  }
});

// Added to BRAND_PAIRS now that red and the soft text have their final values:
//   ['danger', ['danger', 0.1, 'card']],
//   ['danger', ['danger', 0.1, 'brand-soft']],
//   ['ink-soft', ['ink', 0.08, 'wash']],
//   ['ink-soft', ['ink', 0.08, 'brand-soft']],

it('the page is pale and the text navy by day', () => {
  expect(day.page).toBe('#eef2f8');
  expect(day.ink).toBe('#0e1726');
  expect(contrast(night.ink ?? '#000000', night.page ?? '#ffffff')).toBeGreaterThanOrEqual(12);
});
```

In `e2e/night-mode.spec.ts`: delete `FAINT_BY_DAY_TOO` and call `unreadableText(page)` with nothing left out; wrap the sweep (every screen, the sign-in screen, the shared pieces) in

```ts
for (const look of ['light', 'dark'] as const) {
  test.describe(look === 'dark' ? 'in night mode' : 'in day mode', () => {
    test.use({ colorScheme: look });
    // … the sweep, expecting data-theme to be `look`
  });
}
```

keep the keyboard-ring test and the check-of-the-check in both; set `DAY_PAGE = 'rgb(238, 242, 248)'`, `NIGHT_PAGE = 'rgb(11, 18, 32)'` and the logo panel's `'rgb(11, 23, 48)'`.

- [ ] **Step 2: Run them and see them fail**

Run: `pnpm exec vitest run tests/shell/colours.test.ts` and `pnpm e2e e2e/night-mode.spec.ts -g "in day mode"`
Expected: FAIL: the four rule tests; and the day sweep lists faint text (the hints, small coloured labels).

- [ ] **Step 3: Make the changes.** The values; `@media screen { [data-theme='dark'] { … } }`; in the stylesheet `::placeholder { color: var(--color-ink-soft); opacity: 1; }` and no `placeholder:` class left in `src`; `border border-line` on the two dialogs' panels and on the phone drawer.

- [ ] **Step 4: Tune until both looks pass.** Run the rule tests after each change of a value (seconds), then the sweep. Change a value in the list, never a screen's class, unless one screen alone is at fault. Keep `brand` at `#0063fd` and `#3a86ff`.

Run: `pnpm exec vitest run tests/shell && pnpm e2e e2e/night-mode.spec.ts`
Expected: exit 0, no failed and no flaky test.

- [ ] **Step 5: Look at it.** Take pictures of Home, a client, a project, a task, an invoice, the shared pieces and the sign-in screen in both looks at both sizes (a throwaway spec, as for night mode; not committed) into the shared notes folder under `brand-look-shots/`, and read them: one strong blue, green and red only where they mean something, no card that melts into its background, no clipped text.

- [ ] **Step 6: Record the final values** in section 8.1 of the spec (a "Final values" table), run `pnpm lint && pnpm typecheck`, and commit by path with `feat: the pale page and navy ink; every screen readable by day and by night`.

### Task 5: Periods and comparisons

**Files:**
- Create: `src/lib/analytics.ts`
- Test: `tests/lib/analytics.test.ts`

**Interfaces:**
- Produces:

```ts
export const PERIODS = [3, 6, 12] as const;
export type Period = (typeof PERIODS)[number];
/** '3', '6' or '12'; anything else is 6. */
export function periodOf(value: string | undefined): Period;
export type Span = { from: string; to: string }; // plain dates, both counted
export type Month = Span & { key: string; label: string }; // '2026-12', 'Dec'
/** The last `count` months, oldest first; the last one ends today. */
export function monthsBack(today: string, count: number): Month[];
export type Week = Span & { label: string }; // '17 Dec'
/** The last `count` weeks of seven days, oldest first; the last one ends today. */
export function weeksBack(today: string, count: number): Week[];
export function thisMonthSoFar(today: string): Span;
/** The 1st of last month to the same day number, or to its last day if it is shorter. */
export function sameDaysLastMonth(today: string): Span;
export type Change = { direction: 'up' | 'down' | 'same'; percent: number | null; difference: number };
export function changeOf(now: number, before: number): Change;
/** '12%', '<1%', a plain difference when there was nothing before, or 'Same'. */
export function changeText(change: Change, write: (difference: number) => string): string;
/** For a screen reader: '12% more than the same days of last month'. */
export function changeSpoken(change: Change, write: (difference: number) => string): string;
```

- [ ] **Step 1: Write the failing tests** (`tests/lib/analytics.test.ts`)

```ts
import { expect, it } from 'vitest';
import {
  changeOf, changeSpoken, changeText, monthsBack, periodOf, sameDaysLastMonth, thisMonthSoFar, weeksBack,
} from '@/lib/analytics';

it('the period is 3, 6 or 12 months, and anything else is 6', () => {
  expect(periodOf('3')).toBe(3);
  expect(periodOf('12')).toBe(12);
  for (const other of [undefined, '', '6', '0', '7', 'abc', '3.5', '-3', ' 12']) expect(periodOf(other)).toBe(6);
});

it('the months of a period end with this month so far', () => {
  expect(monthsBack('2026-12-23', 3)).toEqual([
    { key: '2026-10', from: '2026-10-01', to: '2026-10-31', label: 'Oct' },
    { key: '2026-11', from: '2026-11-01', to: '2026-11-30', label: 'Nov' },
    { key: '2026-12', from: '2026-12-01', to: '2026-12-23', label: 'Dec' },
  ]);
  expect(monthsBack('2028-03-05', 3).map(({ key, to }) => [key, to])).toEqual([
    ['2028-01', '2028-01-31'],
    ['2028-02', '2028-02-29'],
    ['2028-03', '2028-03-05'],
  ]);
  expect(monthsBack('2027-01-10', 12)[0]).toEqual({ key: '2026-02', from: '2026-02-01', to: '2026-02-28', label: 'Feb' });
});

it('weeks are counted back from today, seven days each', () => {
  const weeks = weeksBack('2026-12-23', 12);
  expect(weeks).toHaveLength(12);
  expect(weeks.at(-1)).toEqual({ from: '2026-12-17', to: '2026-12-23', label: '17 Dec' });
  expect(weeks.at(-2)).toEqual({ from: '2026-12-10', to: '2026-12-16', label: '10 Dec' });
  expect(weeks[0]).toEqual({ from: '2026-10-01', to: '2026-10-07', label: '1 Oct' });
});

it('this month so far is set against the same days of last month', () => {
  expect(thisMonthSoFar('2026-12-23')).toEqual({ from: '2026-12-01', to: '2026-12-23' });
  expect(sameDaysLastMonth('2026-12-23')).toEqual({ from: '2026-11-01', to: '2026-11-23' });
  expect(sameDaysLastMonth('2026-12-01')).toEqual({ from: '2026-11-01', to: '2026-11-01' });
  expect(sameDaysLastMonth('2026-03-31')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  expect(sameDaysLastMonth('2028-03-30')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  expect(sameDaysLastMonth('2027-01-15')).toEqual({ from: '2026-12-01', to: '2026-12-15' });
});

it('a change is a percentage, or a plain difference when there was nothing before', () => {
  expect(changeOf(112, 100)).toEqual({ direction: 'up', percent: 12, difference: 12 });
  expect(changeOf(92, 100)).toEqual({ direction: 'down', percent: 8, difference: -8 });
  expect(changeOf(5, 5)).toEqual({ direction: 'same', percent: 0, difference: 0 });
  expect(changeOf(4, 0)).toEqual({ direction: 'up', percent: null, difference: 4 });
  expect(changeOf(0, 0)).toEqual({ direction: 'same', percent: null, difference: 0 });
  expect(changeOf(0, 7)).toEqual({ direction: 'down', percent: 100, difference: -7 });
  expect(changeOf(1001, 1000)).toEqual({ direction: 'up', percent: 0, difference: 1 });
});

it('a change is written short, and spoken in full', () => {
  const plain = (difference: number): string => String(difference);
  expect(changeText(changeOf(112, 100), plain)).toBe('12%');
  expect(changeText(changeOf(4, 0), plain)).toBe('4');
  expect(changeText(changeOf(1001, 1000), plain)).toBe('<1%');
  expect(changeText(changeOf(5, 5), plain)).toBe('Same');
  expect(changeSpoken(changeOf(112, 100), plain)).toBe('12% more than the same days of last month');
  expect(changeSpoken(changeOf(92, 100), plain)).toBe('8% less than the same days of last month');
  expect(changeSpoken(changeOf(4, 0), plain)).toBe('4 more than the same days of last month');
  expect(changeSpoken(changeOf(5, 5), plain)).toBe('the same as the same days of last month');
});
```

- [ ] **Step 2: Run:** `pnpm exec vitest run tests/lib/analytics.test.ts`. Expected: FAIL, the module does not exist.
- [ ] **Step 3: Write `src/lib/analytics.ts`** to the signatures above, on plain dates with `addDays` from `src/lib/dates.ts` (calendar arithmetic in UTC, as that file does; no clock, no time zone). `write` always receives the difference without its sign.
- [ ] **Step 4: Run again.** Expected: PASS, 6 tests.
- [ ] **Step 5: Commit** `src/lib/analytics.ts tests/lib/analytics.test.ts` with `feat: the periods and comparisons Analytics counts by`.

### Task 6: The figures

**Files:**
- Create: `src/server/analytics/service.ts`
- Test: `tests/analytics/work.test.ts`, `tests/analytics/team.test.ts`, `tests/analytics/money.test.ts`

**Interfaces:**
- Consumes: Task 5; `moneyTotals`, `receivedThisMonth` (`src/server/invoices/totals.ts`); `paidByInvoice` (`src/server/invoices/paid.ts`); `assertSignedIn`, `assertAdmin`.
- Produces:

```ts
/** Tasks marked done whose finishing moment falls in the span, by the business's calendar. */
export async function countFinishedTasks(viewer: Viewer, span: Span, timeZone: string): Promise<number>;

export type WorkFigures = {
  finishedThisMonth: number;
  finishedSameDaysLastMonth: number;
  openTasks: number; // every task not done
  overdueTasks: number; // open, with a due date before today
  activeProjects: number;
  finishedByWeek: (Week & { count: number })[]; // twelve, oldest first
  projectsByType: Record<ServiceType, number>; // active projects
  projectsByStage: Record<ServiceType, number[]>; // active projects, five counts by stage position
};
export async function workFigures(viewer: Viewer, today: string, timeZone: string): Promise<WorkFigures>;

export type TeamRow = { id: string; name: string; open: number; overdue: number; finished: number };
/** Active people only, most open work first, then by name. `finished` is within the period. */
export async function teamFigures(viewer: Viewer, today: string, timeZone: string, period: Period): Promise<TeamRow[]>;

export type MoneyFigures = {
  invoicedThisMonth: number;
  invoicedSameDaysLastMonth: number;
  receivedThisMonth: number;
  receivedSameDaysLastMonth: number;
  outstanding: number;
  overdue: number;
  byMonth: { key: string; label: string; invoiced: number; received: number }[]; // oldest first
  topClients: { id: string; name: string; invoiced: number; received: number }[]; // at most five
};
/** Admins only. Amounts in minor units, as everywhere. */
export async function moneyFigures(viewer: Viewer, today: string, period: Period): Promise<MoneyFigures>;
```

Rules the queries follow:
- A task is finished when `status = 'done'`; its day is `(completed_at at time zone <zone>)::date`. A reopened task has no finishing moment and counts as open.
- An invoice counts when `status = 'sent'` (drafts and void never), in the month of `issue_date`, up to today. A payment counts in the month of `payments.date`, by the same rule as `receivedThisMonth` (every payment by its date).
- `outstanding` and `overdue` are taken from `moneyTotals(viewer, {}, today)` and `receivedThisMonth` from `receivedThisMonth(viewer, today)`, so they cannot disagree with Home and Invoices.
- Top clients: sent invoices issued in the period, summed per client, the five largest; beside each, payments dated in the period on that client's invoices. Equal amounts are ordered by name. A client with nothing invoiced in the period is not listed.

- [ ] **Step 1: Write the failing tests.** Each file starts from `resetDb()` and `asViewer` (`tests/helpers`), creates through the services (`createClient`, `createProject`, `setProjectStage`, `setProjectStatus`, `createTask`, `completeTask`, `reopenTask`, `createInvoice`, `markInvoiceSent`, `recordPayment`, `voidInvoice`), and moves a finishing moment with `db.update(tasks).set({ completedAt })`. Use `TODAY = '2026-12-23'` and `ZONE = 'Asia/Dhaka'` (six hours ahead of UTC).

`tests/analytics/work.test.ts`. The world: projects "Site A" (`web_software`, stage 0) and "Site B" (`web_software`, stage 2), "Campaign" (`marketing_design`, stage 4), all active, and "Old server" (`it_support`, on hold). Done tasks with finishing moments A `2026-12-22T18:30:00Z`, B `2026-12-16T10:00:00Z`, C `2026-11-20T10:00:00Z`, D `2026-11-27T10:00:00Z`, E `2026-11-30T18:30:00Z`. Open tasks F (due `2026-12-20`), G (due `2026-12-30`), H (no due date), and R, completed and then reopened.

```ts
it('counts work by the business’s calendar', async () => {
  const figures = await workFigures(admin, TODAY, ZONE);
  // A and E were finished after midnight in Dhaka: the 23rd and the 1st of December.
  expect(figures.finishedThisMonth).toBe(3); // A, B, E
  expect(figures.finishedSameDaysLastMonth).toBe(1); // C; D is after the 23rd
  expect(figures.openTasks).toBe(4); // F, G, H, R
  expect(figures.overdueTasks).toBe(1); // F
  expect(figures.activeProjects).toBe(3);
  expect(figures.finishedByWeek).toHaveLength(12);
  expect(figures.finishedByWeek.at(-1)).toEqual({ from: '2026-12-17', to: '2026-12-23', label: '17 Dec', count: 1 });
  expect(figures.finishedByWeek.map(({ count }) => count).slice(-5)).toEqual([1, 2, 0, 1, 1]); // C | D, E | – | B | A
  expect(figures.projectsByType).toEqual({ web_software: 2, marketing_design: 1, it_support: 0 });
  expect(figures.projectsByStage).toEqual({
    web_software: [1, 0, 1, 0, 0],
    marketing_design: [0, 0, 0, 0, 1],
    it_support: [0, 0, 0, 0, 0],
  });
});

it('a member gets the same work figures, and a signed-out caller none', async () => {
  expect(await workFigures(member, TODAY, ZONE)).toEqual(await workFigures(admin, TODAY, ZONE));
  expect(await countFinishedTasks(member, { from: '2026-12-01', to: '2026-12-23' }, ZONE)).toBe(3);
});

it('an empty business counts to nothing', async () => {
  await resetDb();
  const boss = await asViewer('admin', 'boss@example.test');
  const figures = await workFigures(boss, TODAY, ZONE);
  expect(figures.finishedByWeek.every(({ count }) => count === 0)).toBe(true);
  expect(figures).toMatchObject({ finishedThisMonth: 0, finishedSameDaysLastMonth: 0, openTasks: 0, overdueTasks: 0, activeProjects: 0 });
});
```

`tests/analytics/team.test.ts`. People: boss (admin), staff and other (members). Assign: staff 3 open (one overdue) and 2 finished in December; boss 1 open and 1 finished on `2026-08-10T10:00:00Z`; other 2 open, then `deactivatePerson(admin, other.id)`.

```ts
it('one row for each active person, most open work first', async () => {
  expect(await teamFigures(admin, TODAY, ZONE, 3)).toEqual([
    { id: staff.id, name: staff.name, open: 3, overdue: 1, finished: 2 },
    { id: admin.id, name: admin.name, open: 1, overdue: 0, finished: 0 }, // August is outside three months
  ]);
  expect((await teamFigures(admin, TODAY, ZONE, 6))[1]?.finished).toBe(1);
});

it('a person switched off has no row, and their open tasks still count as work', async () => {
  expect((await teamFigures(member, TODAY, ZONE, 6)).map(({ id }) => id)).not.toContain(other.id);
  expect((await workFigures(admin, TODAY, ZONE)).openTasks).toBe(6);
});
```

`tests/analytics/money.test.ts`. From `moneyWorld()` (`tests/invoices/setup.ts`), with `newDraft` and a local `sent` as in `tests/invoices/totals.test.ts`; a second client "Bright Ltd". Each invoice is 1,500.00. Sent: Acme issued `2026-12-02` due `2026-12-31`, paid 400.00 on `2026-12-03`; Acme issued `2026-11-10` due `2026-11-24`, paid 1,500.00 on `2026-11-20`; Bright issued `2026-11-28` due `2026-12-10`, unpaid; Bright issued `2026-07-15` due `2026-07-30`, paid 1,500.00 on `2026-12-20`. Also a draft, and a sent invoice then voided, both issued in December.

```ts
it('adds up money by month, and agrees with Invoices and Home', async () => {
  const figures = await moneyFigures(admin, TODAY, 3);
  expect(figures.invoicedThisMonth).toBe(150000);
  expect(figures.invoicedSameDaysLastMonth).toBe(150000); // the 10th of November; the 28th is after the 23rd
  expect(figures.receivedThisMonth).toBe(190000); // 400.00 and 1,500.00
  expect(figures.receivedSameDaysLastMonth).toBe(150000);
  expect(figures.byMonth).toEqual([
    { key: '2026-10', label: 'Oct', invoiced: 0, received: 0 },
    { key: '2026-11', label: 'Nov', invoiced: 300000, received: 150000 },
    { key: '2026-12', label: 'Dec', invoiced: 150000, received: 190000 },
  ]);
  const totals = await moneyTotals(admin, {}, TODAY);
  expect(figures.outstanding).toBe(totals.outstanding);
  expect(figures.overdue).toBe(totals.overdue);
  expect(figures.receivedThisMonth).toBe(await receivedThisMonth(admin, TODAY));
});

it('ranks the clients by what was invoiced in the period, with what they paid in it', async () => {
  expect((await moneyFigures(admin, TODAY, 3)).topClients).toEqual([
    { id: acme, name: 'Acme Trading', invoiced: 300000, received: 190000 },
    { id: bright, name: 'Bright Ltd', invoiced: 150000, received: 150000 },
  ]);
  expect((await moneyFigures(admin, TODAY, 6)).topClients[1]).toEqual({ id: bright, name: 'Bright Ltd', invoiced: 300000, received: 150000 });
});

it('money is for admins only', async () => {
  await expect(moneyFigures(member, TODAY, 6)).rejects.toBeInstanceOf(ForbiddenError);
});
```

- [ ] **Step 2: Run:** `pnpm exec vitest run tests/analytics`. Expected: FAIL, the module does not exist.
- [ ] **Step 3: Write `src/server/analytics/service.ts`** to the signatures and rules above: grouped `select`s with drizzle's `sql` in the style of `totals.ts` (a handful of queries per function; never a query per row), zeros filled in from `monthsBack` and `weeksBack`.
- [ ] **Step 4: Run again**, then the neighbours: `pnpm exec vitest run tests/analytics tests/invoices/totals.test.ts tests/tasks`. Expected: PASS, no failures.
- [ ] **Step 5: Commit** the service and the three test files with `feat: the figures behind Analytics`.

### Task 7: Charts, and the up-and-down chip

**Files:**
- Create: `src/components/charts/scale.ts`, `src/components/charts/column-chart.tsx`, `src/components/charts/bar-list.tsx`, `src/components/ui/change-chip.tsx`
- Modify: `src/components/ui/count-link.tsx` (an optional `change`), `src/app/ui-kit/page.tsx` (samples)
- Test: `tests/charts/scale.test.ts`, `e2e/ui-kit.spec.ts`

**Interfaces:**
- Consumes: `Change`, `changeText`, `changeSpoken` (Task 5); the names `chart`, `chart-soft`, `good`, `danger`.
- Produces:

```ts
// scale.ts
/** The top of the scale: the smallest of 1, 2, 2.5 or 5 times a power of ten that is not below `largest`; 1 for nothing. */
export function niceMax(largest: number): number;
/** How tall a bar is, as a percentage of the plot: 0 for nothing, and never under 1.5 for something. */
export function barPercent(value: number, max: number): number;

// column-chart.tsx  (server component)
export type ColumnSeries = { name: string; tone: 'chart' | 'chart-soft' };
export type ColumnGroup = { label: string; values: number[]; texts: string[] }; // one value and its written form per series
type ColumnChartProps = { title: string; note?: string; series: ColumnSeries[]; groups: ColumnGroup[]; axis: (value: number) => string; empty: string };
export function ColumnChart(props: ColumnChartProps): JSX.Element;

// bar-list.tsx  (server component)
export type BarRow = { label: string; value: number; text: string };
export function BarList(props: { title: string; rows: BarRow[]; empty: string }): JSX.Element;

// change-chip.tsx
export function ChangeChip(props: { change: Change; write: (difference: number) => string }): JSX.Element;
// count-link.tsx: CountLink and CountTile take an optional `change?: { change: Change; write: (difference: number) => string }`
```

How they are drawn (the dataviz rules this project follows; all colours by name):
- **ColumnChart:** a `<figure>` whose `<figcaption>` is the title (an `<h3>`) with the note beside it; a legend (a square swatch and a name per series) only when there are two series; the plot is plain boxes, not a drawing: columns at most 24 px wide, 4 px rounded at the top and square on the baseline, 2 px apart inside a group, growing from one baseline; three hairline gridlines in `line` (nothing, half and the top of `niceMax`) with the scale written in `ink-soft` at the left through `axis` (a count's half that is not a whole number gets a line and no figure); a label under each group (at phone width only every third when there are more than eight). Each column has a `title` saying group, series and figure ("Dec · Received 1,900.00"). With one series, the latest column and the tallest carry their figure above them; with two, none do. Under the plot a `<details>` "Show the figures" holds a real `<table>` (caption: the title; a row per group; a column per series). The plot itself is `aria-hidden`; the table is what a screen reader meets. When every value is 0 the plot is replaced by `empty` in a paragraph.
- **BarList:** a title and one row per entry in the order given: label, an 8 px fully rounded track in `brand-soft` with its fill in `chart` (`barPercent` of the largest value), and the figure at the right in `ink`. All rows 0: `empty`.
- **ChangeChip:** a small pill: `ArrowUpRight` on `bg-good/12 text-good` for up, `ArrowDownRight` on `bg-danger/10 text-danger` for down, `Minus` on the neutral badge colours for the same; the icon is `aria-hidden`; the visible text is `changeText`, followed by `changeSpoken` in a `sr-only` span. In `CountLink` and `CountTile` it sits on the figure's line, at the right.
- No pointer or script layer: the design rules it out (spec, section 10, item 7). The native `title` is the whole of hover.

- [ ] **Step 1: Write the failing tests.**

`tests/charts/scale.test.ts`:

```ts
it('the scale ends on a round number at or above the largest bar', () => {
  expect([0, 1, 3, 7, 12, 19, 21, 480, 840000, 1234567800].map(niceMax)).toEqual([1, 1, 5, 10, 20, 20, 25, 500, 1000000, 2000000000]);
});

it('a bar is as tall as its share of the scale, and something is never drawn as nothing', () => {
  expect(barPercent(0, 20)).toBe(0);
  expect(barPercent(5, 20)).toBe(25);
  expect(barPercent(20, 20)).toBe(100);
  expect(barPercent(1, 1000)).toBe(1.5);
});
```

`e2e/ui-kit.spec.ts`, a new test "the chart pieces show their figures without a pointer": on `/ui-kit`, the sample chart "Invoiced and received" has a legend naming both series; opening "Show the figures" shows a table with a row "Dec" holding both sample figures; a sample chart with nothing in it reads "Nothing in this period yet."; a tile "Received this month" shows a chip whose text is "8%" and whose full name includes "8% less than the same days of last month".

- [ ] **Step 2: Run:** `pnpm exec vitest run tests/charts` and `pnpm e2e e2e/ui-kit.spec.ts -g "chart pieces"`. Expected: both FAIL (no module; no samples).
- [ ] **Step 3: Check the two chart blues with the dataviz skill's validator**, on the final `card` colours from Task 4:

Run: `node <dataviz skill>/scripts/validate_palette.js "<chart-soft>,<chart>" --mode light --ordinal` and `node <dataviz skill>/scripts/validate_palette.js "<chart-soft>,<chart>" --mode dark --surface "<night card>" --ordinal`
Expected: `ALL CHECKS PASS` twice. (The table's starting pairs pass on `#ffffff` and `#18233a`.) If one fails, re-step `chart-soft` and keep `tests/shell/colours.test.ts` green.

- [ ] **Step 4: Build the four pieces and the samples** on `/ui-kit`: a two-series chart of six months, a one-series chart of twelve weeks, an empty chart, a bar list, and tiles with an up chip, a down chip and a "Same" chip.
- [ ] **Step 5: Run the checks:** `pnpm lint && pnpm typecheck && pnpm exec vitest run tests/charts tests/shell && pnpm e2e e2e/ui-kit.spec.ts && pnpm e2e e2e/night-mode.spec.ts -g "shared pieces"`. Expected: exit 0, no failed and no flaky test (the shared-pieces sweep now measures the chart samples in both looks).
- [ ] **Step 6: Commit** by path with `feat: bar charts and the up-and-down chip`.

### Task 8: The Analytics screen

**Files:**
- Create: `src/app/(app)/analytics/page.tsx`, `src/app/(app)/analytics/loading.tsx`
- Modify: `src/components/shell/menu.ts` (the entry), `src/components/ui/tabs.tsx` (an optional `label`, default `'Sections'`)
- Test: `tests/shell/menu.test.ts`, `e2e/analytics.spec.ts`, `e2e/night-mode.spec.ts` (one more screen)

**Interfaces:**
- Consumes: Tasks 5 to 7; `requireViewer`, `canSeeMoney`, `businessToday`, `businessTimeZone`, `getSettings` and `formatAmount` as `homeMoney` in `src/app/(app)/home/page.tsx` uses them; `Panel`, `Card`, `Tabs`, `CountTile`.
- Produces: the page at `/analytics`, reading `?months=`; the menu entry `{ id: 'analytics', label: 'Analytics', href: '/analytics', icon: ChartColumn }` as the third item of the `main` section, for everyone.

What the page shows, top to bottom, inside `Panel tone="wash"`:
1. `<h1>Analytics</h1>` and, in one row above everything, the period as `Tabs` labelled "Period": "3 months", "6 months", "12 months", linking to `/analytics?months=3|6|12`.
2. **Money**, only when `canSeeMoney(viewer)`: `<section aria-label="Money">` with four tiles ("Invoiced this month" and "Received this month" with chips; "Outstanding"; "Overdue" in `danger`, no chip), the chart "Invoiced and received" (series "Invoiced" in `chart-soft`, "Received" in `chart`; a group per month), and "Top clients" as a table: client (a link to the client), Invoiced, Received; "No invoices in this period yet." when empty.
3. **Work**: `<section aria-label="Work">` with four tiles ("Tasks finished this month" with chip, "Open tasks", "Overdue tasks", "Active projects"), the chart "Tasks finished per week" with the note "last 12 weeks", the list "Active projects by kind of work" (the three kinds by their labels), and "Active projects by stage": one small list for each kind of work that has an active project, titled with the kind, its five stages in order.
4. **Team**: `<section aria-label="Team">`, a table: person, Open (with a bar against the largest), Overdue, Finished (in the period).

- [ ] **Step 1: Write the failing tests.**

`tests/shell/menu.test.ts`: in the test that expects `main.items.at(-1)?.label` to be `'My Work'`, expect `main.items.map(({ label }) => label)` to equal `['Home', 'My Work', 'Analytics']` for both roles, and the entry's `href` to be `'/analytics'`.

`e2e/analytics.spec.ts` (both sizes). `beforeEach(reseed)`. A helper `business()` seeds, through `e2e/helpers.ts` and the services as `e2e/money-on-pages.spec.ts` does: client "Acme Trading" with project "Website"; three tasks for the admin, two of them completed with `completeTask`, the third due yesterday; a sent invoice of 1,500.00 issued today and due in 30 days with 400.00 paid today.

```ts
test('an admin sees money, work and team', async ({ page }, testInfo) => {
  await business();
  await signIn(page, 'admin');
  await openMenuIfPhone(page, testInfo.project.name);
  await page.getByRole('link', { name: 'Analytics', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Analytics' })).toBeVisible();

  const money = page.getByRole('region', { name: 'Money' });
  await expect(money.getByText('Invoiced this month')).toBeVisible();
  await expect(money.getByText('1,500.00').first()).toBeVisible();
  await expect(money.getByText('1,100.00').first()).toBeVisible(); // outstanding
  await expect(money.getByRole('link', { name: 'Acme Trading' })).toBeVisible();

  const work = page.getByRole('region', { name: 'Work' });
  await expect(work.getByText('2 more than the same days of last month')).toBeAttached();
  await work.getByText('Show the figures').first().click();
  await expect(work.getByRole('table', { name: 'Tasks finished per week' })).toBeVisible();

  await expect(page.getByRole('region', { name: 'Team' }).getByRole('row', { name: new RegExp(PEOPLE.admin.name) })).toBeVisible();
});

test('the period is in the address, and anything odd means six months', async ({ page }) => {
  await business();
  await signIn(page, 'admin');
  await page.goto('/analytics');
  const period = page.getByRole('navigation', { name: 'Period' });
  await expect(period.getByRole('link', { name: '6 months' })).toHaveAttribute('aria-current', 'page');
  await period.getByRole('link', { name: '12 months' }).click();
  await expect(page).toHaveURL(/\/analytics\?months=12$/);
  await expect(period.getByRole('link', { name: '12 months' })).toHaveAttribute('aria-current', 'page');
  for (const odd of ['abc', '99', '3&months=12']) {
    await page.goto(`/analytics?months=${odd}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Analytics' })).toBeVisible();
  }
  await page.goto('/analytics?months=abc');
  await expect(period.getByRole('link', { name: '6 months' })).toHaveAttribute('aria-current', 'page');
});

test('a member gets work and team, and no money by any route', async ({ page }) => {
  await business();
  await signIn(page, 'member');
  await page.goto('/analytics?months=12');
  await expect(page.getByRole('region', { name: 'Work' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Team' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Money' })).toHaveCount(0);
  const sent = await page.content(); // what the page drew and what it carried to draw from
  for (const amount of ['1,500.00', '400.00', '1,100.00']) expect(sent).not.toContain(amount);
  expect(sent).not.toContain('Invoiced');
});

test('says so when there is nothing yet', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/analytics');
  await expect(page.getByText('No invoices in this period yet.')).toBeVisible();
  await expect(page.getByText('No tasks finished in these weeks yet.')).toBeVisible();
});

test('fits a phone with twelve months, large amounts and a long name', async ({ page }) => {
  // A client with a 60-letter name and a sent invoice of 12,345,678.00.
  await bigBusiness();
  await signIn(page, 'admin');
  await page.goto('/analytics?months=12');
  await expect(page.getByText('12,345,678.00').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
```

In `e2e/night-mode.spec.ts` add to `SCREENS`: `{ name: 'Analytics', path: () => '/analytics', shows: 'Tasks finished per week' }`.

- [ ] **Step 2: Run:** `pnpm exec vitest run tests/shell/menu.test.ts` and `pnpm e2e e2e/analytics.spec.ts`. Expected: FAIL (no entry; the page is not found).
- [ ] **Step 3: Read the Next.js guides** for pages, `searchParams` and `loading` under `node_modules/next/dist/docs/`, and `src/app/(app)/search/page.tsx`.
- [ ] **Step 4: Build the page and the entry.** `loading.tsx` re-exports `PageLoading` as Home's does. The page: `requireViewer()`, `periodOf(first((await searchParams).months))`, then in one `Promise.all` the work figures, the team figures and, only for `canSeeMoney(viewer)`, the money figures with the currency. Amounts are written with `formatAmount`; the chart's axis writes whole units without the minor part. Nothing about money is computed, named or passed for a member.
- [ ] **Step 5: Run the checks:** `pnpm lint && pnpm typecheck && pnpm exec vitest run tests/shell tests/analytics && pnpm e2e e2e/analytics.spec.ts e2e/shell.spec.ts && pnpm e2e e2e/night-mode.spec.ts -g "Analytics is readable"`. Expected: exit 0, no failed and no flaky test. If `PageProps<'/analytics'>` is unknown to the type checker, generate the route types the way `pnpm typecheck` in `package.json` does.
- [ ] **Step 6: Commit** by path with `feat: Analytics: money for admins, work and team for everyone`.

### Task 9: Home shows how the month is going

**Files:**
- Modify: `src/app/(app)/home/page.tsx`
- Test: `e2e/home.spec.ts`

**Interfaces:**
- Consumes: `countFinishedTasks` (Task 6), `thisMonthSoFar`, `sameDaysLastMonth`, `changeOf` (Task 5), `CountLink` with `change` (Task 7), `moneyFigures` is **not** used here: Home's received chip compares `receivedThisMonth(viewer, today)` with the payments of `sameDaysLastMonth(today)`, which needs one small addition to `src/server/invoices/totals.ts`: `export async function receivedIn(viewer: Viewer, span: Span): Promise<number>` (admins only; `receivedThisMonth` becomes a call to it).

- [ ] **Step 1: Write the failing tests** in `e2e/home.spec.ts` (both sizes): with two tasks completed today, everyone's Home shows a link "Tasks finished this month 2" to `/analytics` carrying "2 more than the same days of last month"; an admin's Money card shows "Received this month" with a chip after a payment today; a member's Home has no chip about money and no amount (`page.content()` holds neither `400.00` nor `Received`); Home has a link "Open Analytics". In `tests/invoices/totals.test.ts`, inside its first test and after its payments are recorded: `receivedIn(admin, { from: '2026-11-01', to: '2026-11-30' })` is `40000` (the 400.00 paid on 30 November), and for a member it is refused with `ForbiddenError`.
- [ ] **Step 2: Run** both. Expected: FAIL (no such link; no such function).
- [ ] **Step 3: Add `receivedIn`, the tile and the chips.** The tile sits in a card "This month" beside "My day"'s neighbours, for everyone; the link "Open Analytics" follows Home's existing "Open My Work" link in form.
- [ ] **Step 4: Run:** `pnpm lint && pnpm typecheck && pnpm exec vitest run tests/invoices/totals.test.ts && pnpm e2e e2e/home.spec.ts e2e/money-on-pages.spec.ts`. Expected: exit 0, no failed and no flaky test.
- [ ] **Step 5: Commit** by path with `feat: Home shows the month against the last one`.

### Task 10: The guides, and pictures for the owner

**Files:**
- Modify: `README.md`, `docs/owner-guide.md`, `docs/superpowers/specs/2026-12-20-rapid-tech-crm-design.md` (pointer lines to this design, as night mode has)

- [ ] **Step 1: README:** a line for Analytics under what the CRM does, and the look described as the Rapid Tech colours.
- [ ] **Step 2: Owner's guide:** a section "Analytics" (where it is, the three parts, who sees Money, how "this month" is compared, that weeks are counted back from today); in "Night mode", say the choice is kept per browser, and that clearing the site's saved data for the CRM returns that browser to following the device.
- [ ] **Step 3: Pictures:** Home and Analytics as an admin and as a member, in both looks, at both sizes, into the shared notes folder under `brand-look-shots/` (throwaway spec, not committed). Read each one.
- [ ] **Step 4: Commit** the three documents with `docs: the Rapid Tech look and Analytics in the README and the owner's guide`.

## Closing checks

Run: `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e && NEXT_DIST_DIR=.next/check pnpm build`
Expected: exit 0; no failed and no flaky test.

Then, from the pictures of Task 4 and Task 10, confirm against the spec: lime and teal nowhere; one strong blue; selected things pale blue; the main button blue with readable lettering in both looks; a member's Analytics has no Money part.
