# Phases 3 to 5: the decisions I made, and what was left for later

While building Phases 3 (Sales), 4 (Money) and 5 (Working together), many small questions came up that the design did not answer. I settled each one and wrote it down here as: **what was decided** — why — what it costs if it turns out wrong. Nothing here needs an answer. Read it when you have time, and say if any of them should go the other way.

At the end of each phase a separate reviewer checked all of that phase's work. What it found was either fixed (with a test proving the fix) or, when small, left for later: those are the first list below.

## Small things left for later

### Phase 3: Sales

- a stale-page or concurrent win of a lead already won answers success with the first winner's client and says nothing about the later person's choice (service.ts:346-347, win-dialog.tsx:48-52).
- a crafted owner or stage value gives a page message (or "Please check the highlighted fields." with nothing highlighted, for an empty-path ZodError) instead of a message under the field; only crafted requests reach it.
- no way to correct a lead won into the wrong existing client, and the client picker is a select rather than a search (spec 7.5 "search for and pick") — a question for the owner.
- a rare deadlock between deleting a client and changing a lead linked to it ends in "Something went wrong. Please try again."; the data stays consistent.
- markLeadLostAction reads the form before requireViewer and outside runAction, so a crafted non-form argument gives a logged 500 rather than a refusal.
- LeadList fetches every lead only to choose its empty message, and taskChoices loads every won and lost lead.
- clientStatus, createdByName and updatedAt of a lead are sent to the browser but never shown.
- wording — a Won lead whose client was deleted gives no hint to reopen it first; README says the re-win happens "without asking" though there is a confirmation; mixed timelines don't say a line is about a lead.
- no browser test for review focus 3 on screen (a Won lead without a client, reopened, then Won asks new or existing again); the service is tested.

### Phase 4: Money

- a sent invoice can total 0.00 (100 % discount, or edited down to nothing) and then shows Sent forever, never Paid.
- a void invoice shows Paid and Balance due on its page and in its PDF.

### Phase 5: Working together

- the daily job reads the due tasks, then inserts reminders in a separate step; a task deleted in between makes that day's whole run fail (no reminders, no emails) until it is run again.
- an upload whose transaction fails after its bytes were written, or whose write stops partway (a full disk), leaves bytes on disk with no file row.
- deleting a project or lead while someone comments on, or attaches a file to, one of its tasks can deadlock; PostgreSQL cancels one and that person sees "Something went wrong" (the same pattern already existed between completing a task and deleting its project).
- no browser test uploads a 10–25 MB file through the running server (the route that gets around the proxy's 10 MB limit); the compiled matcher excludes /files/upload today.
- listComments and listFiles lock the record (FOR SHARE) on every page render just to check it exists; a plain check would do, and pages would stop waiting behind task edits.
- smtpSender has no test pinning requireTLS when a user name is set.
- the file-name cleaner misses U+061C, U+200B–U+200D, U+2060 and U+FEFF; a malformed Origin header on an upload gives 500 instead of 403.

## Fixed after the reviews

Each code fix came with a test that failed before it and passes after it.

### Phase 3: Sales

- Deleting a client keeps the history of a lead won into it (commit 01846d5).

### Phase 4: Money

- Deleting or moving a project keeps its invoices' history true (commit d0d7738).
- The invoice page waits for unsaved changes, and PDFs never print wrong letters (commit dffce26).
- A logo over 500 KB is refused for its size before it is sent (commit 453ee87).

### Phase 5: Working together

- completing a repeating task took a second database connection inside its transaction (startNext read "today" through the pool) — 'marking a repeating task done needs one database connection at a time' RED (2 at once) → GREEN; e2e recurring 2/2; suite 410/410
- the download route's headers and refusals had no test — tests/files/download-route.test.ts (2 tests) RED with nosniff and the must-change-password refusal removed from the route on purpose → GREEN with the route as committed; suite 410/410
- the README's daily-job setup, re-graded from Minor 5 — documentation, so no test applies; the PowerShell block parses (0 errors), its action, trigger and settings build as intended, and its cmd.exe command line ran the daily script against the demo copy (exit 0); the scheduled task itself was not registered on this PC, which is the owner's to do; suite 410/410

## The decisions

"Task N" is the step of that phase's plan (in `docs/superpowers/plans/`). "After the review" marks decisions about what the reviewer raised.

### Phase 3: Sales (59)

- **Plan:** the writing-plans handoff (owner reviews the plan before building) is skipped — the owner asked for phases 3-5 "at once" and to see and test the result; the plan follows the approved design — cost if wrong: the owner reads the plan only afterwards.
- **Plan:** one branch `phases-3-5` for phases 3, 4 and 5, one plan per phase written just before it is built, one whole-branch review per phase — cost if wrong: a later phase's plan is written with less context left.
- **Plan:** the owner's logo and favicon are added on this branch before Task 1, outside the plan (own commit, own browser test) — they came with this request and the design has no step for them — cost if wrong: none.
- **Plan:** a lead's estimated value is in no list for anyone, like Phase 2's budget (and Home's Leads card shows counts only) — the spec's Home card names counts and recent leads, not values — cost if wrong: an admin opens a lead to see its value.
- **Plan:** lead timeline lines carry the lead's current client id, so a won lead's lines show on its client's timeline; deleting that client (possible only without projects) removes those lines with the client's other lines — Phase 2's rule that lines go with a deleted record — cost if wrong: a lead loses its "won" line when its client is deleted.
- **Plan:** an existing client chosen when winning must be Active ('Choose an active client.'), like Phase 2's rule that an inactive client gets no new projects — cost if wrong: the owner sets the client Active first, one extra click.
- **Plan:** the new client made from a won lead gets the lead's owner as its owner while that person is active — the spec's prefilled form names only company, contact, email, phone — cost if wrong: the owner field is changed on the client afterwards.
- **Pre-flight:** a changed task link carries all three halves (project, client, lead), so the old link of any kind is always cleared — Task 4 widens Phase 2's two halves — cost if wrong: none.
- **Logo:** the sign-in guard's matcher lets /icon.png and /apple-icon.png through — the new test found signed-out visitors got the sign-in page instead of the icon — cost if wrong: two public images reachable signed out (they are the public logo).
- **Logo:** /favicon.ico is deleted, not replaced; the old address now gives the app's unknown-page HTML (200, as unknown addresses do here) and browsers use the page's icon link — the test pins "no image there" instead of the plan-less 404 I first wrote — cost if wrong: a browser that ignores icon links shows no icon.
- **Task 1:** the timeline's reading side for leads (ActivityRecord.leadId, ActivityScope {leadId}, ActivityEntry.leadId/leadName, describeActivity's three lead sentences, activityHref task→project→lead→client) moves from Task 4 into Task 1 — the new activity kinds make describeActivity's switch non-exhaustive, so Task 1's tree would not typecheck without it; tests written first (activity-text, activity service) — cost if wrong: none; Task 4 keeps tasks and search.
- **Task 1:** the raw-SQL db tests read `services::text[]` — node-postgres returns an array of a custom enum as its text form; the app reads through Drizzle, which parses it — cost if wrong: none.
- **Task 1:** no Prettier in this project (not installed; earlier phases formatted by hand) — long lines wrapped by hand like the existing code — cost if wrong: none.
- **Task 2:** the lost reason is refused under its own field (`reason`), not as a page message — the service parses `{ reason }` so the lost dialog can show it under the box — cost if wrong: none.
- **Task 2:** the email and money field rules move to `src/server/text-rules.ts` (`optionalEmail`, `optionalMoney`, `BAD_AMOUNT`) and clients/projects use them — leads need both; one definition each; client and project tests unchanged and green — cost if wrong: none.
- **Task 2:** `listLeadsAddedSince` refuses an unknown time zone with 'Choose a real time zone.' (it is put into SQL as a parameter) — beyond the brief — cost if wrong: none.
- **Task 2:** the service money sweep's TRACE also matches `estimated` (the value's field name), as it matches `budget` — cost if wrong: a note text containing "estimated" in the sweep would trip it.
- **Task 3:** `insertClient` does not check the owner; its callers do (`createClient` refuses an inactive owner as before; winning uses the lead's owner only while active, else nobody) — one place decides what an inactive owner means, and no second check can refuse a win with an owner message — cost if wrong: none; client tests unchanged and green.
- **Task 3:** winning a lead that is Won but whose client was deleted is refused with 'This lead is already won.' (reopen it, then win it) — the screens offer winning only on open leads, so only a stale page meets it; the action's answer must name a client — cost if wrong: one extra click in a rare case.
- **Task 3:** the existing client chosen is locked (FOR UPDATE) while the win is saved — so it cannot be set inactive or deleted between the check and the link — cost if wrong: none.
- **Task 3:** the win choice is checked only after the lead is locked and found open and unlinked — "the choice is not looked at" for a linked lead, so the linked lead's confirm can send an empty form — cost if wrong: none.
- **Task 3:** `winChoiceFromForm` takes anything but `client=new` as an existing client (the service then refuses a missing or wrong id with 'Choose an active client.') — cost if wrong: a crafted odd value gets that message rather than 'Choose a new or an existing client.'.
- **Task 4:** a lead's task keeps `clientId`/`clientName` empty in its summary (the client shown is the task's own or its project's); the lead's client reaches only the task's timeline lines — the task is the lead's, the lead page shows its client — cost if wrong: a won lead's tasks are not listed under that client's Tasks tab.
- **Task 4:** `linkChoices` takes the leads as a required third list (callers and tests updated) and lists them after the clients — cost if wrong: none.
- **Task 4:** search lists lead hits by their name (company, else contact), as the other kinds are — cost if wrong: none.
- **Task 5:** the new-lead form's button says 'Create lead' (not 'Save'), as Create client / Create project / Create task do — cost if wrong: none.
- **Task 5:** an empty list says 'No leads yet.' only when there are no leads at all; with no filter but only won or lost leads it says 'No open leads.'; with a filter or search 'No leads match.' — the plan's two messages would call a pipeline of closed leads empty — cost if wrong: one more message to know.
- **Task 5:** which stages show as passed is `passedStages(stage)` in src/lib/lead-stages.ts (unit tested) rather than an e2e colour check — cost if wrong: none.
- **Task 5:** the Tasks tab has no second 'New task' link; the action bar's stays on every tab, as on a project — two links of one name would be redundant — cost if wrong: none.
- **Task 5:** "each links to the other" is tested through the client's Activity line linking back to the lead; the client's Leads card comes in Task 6 — cost if wrong: none.
- **Task 5:** clicking Lost on a lead already Lost opens the lost dialog with the reason filled in, to change it; clicking Won on a Won lead does nothing — cost if wrong: none.
- **Task 5:** the not-found route's "Could not validate `instant`" dev-server log predates this phase (8× in the logo run) and is left — cost if wrong: noise in dev logs only.
- **Task 6:** Home's Leads card sits beside My day and Recent activity no longer spans both columns, so three cards leave no gap — cost if wrong: a layout tweak.
- **Task 6:** Home lists the newest 8 leads of the last 7 days, then "And N more: see all leads" (→ /leads?show=all) — a busy week would otherwise make Home very long — cost if wrong: none.
- **Task 6:** a client's Summary shows the Leads card only when a lead was won into it — an empty card on every client would be noise — cost if wrong: none.
- **Task 6:** the stage counts all open /leads, which has no stage filter (it groups by stage) — cost if wrong: none.
- **Task 6:** the search page's empty hint now names leads; its test was updated — cost if wrong: none.
- **Task 6:** the browser money sweep passed before the change too — it guards the lead pages built in Task 5; it also checks that no member page says "estimated", and reopens and saves a lead as a member — cost if wrong: none.
- **Task 7:** the README gains intro bullets plus a "Phase 3: Sales" section after "Good to know" — the README had no per-phase sections, and one section per phase keeps each phase's rules findable — cost if wrong: a README reshuffle.
- **Task 7:** the full browser run (279 passed, 8 skipped) showed one failure at phone size only: the new-lead test looked for the list card beside the open lead, which a phone shows on its own screen; the test now opens the list there (commit 02ffff0, rerun 2 passed) — a test fault, not the app's — cost if wrong: none.
- **Task 7:** Task 7's suite run leaves out the Phase 4 test files written early (they need Phase 4's tables), with the four Phase 3 test files Phase 4 changes put back to their committed versions for the run — Phase 4 work was started while the long browser run went on — cost if wrong: none for Phase 3; Phase 4's tests run in its own tasks.
- **After the review:** re-grade — Important 1 (deleting the client a lead was won into erases the lead's Won line and every later lead and follow-up-task line, through activity.client_id ON DELETE CASCADE) stays Important: the lead and its tasks remain while their history goes, against spec 7.5 "the lead stays in history as Won" — enters the fix pass. Minor 2 (a stale or concurrent win answers success with the first winner's client) stays Minor: the data is right and the redrawn page shows the real client — cost if wrong: one confused colleague.
- **After the review:** the Phase 2 rule "a line goes with its deleted record" is narrowed: a lead line keeps living with its lead when the client it was won into is deleted — leads outlive their client (set null), projects cannot — cost if wrong: none; the client's own timeline still goes with it.
- **After the review:** no separate clean-worktree run at 02ffff0 (reviewer's recommendation) — the branch merges whole, and every later full check (lint, typecheck, unit, browser, build) runs Phase 3's code and tests with the rest — cost if wrong: a fault only visible at 02ffff0 alone, which no one ships.
- **After the review:** declined "a value or pipeline total in lists for admins" — the spec names the value only as a lead field; the owner sees it on each lead — cost if wrong: a later small addition.
- **After the review:** declined "warn when a new client's name matches an existing one" — the same dialog offers the existing clients, and the person chooses — cost if wrong: a duplicate client to tidy by hand.
- **After the review:** declined "warn about a duplicate contact when adding the lead's contact to an existing client" — the box can be unticked — cost if wrong: a duplicate contact to delete.
- **After the review:** declined "keep the client's contact in step with later lead edits" — after the win the client is the record; the spec is silent — cost if wrong: an edit made twice.
- **After the review:** declined "files and comments on leads" — Phase 5's work — cost if wrong: none.
- **After the review:** declined "Won and Lost counts on Home" — the plan reads "each stage" as the open ones; the owner can ask — cost if wrong: a small addition.
- **After the review:** declined "Won straight to Lost keeps the client link" — consistent, and reopening is possible — cost if wrong: a lost lead still names a client.
- **After the review:** declined "a re-win into a client set Inactive" — the spec says the same client is reused — cost if wrong: the owner sets it Active by hand.
- **After the review:** declined "a won lead's follow-up tasks on its client's Tasks tab" — spec 7.8 puts project tasks under a client; they stay on the lead's Tasks tab — cost if wrong: the owner looks on the lead.
- **After the review:** declined "the client timeline shows a lead's lines only from the win on" — the lead's own timeline has the rest — cost if wrong: none.
- **After the review:** declined "Home's stage counts open the whole list" — the list is grouped by stage — cost if wrong: none.
- **After the review:** declined "/favicon.ico and unknown addresses answer with the not-found page" — predates the phase; the icon is served at /icon.png — cost if wrong: a browser's favicon request gets a not-found page.
- **After the review:** declined "lists are not paged" — consistent with Phase 2 at about 20 people — cost if wrong: slower lists after years of data.
- **After the review:** declined "the skipped plan review and one branch for phases 3–5" — decided with the owner — cost if wrong: none.
- **After the review:** declined "the proxy matcher's unescaped dots" — pages check the session themselves — cost if wrong: none for safety.

### Phase 4: Money (38)

- Tasks 1–7 were written ahead, out of order, while the long Phase 3 browser run forbade edits to existing files; they are committed task by task afterwards, each task-done run testing the whole working tree — so a commit in the middle of the range was not tested alone — cost if wrong: a bisect could land on a commit that does not build; the branch merges whole.
- **Task 1:** TDD lapse — tests/invoices/forms.test.ts (Task 3) was written in the same step as forms.ts and never seen failing — cost if wrong: a test that passes for the wrong reason; its four cases read the real parser.
- **Task 1:** the settings and money tables came out of one generated migration (0004), committed with Task 1 together with both schema files and the activity changes — the plan's two migrations would have needed crm_dev reset — cost if wrong: Task 1's commit carries the invoice tables before their service.
- **Task 1:** the percentage helpers are parsePercent/formatPercent in src/lib/percent.ts, not the plan's parseRate/formatRate — clearer for a tax rate typed as a percentage — cost if wrong: a rename.
- **Task 1:** the allowed time zones are 'UTC' plus Intl.supportedValuesOf('timeZone') — Node's list leaves out UTC, which the tests and many businesses use — cost if wrong: none.
- **Task 1:** the next-invoice-number database check is `>= 1`, the form keeps ≤ 999999 — numbering moves on past 999999 instead of failing a send there — cost if wrong: none.
- **Task 1:** refusals that need the database or another field are placed under their field with refuseField (a ZodError with a path), in text-rules.ts — clientId, projectId, dueDate, discount, amount, date, nextInvoiceNumber — the person sees the message where they typed — cost if wrong: none.
- **Task 2:** menu.ts and its unit test are committed whole in Task 2 (Settings and Money: Invoices, + New: Invoice) — one test asserts both sections; the Invoices link leads to not-found until Task 5's commit — cost if wrong: an intermediate commit only.
- **Task 2:** the logo test uploads src/components/brand/rapid-tech-mark.png, not e2e/files/logo.png — the app's own mark is a real PNG already in the repo — cost if wrong: none.
- **Task 2:** the Settings e2e test is named 'an admin keeps the business details, currency and numbering' and also checks the menu link; openMenuIfPhone moved from shell.spec.ts into e2e/helpers.ts for the phone runs — cost if wrong: none.
- **Task 2:** the first browser run's 10 failures were all in the tests (a "Client" box matching "Filter by client", a status read from the list's filter options, a menu link inside the phone's closed drawer, a logo size read before the picture loaded); the tests were fixed, the app was not changed — cost if wrong: none.
- **Task 3:** the invoice service was written whole and is committed in Task 3 with Task 4's functions in it; Task 4's commit adds the totals and the tests for sending, payments and totals — cost if wrong: an intermediate commit only.
- **Task 3:** a line may have a price of 0 (a free item), but an invoice is sent only with a subtotal above 0 — cost if wrong: none.
- **Task 3:** an invoice may be for any client, Inactive ones too — an old client can still be billed — cost if wrong: none.
- **Task 3:** the timeline lines of an invoice follow it when its client or project is changed — the client's and project's timelines stay true — cost if wrong: none.
- **Task 3:** a line or invoice above what the CRM can hold gets 'This invoice comes to more than the CRM can hold.' (a page message) — cost if wrong: none.
- **Task 3:** voiding a draft gets 'Delete a draft instead: only a sent invoice can be voided.' — cost if wrong: none.
- **Task 4:** receivedThisMonth(viewer, today) has no timeZone parameter — `today` is already the business's day — cost if wrong: none.
- **Task 5:** the invoice list shows every status by default and its totals add up what it shows — cost if wrong: none.
- **Task 5:** Mark as sent asks for a confirmation — sending gives a number that is never reused — cost if wrong: one more click.
- **Task 5:** a Sent invoice with payments shows every field but Notes disabled — the rule is visible before a save is refused — cost if wrong: none.
- **Task 6:** a new list filter "Unpaid" (Sent or Partly paid) lets Home's Outstanding open exactly what it adds up; Overdue opens ?status=overdue; Received this month opens /invoices, since payments are not listed by date anywhere — cost if wrong: the owner asks for a payments list.
- **Task 6:** the money on the client and project pages and Home is drawn with the existing count tiles (now able to show an amount, plus a plain CountTile for the budget); the browser tests for it are in one new file, e2e/money-on-pages.spec.ts, not spread over four — cost if wrong: none.
- files that two tasks changed are committed whole with the earlier task — the invoice list's Unpaid filter (Task 6) is in Task 3's service and Task 5's screens, and the Download PDF button (Task 7) in Task 5's invoice page — cost if wrong: an intermediate commit only; each was tested on the full tree.
- **Task 6:** tests/clients/filter.test.ts expected "invoices" to be an unknown tab; it is now an admins' tab, read as such, and the page shows a member the Summary (checked in e2e/money-on-pages.spec.ts) — cost if wrong: none.
- **Task 8:** the browser money sweep is marked slow (test.slow()): it walks some forty addresses and ran past 90 seconds on desktop — cost if wrong: none.
- **Task 8:** the "validate instant UI … NEXT_REDIRECT" lines in the dev server's log come from a Phase 1 test ("a member sees no Team link") and appear in a pre-Phase-4 probe log too; they are the dev-only check of a signed-out prefetch, not a failure — cost if wrong: a dev-only warning.
- **After the review:** yearly numbering restarts (prefix "2027-", next number 1) are refused, since the sequence is shared by every prefix — numbers are never reused, which the spec asks for — cost if wrong: the owner wants per-year numbering; the unique index becomes (prefix, sequence).
- **After the review:** amounts are grouped the Western way (1,500,000.00), not lakh/crore — the spec is silent and the format is Phase 2's — cost if wrong: one formatting function; a question for the owner.
- **After the review:** the invoice list has no paging — some hundreds of invoices a year stay fast at this size — cost if wrong: paging later.
- **After the review:** a payment dated before the issue date is accepted — deposits come before invoices — cost if wrong: none.
- **After the review:** two admins editing one draft at once: the last save wins — the plan accepts it for a team of this size — cost if wrong: one lost edit, seen at once.
- **After the review:** a logo that passes the byte check but cannot be decoded would break PDFs until removed — speculative for an image saved by a browser — cost if wrong: the admin removes the logo.
- **After the review:** a prefix ending in digits could make two numbers look alike ("INV-1"+"0001" vs "INV-"+"10001"); the unique index refuses the clash — cost if wrong: one refused send.
- **Task 8:** the full browser run was stopped at 96 of 330 (all passed) to make room for the review's fix pass; the full run is made once at Phase 5's full check, where it covers Phase 4 again — cost if wrong: a Phase 4 failure is found an hour later, at that check.
- **After the review:** the three buttons wait while there are unsaved changes (disabled, with a note) instead of saving first; Void and deleting a payment still act on the saved invoice — a voided invoice's typed edits no longer matter, and a payment is deleted only where just the notes can change — cost if wrong: an unsaved note is lost when a payment is deleted.
- **After the review:** such letters print as ? and the invoice page says so, rather than shipping a Unicode font — a font means downloading font files, which needs the owner's yes, and Bengali shaping in the PDF library is unproven — cost if wrong: Bengali names and ৳ show as ? (৳ as the code) in PDFs until a font is added; put to the owner.
- **After the review:** the review's test expectation was corrected before the fix — the font does print typographic quotes, dashes, … and € (the PDF library maps 30 such marks), so they stay as typed — cost if wrong: none; read from pdfkit 0.21's WIN_ANSI_MAP.

### Phase 5: Working together (79)

- the S3-compatible bucket (spec 10: "two implementations") is left for Phase 6, when the host is chosen; Phase 5 ships the FileStore interface and the local folder — a bucket is only needed on a host without a disk — cost if wrong: Phase 6 adds one class behind the same interface.
- the bell is a link to a Notifications page (not a pop-over); the page lists them and each opens its task — the same on a phone and a desktop, and the spec only asks for a count and opening the task — cost if wrong: one more click than a pop-over.
- tasks get a Comments card and a Files card on their page; leads, clients and projects get Comments and Files tabs — their pages are already tabbed — cost if wrong: none.
- Phase 5 code was written ahead of task order (new files only) while the Phase 4 browser run held the existing files; each task still wires, tests and commits its own part — cost if wrong: a written-ahead piece is reviewed out of its task's context.
- **Task 1:** the comment and file timeline lines read "commented on task Draft the sitemap" / "commented on Website" / "added file brief.pdf to Acme", not the brief's "Sara commented on the task “…”" — every line since Phase 1 is a lowercase phrase after the actor's name, which the timeline shows itself, with names unquoted — cost if wrong: one wording function.
- **Task 1:** resolveTarget returns { timeline, detail } — detail { title } for a task, { name } for a lead, client or project — instead of { timeline, taskTitle }, so a line can say what a comment on a project or client was on — cost if wrong: none (internal).
- **Task 1:** comments have editedAt but no updatedAt — editing the text is the only change a comment has — cost if wrong: one column.
- **Task 1:** the actions take the form directly (addCommentAction(kind, id, form)), the useSendForm convention used since Phase 1, not (…, _prev, formData) — cost if wrong: none.
- **Task 1:** the Phase 5 tables were split so each task makes its own migration (comments now; files, notifications, morning_emails kept aside until Tasks 2, 4, 6) — the plan asks for one migration per task — cost if wrong: none.
- **Task 2:** the file timeline line reads "added file brief.pdf to task Draft the sitemap" / "… to Acme" (Task 1's wording ruling), not "Sara added the file “brief.pdf”" — cost if wrong: one wording function.
- **Task 2:** MAX_FILE_BYTES and its message live in files/names.ts (no database code), so the browser's upload box can check the size before sending — cost if wrong: none.
- **Task 2:** storedFilesUnder locks the record's tasks (for update) before collecting their files, and deleteLead now locks the lead first, so a file or follow-up added at the same moment is either collected or refused, never left with bytes and no row — cost if wrong: a rare wait between a delete and an upload.
- **Task 2:** readFileForDownload re-reads the person's active flag (the brief's test asks the service to refuse a deactivated person; the download address also refuses through getViewer) — cost if wrong: one small query per download.
- **Task 2:** added tests/files/upload-route.test.ts (not in the brief) — calls the upload address with a body that fails if read, to pin "upload size is checked before the body is read", 401/411/403, and one real upload — cost if wrong: none.
- **Task 2:** each test run first empties its own files folder (storage/test-files, storage/e2e-files; FILES_DIR set in .env.test and .env.e2e), guarded to those two names — so test bytes don't pile up — cost if wrong: none; the real folder is never touched.
- **Task 2:** on a task page the Files card sits above Comments — the short list first, the conversation after — cost if wrong: none.
- **Task 2:** the browser download test uses a Bengali name with brackets instead of quotes — Windows forbids " in file names, so the browser would rename it; quotes and line breaks are pinned by names.test.ts — cost if wrong: none.
- **Task 3:** "today" for the next due date is the business day (businessToday) when the task is done — the plan says "on or after today", and every "today" in the app is the business zone's — cost if wrong: near midnight the next date can differ by a day from the server clock.
- **Task 3:** hasNext shows on a done task as "This task repeats: its next one has been added to the list." — the brief produces hasNext but names no screen for it; without it, ticking a repeating task looks like nothing came back — cost if wrong: one line to remove.
- **Task 3:** "Repeats every week" is a badge beside the status, describeRepeat's words lower-cased — the brief's wording — cost if wrong: none.
- **Task 3:** Every is a text field with a number keypad judged on the server ("Enter a whole number from 1 to 99."), like Next invoice number, and is disabled until Repeat names days, weeks or months; the service drops an Every sent without a unit — a number without a unit means nothing — cost if wrong: the unit must be chosen before the number.
- **Task 3:** unavailable fields (Every; a sent invoice's dates) get a dashed underline and soft text in the shared field style — they looked editable but ignored typing — cost if wrong: a small look change on sent invoices.
- **Task 3:** a refused reopen is a page message (RuleError), also through the form's Status — the reason is about the next task, not a field — cost if wrong: the message shows above the task, not under Status.
- **Task 3:** the next occurrence keeps the assignee even if they were deactivated since — the same task coming back; only a newly chosen person must be active (Phase 2 rule) — cost if wrong: a leaver's repeating task keeps coming back to them until reassigned.
- **Task 3:** added tests beyond the brief's list: "a new due date or rhythm counts again from that day; an empty Every means 1", the form reader's Repeat and Every, and Every waiting for Repeat in the browser test — Step 3's rules had no named test — cost if wrong: none.
- **Task 3:** TDD lapse: src/lib/repeat.ts and its tests were written ahead of this task, so those tests were checked against the brief's cases instead of watched fail first; the service, form and page went RED→GREEN — cost if wrong: a repeat-rule test may test less than it seems.
- **Task 4:** d5d6b8d (the two-at-once repeat test now opens two connections first, as the other two-at-once tests do) is a Task 3 test fix inside Task 4's range — found when reading the test helpers — cost if wrong: none.
- **Task 4:** a notification opens /tasks/{id}, not /my-work/{id} — the task may have been reassigned since, and /tasks/{id} always shows it — cost if wrong: its back link leads to Tasks rather than My Work.
- **Task 4:** the Notifications list is a client component of buttons (answerOf) so a refusal shows on the page; times are formatted on the server, as for comments — cost if wrong: none.
- **Task 4:** Mark all as read tells the bell at once with a window event (crm:notifications-read), because the page address does not change — otherwise the bell waits up to a minute — cost if wrong: none.
- **Task 4:** the bell starts at 0 and asks on load rather than the layout counting on each request — the layout is not redrawn between pages, so it would go stale anyway — cost if wrong: the count appears a moment after the page.
- **Task 4:** /notifications/unread answers 401 for a signed-out, deactivated or must-change-password person; without a session cookie the proxy sends the fetch to the sign-in page, and the bell ignores any answer that is not its count — cost if wrong: none.
- **Task 4:** added e2e "mark all as read empties the bell" — the brief's one e2e test leaves Mark all as read untested — cost if wrong: none.
- **Task 4:** TDD lapse: src/lib/notification-text.ts and its test were written ahead of this task, so that test passed on its first run; the service, hooks and screens went RED→GREEN — cost if wrong: the wording test may test less than it seems; it checks each kind's wording from the brief.
- **Task 4:** the empty page says "Nothing yet. You are told here when someone gives you a task or comments on one of yours, and when one of your tasks is due." — the brief has no wording for it — cost if wrong: one sentence.
- **Task 4:** the unread dot is teal (lime is too pale on white for a small dot); unread lines are also bold and say "Unread:" to screen readers — cost if wrong: a colour.
- **Task 4:** no Notifications entry in the side menu; the bell is the way in — the brief puts it only in the top bar — cost if wrong: one menu item to add.
- **Task 5:** reminder keys use the task's due date (due_today:{task}:{dueDate}), not the day of the run — "once when it is overdue" means once per due date; a later day's run makes the same key and adds nothing, a new due date makes new keys — cost if wrong: an overdue task is not reminded every day.
- **Task 5:** runDailyJob also takes `now` — the tests run it on later days to show an overdue task is reminded once — cost if wrong: none; real runs leave it out.
- **Task 5:** notify.ts gains notifyMany(tx, notices) → how many were new (notify calls it); the job inserts in batches of 500 in key order, so two runs at once never deadlock — cost if wrong: none.
- **Task 5:** src/server/mail/message.ts (MailMessage, MailSender; written ahead for Task 6) is committed with Task 5, because runDailyJob's options name MailSender — cost if wrong: none.
- **Task 5:** the route calls connection() first so Next.js never answers it ahead of time (with Cache Components a GET handler that reads nothing is prerendered at build; a "not found" built without CRON_SECRET could be frozen in); its unit test stands in for connection(), which works only inside Next.js — cost if wrong: none.
- **Task 5:** a missing or wrong secret gets 404 "Not found" (never 401), so the address does not show it exists; answers are private, no-store — cost if wrong: none.
- **Task 5:** .env.e2e gets a throwaway CRON_SECRET and e2e "the daily job puts due-date reminders on the bell, and needs its secret" is added — only a running server shows the proxy lets /jobs/daily through without a session — cost if wrong: none; not a real secret.
- **Task 5:** `pnpm daily` prints the counts and exits with code 1 when any email failed, so a scheduler sees trouble — cost if wrong: an alert for one failed email.
- **Task 5:** a CRON_SECRET under 32 characters stops the app at start, like any invalid setting — the plan's minimum — cost if wrong: a mistyped secret stops the app, not just the job.
- **Task 6:** morningEmailFor({ name, today, appUrl, dueToday, overdue }) returns the email without `to`; the job splits the lists and adds `to` — the brief's `{ name, tasks, today, appUrl }` would make the layout split them; keeping the email a pure layout — cost if wrong: none.
- **Task 6:** "the email escapes titles and links each task" lives in its own file, tests/jobs/morning-email-text.test.ts, written ahead — TDD lapse: it passed on its first run — cost if wrong: that test may test less than it seems; it checks escaping and links.
- **Task 6:** with email not set up (and no sender given), the job neither sends nor claims the day, so setting email up later that day still sends — cost if wrong: none.
- **Task 6:** the mailer requires TLS whenever SMTP_USER is set and the connection is not TLS from the start, so a password never travels unencrypted — cost if wrong: a server without STARTTLS cannot be used with a password.
- **Task 6:** SMTP_PORT must be a number up to 65535 (empty → 587) and SMTP_SECURE "true" or "false"; anything else stops the app at start, like other settings — cost if wrong: a typo stops the app.
- **Task 6:** nodemailer 10.6.8 (released 2026-12-19) with @types/nodemailer 8.0.2 — nodemailer ships no types and says it keeps the @types layout working; its breaking changes since 8 are Node 20+ and certificate checks on remote content — cost if wrong: a type mismatch, and typecheck passes.
- **Task 6:** the switch is a role="switch" button in a Profile card "Morning email", styled like My Work's "Show completed"; its action is in a new people/preference-actions.ts because people/actions.ts is admin-only — cost if wrong: none.
- **Task 6:** the switch itself is not exercised in a browser test — the e2e server has no email set up, which the brief's Profile check needs; the setting is unit-tested — cost if wrong: a broken switch goes unnoticed until email is set up.
- **Task 6:** a failed send is logged with the person's id, not their address — cost if wrong: none.
- **Task 6:** the existing env test now expects the email defaults (SMTP_PORT 587, SMTP_SECURE false) — cost if wrong: none.
- **Task 7:** the member sweeps also cover Phase 5 in the browser (e2e/money.spec.ts walks /notifications, /profile and the Comments and Files tabs as a member) — the brief names only the unit sweep — cost if wrong: none.
- **Task 7:** storedFilesUnder and removeStoredFiles are listed in the unit sweep as INTERNAL (helpers that take no person and answer no one) — the sweep's three lists had no place for them — cost if wrong: none.
- **Task 7:** fixed a build warning from Task 2: the files folder path (env.FILES_DIR at run time) made Turbopack trace the whole project into the server output; the path now starts from process.cwd() marked turbopackIgnore — checked by the build log (warning present, then gone) and the file tests (11 unit, 6 e2e) — cost if wrong: none; same folder.
- **Task 7:** README tells how to run the daily job every morning on this PC with Windows Task Scheduler, in one line, without step-by-step screens — cost if wrong: the owner may need help setting the scheduled task.
- **After the review:** the final review was dispatched while Task 7's full e2e ran, against 95922d1 — it saves an hour of waiting; any fix the e2e needs comes after and is listed — cost if wrong: the reviewer does not see small fixes made for e2e failures.
- **After the review:** S3-compatible storage (spec 10) is not in Phase 5 — the plan keeps files in a folder on this PC until going online (Phase 6), behind the same small storage interface — cost if wrong: Phase 6 adds the online store.
- **After the review:** signing in from a file link does not come back to the file — the whole app has worked this way since Phase 1 (sign-in leads to Home) — cost if wrong: one more click.
- **After the review:** reopening a done task removes its next occurrence when that one is still To do with no comments or files, even if it was edited — spec 7.8 defines "untouched" exactly so — cost if wrong: an edit made to the next one is lost when the previous one is reopened.
- **After the review:** comments tell only the task's assignee (not its creator, and nobody for comments on leads, clients or projects) — spec 7.12 names only the assignee — cost if wrong: a creator may miss a comment.
- **After the review:** the next occurrence of a repeating task tells nobody when it is added — the plan says so; it shows in the person's My work — cost if wrong: the assignee is not pinged on the bell.
- **After the review:** the Notifications page lists the newest 50 only — the plan's limit; Mark all as read covers older ones — cost if wrong: very old notifications cannot be opened from the list.
- **After the review:** old notifications and morning-email records are never pruned — not in the spec; the volume is tiny for a team of about 20 — cost if wrong: a cleanup job later.
- **After the review:** uploads and downloads of up to 25 MB are held in memory, not streamed — fine at spec 11's scale — cost if wrong: memory use with many big files at once.
- **After the review:** morning emails are sent one at a time with nodemailer's own timeouts — whether a hosted scheduler's time limit fits belongs to Phase 6, when it is chosen — cost if wrong: a long run of emails may be cut off online.
- **After the review:** no "send a test email" button — not in the spec or plan — cost if wrong: a wrong SMTP setting shows only as "failed" in the next morning's run (pnpm daily output and its log).
- **After the review:** unit tests that work out "today" in beforeEach can flake right at midnight UTC — a pattern from earlier phases — cost if wrong: a rare failed test run near midnight, passing when run again.
- **After the review:** a line break counts as two characters on the server, so a comment right at 5,000 characters with line breaks can be refused — every text box has worked so since Phase 1 — cost if wrong: a "too long" message at the very limit.
- **After the review:** some class-name and prose lines run past 100 columns — as Prettier would leave them, like the existing code; lint passes — cost if wrong: none.
- **After the review:** a repeating task's next occurrence keeps a deactivated assignee (Task 3 ruling), and the daily job reminds only active people — so a repeating task of someone who has left keeps coming back with no reminders until an admin gives it to someone else — cost if wrong: such a series goes unnoticed until someone looks at the task list.
- **After the review:** the reviewer's advice to run pnpm daily once against crm_dev was not followed — crm_dev holds the owner's real data, and running it would add reminders there; the script was run against crm_test (Task 5) and through cmd.exe against the demo copy (exit 0; a second run that day added 0) — cost if wrong: none; the first real run is the owner's.
- **After the review:** re-graded Minor 5 (the README's one-line Task Scheduler instruction) to Important — the owner is not a developer, and without the daily job nobody is told a task is due — cost if wrong: a docs change the reviewer saw as polish.
- **After the review:** the first suite run after the fixes was cut off at 590 s while the full e2e run shared the PC (an older test, endSessions, timed out at 5.5 s during password hashing) — rerun on a quiet PC: 70 files, 410 passed, and again in task-done 7 — cost if wrong: none; both later runs were green.
- **After the review:** the full e2e run (348 passed, 8 skipped by design, 0 failed) started at 95922d1 while the fix pass was made; its dev server picked up the tasks fix part-way, and the download route was broken on purpose for about a minute for one unit-test run — no browser test failed, and recurring.spec was rerun on the final code (2/2) — cost if wrong: none seen.
