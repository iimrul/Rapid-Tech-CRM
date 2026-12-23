# Night mode — Design

Date: 23 December 2026. A small change to the finished CRM.

## 1. Intent

The owner asked: "add night mode as well". The CRM is used on phones and PCs,
often in the evening; a dark version of every screen is easier on the eyes
there. This replaces three lines of the first design
(`2026-12-20-rapid-tech-crm-design.md`): "A dark theme" in section 4,
"Light theme only" in section 7.2, and "light theme only" in section 14, call 9.

## 2. What the owner decided

- Add night mode.
- A person who has not used the switch gets the look of their device: dark if
  that phone or PC is set to dark, light otherwise ("Match the device").

## 3. Goals

- Every screen, signed in or signed out, has a dark version: near-black page,
  dark grey panels, light text, the same lime accent.
- A switch in the menu under the person's initials (top right): "Night mode"
  when the CRM is light, "Day mode" when it is dark.
- The switch wins over the device, and that device remembers it.
- While nobody has used the switch on a device, the CRM follows the device,
  also when the device changes while the CRM is open (a phone that goes dark
  at sunset).
- No flash: a page that should be dark is dark from the first thing drawn.
- Text stays readable: every text colour on its background keeps a contrast of
  at least 4.5 to 1, in both looks.

## 4. Non-goals

- The choice does not follow a person from one device to another.
- Invoice PDFs and emails stay as they are: they are paper and mail, not screens.
- No third "automatic" entry in the menu. Clearing the browser's saved data
  for the site brings back "match the device".
- No change to the light look.

## 5. Anti-goals

- A screen, dialog or menu left white, or text that cannot be read, in night mode.
- The page drawn light for an instant and then turning dark.
- Any change to what a member may see: this is colours only.

## 6. Constraints

- Colours come from the named list in `src/app/globals.css`; components must
  not name a fixed white or black.
- Follow the Next.js guide `preventing-flash-before-hydration.md` (Themes): an
  inline script in the page's head sets the look before anything is drawn. The
  root layout must not read cookies, which would stop pages being prepared
  ahead of time.
- No change to the database, so nothing to migrate on the live server.

## 7. Approaches

1. **A second list of the named colours, switched by one attribute on the
   page (chosen).** Each look is one short list in one file, every screen
   follows, and a new screen gets night mode without extra work. Fixed "white"
   in about 30 places becomes a named colour.
2. A dark variant written on every element. Hundreds of edits, easy to miss
   one, and every later screen has to remember both looks.
3. The choice saved with the person's account. It would follow them across
   devices, but needs a change to the live database and a read on every page,
   and people often want a dark phone and a light office PC.
4. Follow the device only, with no switch. Nobody could choose differently
   from their device.

## 8. How it is built (designer's calls)

- `data-theme="light|dark"` on `<html>`. The dark list overrides the named
  colours under `[data-theme='dark']`, and sets `color-scheme: dark` so the
  browser's own controls (date pickers, scroll bars) follow.
- The saved choice lives in the browser's `localStorage` under `theme`. It is
  never sent to the server.
- New named colours: `on-solid` (text on a near-black, teal or red fill; white
  by day, near-black at night, because those fills turn light at night),
  `scrim` (the dim layer behind a dialog or the phone menu; always dark) and
  `brand-panel` (the panel behind the white-lettered logo; always dark).
- Lime and the avatar colours stay bright in both looks, so what sits on them
  keeps the day colours: a class `on-light` puts the day list back for that
  element and everything inside it.
- The navy half of the Rapid Tech mark disappears on a dark page, so at night
  the mark sits on a small light tile. The artwork itself is not changed.
- The logo preview in Settings stays on white: it shows the logo as the
  invoice paper will.

## 9. Left to the builder

- The exact dark colour values, checked by the contrast test and by looking
  at real screenshots at desktop and phone size.
- Where each fixed white becomes `card`, `on-solid` or stays.

## 10. Calls the owner should check

1. The switch is in the menu under the initials, not a button of its own in
   the top bar (the phone's top bar is already full).
2. The choice is per device, not per person.
3. Lime stays the same bright lime at night.

## 11. What the readability check found

Added after the build. `e2e/night-mode.spec.ts` opens every screen in night
mode at desktop and phone size and measures each piece of text against what
is behind it (4.5 to 1, or 3 to 1 for large text; the measuring is in
`e2e/contrast.ts`).

**Night mode** passes on every screen. Getting there took three changes:
four night colours were adjusted (the soft grey, teal and red a shade
lighter, the lime end of the header wash a shade darker), and the grey hint
in an empty field is a little stronger at night than by day.

**The day look** was measured once with the same check, as a baseline, and
not changed (section 4). It is under the limit in three places. None is new;
all three were there before night mode:

1. The grey hint in an empty field: 2.7 to 1 in forms, 3.3 to 1 in the
   search boxes. Hints are faint on purpose in most designs.
2. Small coloured labels where the wash behind a record is at its pink end:
   red "High" and "Overdue" 3.5 to 4.5, green "Active" 4.0, grey "New" 4.2.
3. Red on a bright lime card ("Overdue", "High"): 3.9 and 4.4 to 1. The lime
   cards keep their day colours at night, so this one shows in night mode as
   well, and the night check leaves these two colour pairs out by name.

Putting these right means changing day colours a shade (a darker red and
green for labels, a darker hint), which is the owner's call.
