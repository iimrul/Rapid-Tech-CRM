# Night Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every screen of the CRM has a dark version, chosen by the device until a person uses the "Night mode" switch in their account menu.

**Architecture:** The named colours in `src/app/globals.css` get a second list under `[data-theme='dark']`. An inline script in the page's head sets `data-theme` on `<html>` before anything is drawn, from `localStorage.theme` or else the device. A small client component keeps the attribute right afterwards, and the account menu's item writes the choice.

**Tech Stack:** Next.js 16.5 (App Router, `cacheComponents`), React 19, Tailwind 4 (`@theme`), vitest, Playwright (desktop 1440×900 and Pixel 7).

**Spec:** `docs/superpowers/specs/2026-12-23-night-mode-design.md`

## Global Constraints

- Read `node_modules/next/dist/docs/app/guides/preventing-flash-before-hydration.md` (Themes, Extracting a reusable component, Re-applying attributes in development) before Task 2.
- The root layout must not read cookies or headers.
- `data-theme` is `light` or `dark`, on `<html>`. The saved choice is `localStorage.theme`, the same two words; anything else counts as nothing saved.
- No component names a fixed white or black. The one exception is the logo preview on white in `src/app/(app)/settings/logo-card.tsx`.
- Text on its background keeps a contrast of at least 4.5 to 1 (3 to 1 for text of 24 px, or 18.66 px bold, and larger) in both looks.
- No change to the database, to invoice PDFs or to emails. No change to the day colours.
- Menu labels, exactly: `Night mode` (shown while the CRM is light) and `Day mode` (shown while it is dark).
- Browser tests: never open a menu as the very first action after a load without `openAndChoose` from `e2e/helpers.ts`.
- This folder is shared: stay on its branch (`phase-6`), commit only green states, `git add` by path, never push.

## Review Focus

1. The browser refuses `localStorage` (private mode, storage switched off): the switch must still turn this page dark, with no error. Test in Task 3.
2. Two tabs of the CRM open: switching in one changes the other. Test in Task 3.
3. A saved value that is neither word (`blue`, empty): the device decides. Test in Task 2.
4. The device changes look while the CRM is open: it follows, unless the switch was used. Test in Task 3.
5. Dialogs and menus are drawn outside the page's own tree: they must be dark too. Covered by the sweep in Task 4 (an open dialog and an open menu on `/ui-kit`).

---

### Task 1: The colours

**Files:**
- Modify: `src/app/globals.css`
- Modify: every file `grep -rnE "\b(text|bg)-(white|black)" src` lists (about 20), plus the lime fills (`side-menu.tsx`, `badge.tsx`, `card.tsx`, `list-card.tsx`, `task-row.tsx`, `pill-button.tsx`, `empty-state.tsx`, `src/app/error.tsx`), `avatar.tsx`, the three dim layers (`dialog.tsx`, `confirm-dialog.tsx`, `app-shell.tsx`), `src/app/(auth)/layout.tsx` and `brand.tsx`
- Test: `tests/shell/colours.test.ts`

**Interfaces:**
- Produces: colour names `on-solid`, `scrim`, `brand-panel` (usable as `text-on-solid`, `bg-scrim/30`, `bg-brand-panel`); the class `on-light`; the variant `dark:` (`@custom-variant dark (&:where([data-theme='dark'], [data-theme='dark'] *))`).

- [ ] **Step 1: Write `tests/shell/colours.test.ts`**, reading `src/app/globals.css` as text. Tests:
  - `the night list names every colour the day list names`: the `--color-*` names inside `@theme { }` equal those inside `[data-theme='dark'] { }`.
  - `the on-light class puts the day colours back`: every `--color-*` in `.on-light { }` has the `@theme` value, and it lists at least `ink`, `ink-soft`, `line`, `card`, `panel`, `danger`, `teal`, `teal-deep`, `on-solid`.
  - `text is readable by day and by night`: for each look, WCAG contrast ≥ 4.5 for `ink` on `page`, `panel`, `card`, `wash-lime`, `wash-cream`, `wash-pink`; `ink-soft` on `panel`, `card`, `wash-lime`, `wash-cream`, `wash-pink`; `danger` on `card`; `teal-deep` on `card`; `on-solid` on `ink`, `teal-deep`, `danger`; and the day `ink` and `ink-soft` on that look's `lime`.
  - `no screen names a fixed white or black`: no `src/**/*.{ts,tsx}` line matches `\b(bg|text|border|ring|outline|fill|stroke|from|to|via|divide|placeholder|decoration|accent|caret)-(white|black)\b`, except in `src/app/(app)/settings/logo-card.tsx`.
  - `what sits on lime or on an avatar keeps the day colours`: every `src/**/*.tsx` line with `\bbg-lime\b` also has `on-light`, and so does the class list in `src/components/ui/avatar.tsx`.
  - `the dim layer behind a dialog is the scrim, not the text colour`: `dialog.tsx`, `confirm-dialog.tsx` and `app-shell.tsx` contain `bg-scrim/` and no `Overlay` line contains `bg-ink/`.
- [ ] **Step 2: Run** `pnpm exec vitest run tests/shell/colours.test.ts`. Expected: FAIL (no `[data-theme='dark']` list; fixed whites found).
- [ ] **Step 3: `globals.css`.** Add to `@theme`: `--color-on-solid: #ffffff; --color-scrim: #141414; --color-brand-panel: #141414;`. Add the variant above. Add `.on-light` with the day values. Add the night list and `color-scheme`:

  ```css
  [data-theme='dark'] {
    color-scheme: dark;
    --color-page: #0e0e10;
    --color-panel: #18181b;
    --color-card: #232327;
    --color-ink: #f2f2f3;
    --color-ink-soft: #a6a6b0;
    --color-line: #37373d;
    --color-lime: #e6f86c;
    --color-teal: #3cb5a5;
    --color-teal-deep: #63d6c6;
    --color-danger: #f08a8a;
    --color-wash-lime: #2b3114;
    --color-wash-cream: #1e1c18;
    --color-wash-pink: #33191e;
    --color-on-solid: #141414;
    --color-scrim: #000000;
    --color-brand-panel: #141414;
  }
  ```
  `.on-light` is a plain class: a colour declared on an element itself always beats one inherited from `<html>`, so it needs no stronger selector. Values may be tuned in Task 4; the contrast test is the limit.
- [ ] **Step 4: Components.** `bg-white` and `bg-white/NN` → `bg-card` and `bg-card/NN`; `text-white` → `text-on-solid`; the two switch knobs (`profile-forms.tsx`, `task-list.tsx`) → `bg-on-solid`; overlays `bg-ink/30|40` → `bg-scrim/30|40`; add `on-light` beside every `bg-lime` and to the avatar; the sign-in logo panel `bg-ink` → `bg-brand-panel`, with `dark:ring-1 dark:ring-line`; `BrandMark` gets `dark:rounded-md dark:bg-[#ececee] dark:p-0.5`. `logo-card.tsx` keeps `bg-white`, with a comment saying why.
- [ ] **Step 5: Run** `pnpm exec vitest run tests/shell/colours.test.ts` → PASS; `pnpm lint && pnpm typecheck` → exit 0.
- [ ] **Step 6: Commit** `feat: the colours for night mode`.

### Task 2: The look is set before the page is drawn

**Files:**
- Create: `src/lib/theme.ts`, `src/components/shell/inline-script.tsx`, `src/components/shell/theme.tsx`
- Modify: `src/app/layout.tsx`
- Test: `tests/lib/theme.test.ts`, `e2e/night-mode.spec.ts`

**Interfaces:**
- Produces, from `src/lib/theme.ts`: `type Theme = 'light' | 'dark'`; `const THEME_KEY = 'theme'`; `pickTheme(saved: string | null, deviceIsDark: boolean): Theme`; `const THEME_SCRIPT: string`.
- Produces, from `src/components/shell/theme.tsx` (`'use client'`): `ThemeKeeper(): null`; `useTheme(): { theme: Theme; toggle: () => void }` (used by Task 3).
- Produces: `InlineScript({ html }: { html: string })`, as the guide writes it.

- [ ] **Step 1: `tests/lib/theme.test.ts`.**
  - `pickTheme`: `('dark', false)` → `dark`; `('light', true)` → `light`; `(null, true)` → `dark`; `(null, false)` → `light`; `('blue', true)` → `dark`; `('', false)` → `light`.
  - `THEME_SCRIPT`, run with `new Function('localStorage', 'matchMedia', 'document', THEME_SCRIPT)` and fakes: for the six cases above the attribute set on `document.documentElement` equals `pickTheme`'s answer; when `localStorage.getItem` throws, the device decides and nothing is thrown; when `matchMedia` throws, the answer is `light`.
- [ ] **Step 2: Run** `pnpm exec vitest run tests/lib/theme.test.ts`. Expected: FAIL (`@/lib/theme` not found).
- [ ] **Step 3: Write `src/lib/theme.ts`.** → run → PASS.
- [ ] **Step 4: `e2e/night-mode.spec.ts`**, first tests (each at both sizes; `reseed()` in `beforeEach`):
  - `a device set to dark gets night mode before the app's own code has run`: `colorScheme: 'dark'`; `page.route('**/_next/static/**/*.js', abort)`; `goto('/sign-in')`; `html` has `data-theme="dark"`; `body`'s computed background is `rgb(14, 14, 16)`.
  - `a device set to light keeps the day look`: `data-theme="light"`, body `rgb(227, 227, 229)`.
  - `a saved choice wins over the device, on the very first draw`: `addInitScript` saving `theme=light`, device dark, scripts blocked → `light`.
- [ ] **Step 5: Run** `pnpm e2e e2e/night-mode.spec.ts --project=desktop`. Expected: FAIL (`data-theme` missing).
- [ ] **Step 6: Layout and keeper.** `layout.tsx`: `<html lang="en" data-theme="light" suppressHydrationWarning …>`, a `<head>` holding `<InlineScript html={THEME_SCRIPT} />`, and `<ThemeKeeper />` in the body. `ThemeKeeper`: a `useLayoutEffect` that applies `pickTheme(saved, device)` to `<html>`, and applies it again on the device's `change` event and on the window's `storage` event; cleans both up.
- [ ] **Step 7: Run** the spec at both sizes → PASS. `pnpm lint && pnpm typecheck` → 0.
- [ ] **Step 8: Commit** `feat: the page is drawn in the device's look, or the saved one`.

### Task 3: The switch

**Files:**
- Modify: `src/components/shell/top-bar.tsx`, `src/components/shell/theme.tsx`
- Test: `e2e/night-mode.spec.ts`

**Interfaces:**
- Consumes: `useTheme()` and `THEME_KEY` from Task 2.

- [ ] **Step 1: Add to `e2e/night-mode.spec.ts`:**
  - `the account menu switches to night mode and back, and the device remembers`: sign in (light) → `openAndChoose(avatar button, menuitem 'Night mode')` → `data-theme="dark"` → `reload()` → still dark → menu offers `Day mode` and no `Night mode` → choose it → light → reload → light.
  - `the switch wins over the device`: device dark → choose `Day mode` → reload → light.
  - `the CRM follows the device while it is open, until the switch is used`: light → `page.emulateMedia({ colorScheme: 'dark' })` → dark; choose `Day mode` → light; `emulateMedia` dark again → still light.
  - `a second tab changes with the first`: two pages in one context; switch in the first → the second becomes dark.
  - `the switch works when the browser refuses to save`: `addInitScript` making `Storage.prototype.setItem` throw → choose `Night mode` → dark, and no `pageerror`.
  - `the sign-in screen is dark too, and the logo's panel stays dark`: choose `Night mode`, sign out → `/sign-in` dark; the `h1` panel's background is `rgb(20, 20, 20)`.
- [ ] **Step 2: Run** at desktop. Expected: FAIL (no menu item `Night mode`).
- [ ] **Step 3: Implement.** `useTheme` with `useSyncExternalStore`: subscribe with a `MutationObserver` on `<html>`'s `data-theme`; server snapshot `light`. `toggle` saves the other look under `THEME_KEY` inside `try/catch` and sets the attribute. The account menu becomes `Profile`, the switch, `Sign out`.
- [ ] **Step 4: Run** the spec at both sizes → PASS. `pnpm lint && pnpm typecheck` → 0.
- [ ] **Step 5: Commit** `feat: Night mode in the account menu`.

### Task 4: Every screen is readable at night

**Files:**
- Create: `e2e/contrast.ts`
- Modify: `e2e/night-mode.spec.ts`, and whatever colours or components the sweep and the screenshots show to be wrong
- Test: `e2e/night-mode.spec.ts`

**Interfaces:**
- Produces: `unreadableText(page: Page): Promise<{ text: string; color: string; on: string; ratio: number; where: string }[]>` in `e2e/contrast.ts`.

- [ ] **Step 1: `unreadableText`.** In the page: for every visible element with its own text (skip `option`, `script`, `style`, anything whose own or inherited opacity is below 1), take its colour and the background under it: ancestors' `background-color`, composited from the first opaque one; a `linear-gradient` counts as each of its stops, worst case. Colours are read through a 1×1 canvas, since Tailwind's mixed colours compute to `oklab(…)`. Return those below 4.5 (3 for large text).
- [ ] **Step 2: Add** `night mode: <page> is readable`, one test per page, device dark, signed in as the admin with a seeded client, project, task and lead: `/home`, `/my-work`, `/leads`, `/clients`, the seeded client, `/projects`, the seeded project, `/tasks`, `/invoices`, `/team`, `/settings`, `/profile`, `/notifications`, `/search?q=Acme`, `/sign-in` (signed out), and `/ui-kit` with a dialog open and then a menu open. Each expects `unreadableText(page)` to equal `[]`.
- [ ] **Step 3: Run** at both sizes. Fix what fails in the colours or the component, never in the test's threshold. Then run the same list with the device light, once, without keeping it as a test unless it passes as it stands: a day failure is the old look's, and is reported, not changed.
- [ ] **Step 4: Look.** Save night screenshots of Home, a client, a project, Tasks, an invoice, the sign-in screen and the phone menu at both sizes; look at each; adjust the night values where a layer, a border or the mark reads badly. Re-run Task 1's colour test and this sweep.
- [ ] **Step 5: Commit** `test: every screen is readable in night mode`.

### Task 5: The guides, and the whole check

**Files:**
- Modify: `README.md`, `docs/owner-guide.md`, `docs/superpowers/specs/2026-12-20-rapid-tech-crm-design.md` (the three lines the night-mode design replaces point to it)

- [ ] **Step 1:** README, under "Good to know": what night mode is, where the switch is, that the choice is per device, and that colours live in `src/app/globals.css`. Owner's guide: two lines under "Signing in" or a section of its own.
- [ ] **Step 2: Run** `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e && NEXT_DIST_DIR=.next/check pnpm build`. Expected: exit 0, no failed and no flaky test.
- [ ] **Step 3: Commit** `docs: night mode in the README and the owner's guide`.
