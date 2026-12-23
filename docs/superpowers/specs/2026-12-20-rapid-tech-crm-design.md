# Rapid Tech CRM — Design

Date: 2026-12-20
Status: Draft, awaiting owner approval

## 1. Intent

The owner runs a service business that does three kinds of work for clients:
websites and software, marketing and design, and IT services and support. They
want one place where the whole team can see who the clients are, what projects
are running for them, what everyone has to do today, and (for the owner) what
has been invoiced and paid.

Today this is not in one system. The point of the CRM is a single screen that
answers "what needs doing today, for whom, and by whom", plus a sales pipeline
in front of it and invoicing behind it.

The owner supplied a reference screenshot for the look. The CRM should feel
like that screenshot: three panels, rounded cards, a soft gradient, a lime
accent, pill-shaped buttons.

## 2. What the owner decided

These came from the owner directly and are not open for the builder to change.

| Topic | Decision |
|---|---|
| Who uses it | The owner and their team, each with their own sign-in |
| Kinds of work | Websites & software, Marketing & design, IT services & support |
| What members see | Everything except money. Admins see everything |
| Where it runs | Online, reachable from anywhere |
| Money | Invoices and payments, not just a budget figure |
| Leads | A sales pipeline; a won lead becomes a client |
| Project stages | Ready-made stages per service type |
| Task extras | Recurring tasks, comments, file attachments, due-date reminders |
| Invoices | Built in the CRM with line items, downloadable as PDF, payments recorded against them |
| How it is built | Its own web app with its own database, able to move between hosts |
| Hosting | Chosen when the app is ready; build and try it on the owner's PC first |
| Look | The reference screenshot |

Everything else in this document is the designer's call, made to fit those
decisions. Section 14 lists the calls the owner should look at most closely.

## 3. Goals

1. A team member signs in and sees, without clicking around, what they have to
   do today and what is overdue.
2. Every client has one page showing their contacts, projects, open tasks,
   files, and history.
3. A lead can be followed from first contact to won or lost, and a won lead
   becomes a client without retyping.
4. A project shows where it stands on a stage bar that fits its kind of work.
5. An admin can create an invoice, download it as a PDF, record payments, and
   see what is outstanding.
6. Money figures never reach a member, by any route.
7. It looks and feels like the reference screenshot, and is usable on a phone.
8. It runs on the owner's PC during the build and can be put online on either
   free or low-cost paid hosting without being rebuilt.

## 4. Non-goals (left out of this version)

- Clients signing in to see their own projects (a client portal)
- Sending email to clients from the CRM, or syncing an email inbox
- Calendar sync, time tracking, expense tracking, accounting
- Lead scoring, sales forecasts, relationship maps ("who knows whom")
- Drag-and-drop board views
- A settings screen for editing project stages (stages are ready-made)
- Quotes or proposal documents
- More than one currency
- More than one language, a native phone app (a dark theme was also left out
  at first; night mode was added on 23 December 2026, see
  `2026-12-23-night-mode-design.md`)
- Importing data from other tools
- Per-record permissions (for example hiding one client from one member)
- Two-step sign-in, sign-in with Google or similar
- Public sign-up: accounts are created by an admin only

## 5. Anti-goals (these would make it a failure even if it works)

- A member seeing any money figure: in a page, in a search result, in the
  activity feed, in a notification, in data sent to their browser but hidden
  by styling, or by opening an invoice or PDF address directly.
- A crowded enterprise look. The reference is calm and spacious; keep it so.
- A file attachment reachable by someone who is not signed in.
- Losing data when the app is updated or moved to another host.
- Being tied to one hosting company.

## 6. People and permissions

Two roles.

**Admin**
- Sees and edits everything, including all money.
- Manages team accounts and settings.
- Is the only role that can delete records.
- There can be several admins. The last active admin cannot be removed,
  demoted, or deactivated.

**Member**
- Sees and edits all leads, clients, contacts, projects, tasks, comments and
  files.
- Sees no money: no lead value, no project budget, no invoices, no payments,
  no money totals, no Invoices menu item.
- Cannot delete leads, clients or projects. Can delete a task they created.
- Can edit their own profile and password.

**Accounts**
- No public sign-up.
- The first admin is created during setup.
- An admin adds a person with name, email, role and a temporary password, and
  passes the password to them. The person must set a new password at first
  sign-in.
- An admin can reset a person's password (same temporary-password flow) and
  can deactivate a person. A deactivated person cannot sign in; their name
  stays on everything they did. Accounts are never deleted.
- There is no "forgot password" email in this version; the admin resets it.

**Enforcement**
- Every permission is checked on the server. Money fields are left out of what
  the server sends to a member; hiding them in the page is not enough.

## 7. What the user sees

### 7.1 Layout

Three panels, as in the reference.

```
+--------+------------------+--------------------------------------+
| Menu   | List             | Detail                               |
|        |                  |  [Save] [New] [Delete] ...           |
| Home   | Today            |  (avatar) Name          key facts    |
| My Work|  [ record card ] |  [ stage bar ................ ]      |
|        |  [ record card ] |  (Summary) (Tasks) (Files) (Activity)|
| Sales  | Earlier          |  +---------+ +---------+ +---------+ |
|  Leads |  [ record card ] |  | card    | | card    | | card    | |
| ...    |                  |  +---------+ +---------+ +---------+ |
+--------+------------------+--------------------------------------+
```

- **Top bar:** app name, global search, "+ New", notification bell, the
  signed-in person's avatar with a menu (Profile, Sign out).
- **Menu (left, collapsible):**
  - Home
  - My Work
  - Sales: Leads
  - Customers: Clients
  - Work: Projects, Tasks
  - Money: Invoices (admins only)
  - Admin: Team, Settings (admins only)
- **List (middle):** the records of the current section as cards, with a
  search box and filters, grouped where grouping helps (tasks by when they are
  due, leads by stage).
- **Detail (right):** the selected record: an action bar, a header with the
  key facts, a stage bar where the record has stages (leads, projects), tabs,
  and a grid of cards.
- **Phone:** the panels stack. The list fills the screen; choosing a record
  opens its detail with a back button; the menu opens from a button.

### 7.2 Look

Taken from the reference screenshot, without its branding. The screenshot is
saved at `docs/reference/ui-reference.png`. It is someone else's artwork, kept
as a private reference only: it stays out of version control and is never
shipped with the app.

- Neutral light-grey page; panels with large rounded corners.
- The detail panel has a soft wash from lime-yellow through cream to a pale
  pink; cards sit on it, white and slightly translucent, with rounded corners.
- Accent: a lime yellow-green for the selected menu item, the selected list
  card and highlighted cards.
- Near-black pills for the selected tab and the main action button.
- A teal-green for the current stage on a stage bar.
- Toolbar buttons are outlined pills with an icon and a label; secondary
  actions are round icon buttons.
- A clean geometric typeface (Outfit, which is free to use).
- People are shown as round avatars with their initials on a colour.
- The app is called "Rapid Tech CRM". No Microsoft or "Dynamics" naming.
- A light theme. (Night mode was added on 23 December 2026: see
  `2026-12-23-night-mode-design.md`.)
- (The colours were changed to Rapid Tech's own, and an Analytics screen was
  added, on 23 December 2026: see
  `2026-12-23-brand-look-and-analytics-design.md`. Where this document names
  lime, teal or a black main button, that one is the newer word.)

### 7.3 Home

- **My day:** my overdue tasks and my tasks due today, each completable with
  one click.
- **Projects:** how many active projects there are per service type, and the
  projects due in the next 14 days.
- **Leads:** how many leads are in each stage, and the leads added this week.
- **Money (admins only):** total outstanding, total overdue, received this
  month.
- **Recent activity:** the latest events across the CRM (money events shown
  to admins only).

### 7.4 My Work

My tasks, grouped as Overdue, Today, Next 7 days, Later, and No date. A switch
shows completed tasks. Choosing a task opens it in the detail panel.

### 7.5 Leads

A lead is a person or company that might become a client.

- **Fields:** contact name, company, email, phone, source (Referral, Website,
  Social media, Cold outreach, Other), services they are interested in (any of
  the three), estimated value (admins only), owner (a team member), notes.
- **Stages:** New → Contacted → Proposal sent → then Won or Lost. The stage
  bar in the detail panel shows this and is clickable. Lost asks for a reason.
- **List:** grouped by stage, filterable by owner and service; Won and Lost
  are hidden unless asked for.
- **Detail tabs:** Summary, Tasks (follow-ups), Files, Activity.
- **Winning a lead:** moving a lead to Won asks whether this is a new client
  or an existing one.
  - New client: a prefilled form (company, contact person, email, phone).
    Saving it creates the client and its first contact and links the lead to
    the client.
  - Existing client (repeat business): search for and pick the client. The
    lead is linked to it, and the lead's contact person is offered as a new
    contact for that client.
  - The lead stays in history as Won. Its files and comments remain on the
    lead and are reachable from the client page through the link.
- **Reopening:** a Won or Lost lead can be moved back to an earlier stage. A
  reopened Won lead keeps its client and its link; nothing is deleted, and
  winning it again reuses the same client.

### 7.6 Clients

A client is a company or an individual the business works for. A client has
one or more contacts (people).

- **Client fields:** name, industry, website, address, status (Active or
  Inactive), owner, notes.
- **Contact fields:** name, job title, email, phone, mobile, and whether they
  are the main contact.
- **Detail tabs:** Summary (contacts, company details, counts of open
  projects and open tasks, and for admins the totals invoiced, paid and due),
  Projects, Tasks, Invoices (admins only), Files, Activity.
- A client that has projects or invoices cannot be deleted; it can be set to
  Inactive.

### 7.7 Projects

A project is a piece of work for one client.

- **Fields:** name, client, service type, stage, status (Active, On hold,
  Completed, Cancelled), start date, due date, owner, description, budget
  (the agreed price; admins only).
- **Stages by service type:**

| Service type | Stages |
|---|---|
| Websites & software | Planning → Design → Development → Testing → Launched |
| Marketing & design | Brief → Strategy → Production → Live → Reported |
| IT services & support | Requested → Assessment → In progress → Verification → Closed |

- The service type is chosen when the project is created and fixes its stages.
  Changing the type later resets the project to the first stage of the new
  type.
- Reaching the last stage sets the status to Completed. On hold and Cancelled
  are set by hand and do not move the stage.
- **Detail tabs:** Summary (description, dates, owner, progress as tasks done
  out of total, and for admins the budget, invoiced and paid), Tasks, Files,
  Activity, Invoices (admins only).
- **List:** filterable by service type, status, client and owner.

### 7.8 Tasks

A task is something one person has to do.

- **Fields:** title, description, assignee (one person), due date (a date,
  no time of day), priority (Low, Medium, High), status (To do, In progress,
  Done), and an optional link to one project, one client or one lead. A task
  linked to a project also shows under that project's client. A task with no
  link is a general task.
- One click marks a task done; one click reopens it.
- The Tasks section shows everyone's tasks, filterable by assignee, status,
  priority, project and client. My Work is the same list fixed to me.

**Recurring tasks**
- A task can repeat every N days, every N weeks, or every N months. A
  recurring task must have a due date.
- A recurring task has exactly one open occurrence at a time. The next
  occurrence is created at the moment the current one is marked done. A
  missed occurrence stays open and overdue until someone completes it;
  occurrences never pile up.
- The next due date keeps the original rhythm: it is the previous due date
  plus the interval, repeated until it lands on today or later. A weekly
  Monday task stays on Mondays whether it was finished early or late; periods
  that were missed entirely are skipped.
- Each occurrence copies the title, description, assignee, priority and link.
  Comments and files belong to the occurrence they were added to.
- A completed occurrence can be reopened only while the next occurrence is
  untouched (still To do, with no comments or files); reopening removes that
  next occurrence. Otherwise reopening is refused with an explanation.
- Stopping the repeat on the open occurrence stops future ones.

### 7.9 Comments

Leads, clients, projects and tasks each have a comment thread. A comment has
an author, a time and text. A person can edit or delete their own comment; an
admin can delete any.

### 7.10 Files

Files can be attached to a lead, client, project or task. Up to 25 MB each,
any type. A file shows its name, size, who added it and when, and can be
downloaded by any signed-in person. Whoever added a file, or an admin, can
remove it.

### 7.11 Activity

Every lead, client and project has a timeline of what happened to it, written
automatically: created, stage changed, owner changed, task added or completed,
comment added, file added, and, for admins only, invoice created, invoice
sent, payment recorded. Home shows the same events across the whole CRM.

### 7.12 Reminders

- **Bell (in the app):** a person gets a notification when a task is assigned
  to them, when a task of theirs is due tomorrow, when it is due today, and
  once when it becomes overdue; and when someone comments on a task assigned
  to them. The bell shows an unread count; choosing a notification opens the
  task.
- **Email (optional):** one email each morning listing that person's tasks due
  today and overdue. Sent only if email sending has been set up and the person
  has switched it on in their profile. If there is nothing due, no email.
- "Today" is decided by one business time zone chosen in Settings.

### 7.13 Invoices (admins only)

- **Invoice fields:** number, client, optional project, issue date, due date,
  line items (description, quantity, unit price), discount (an amount), tax (a
  percentage), notes.
- **Numbers:** a Draft has no number. The number is given at the moment the
  invoice is first marked as Sent, taken in order from a "next invoice number"
  kept in Settings, with the prefix from Settings (for example INV-0001).
  Because Settings holds the next number, the business can continue from the
  numbering it already uses. Deleting a draft therefore leaves no gap. A
  number, once given, is never reused or changed.
- **Totals:** subtotal, minus discount, plus tax, gives the total. Amount paid
  and balance due are worked out from the payments.
- **Status:** Draft → Sent → Partly paid → Paid. Sent, Partly paid and Paid
  are always worked out from the payments that exist, never set by hand.
  Overdue is shown when the due date has passed and a balance remains. An
  invoice can be Voided.
- **PDF:** any invoice can be downloaded as a PDF showing the business's
  details and logo from Settings, the client's details, the line items, the
  totals, payments received, balance due and payment instructions. A Draft's
  PDF shows "DRAFT" where the number would be. Sending it to the client is
  done by the admin outside the CRM; "Mark as sent" records that it went.
- **Payments:** date, amount, method (Cash, Bank transfer, Card, Mobile
  payment, Other), reference, note. Several part-payments are allowed. A
  payment cannot exceed the balance due. A payment cannot be edited, but an
  admin can delete one recorded by mistake (after a confirmation) and record
  it again. Deleting a payment can move the invoice back from Paid to Partly
  paid or to Sent.
- **Editing rules:** a Draft can be edited freely or deleted. A Sent invoice
  can be edited while it has no payments; while it has any, only its notes
  can change. A Sent invoice cannot be deleted, only Voided.
- **Voiding:** only an invoice with no payments can be voided; payments
  recorded by mistake are deleted first. A voided invoice keeps its number,
  stays in the list, and is left out of every total. Voiding cannot be undone.
- **Money totals, wherever they appear:** "invoiced" is the sum of the totals
  of Sent, Partly paid and Paid invoices; "paid" is the sum of their payments;
  "outstanding" is invoiced minus paid; "overdue" is the balance of invoices
  past their due date; "received this month" is the payments dated in the
  current month. Drafts and voided invoices count toward none of them.
- **List:** filterable by status and client, with totals for invoiced, paid,
  outstanding and overdue.

### 7.14 Search and quick create

- **Search (top bar):** finds leads, clients, contacts, projects and tasks by
  name or title, and invoices by number for admins. Results are grouped by
  kind.
- **+ New (top bar):** creates a lead, client, project or task from anywhere,
  and an invoice for admins.

### 7.15 Team, Settings, Profile

- **Team (admins):** list of people; add, change role, deactivate, reset
  password.
- **Settings (admins):** business name, logo, address, phone, email, tax or
  registration number; currency code and symbol; invoice prefix and next
  invoice number; default tax percentage; payment instructions for the
  invoice; business time zone.
- **Profile (everyone):** name, password, morning email on or off.

## 8. Rules that matter

1. Money is admin-only everywhere (see section 5).
2. Money amounts are stored as whole numbers of the smallest currency unit, so
   totals never drift by rounding.
3. One currency for the whole business, set in Settings.
4. Invoice numbers are given when an invoice is first marked as Sent, are
   sequential, and are never reused, including for voided invoices. Two
   invoices sent at the same moment must not get the same number.
5. Dates such as due dates are plain dates. "Today" and "overdue" use the
   business time zone.
6. People are deactivated, never deleted. Records keep the names of people who
   worked on them.
7. Only admins delete leads, clients and projects. Deleting a project deletes
   its tasks, comments and files, after a confirmation that says so. A client
   with projects or invoices cannot be deleted.
8. Every file download checks that the person is signed in.
9. The daily job that creates reminders and sends morning emails can be run
   twice on the same day without creating duplicates.

## 9. Approaches considered

**A. Its own web app with its own database (chosen).** One Next.js app holds
the pages and the server logic; data lives in PostgreSQL. It runs on the
owner's PC with nothing to sign up for, and can be hosted on a free or a paid
host later. Trade-off: more to build than B, since sign-in and file storage
are part of the app.

**B. Built on Supabase.** Sign-in, database and file storage come ready-made
from Supabase, so there is less server code. Trade-offs: tied to one company;
the owner would need an account before the build could start; and the rule
"members never see money" would rest on database access policies, which are
easier to get subtly wrong than server code.

**C. PHP (Laravel) on ordinary web hosting.** Runs on common cPanel hosting,
which is cheap if the owner already rents it. Trade-offs: PHP is not set up on
the owner's PC, and the app-like feel of the reference takes more work.

Off-the-shelf CRMs were not considered: the owner asked to create their own
with this specific look.

The owner chose A, with hosting decided when the app is ready.

## 10. How it is built (designer's calls)

- **App:** Next.js with React and TypeScript; server-side code in the same app.
- **Styling:** Tailwind CSS, with a small set of shared components (panel,
  card, pill button, icon button, stage bar, tabs, avatar, list card) built to
  match the reference.
- **Database:** PostgreSQL, accessed through Drizzle ORM with versioned
  migrations.
- **Sign-in:** email and password, with sessions kept in the database, using
  the Better Auth library with public sign-up switched off.
- **Files:** behind one small storage interface with two implementations: a
  local folder (for the owner's PC and hosts with a disk) and an S3-compatible
  bucket (for hosts without one). Chosen by configuration.
- **PDF:** generated on the server.
- **Daily job:** one protected address in the app that, when called, creates
  the due-tomorrow, due-today and overdue reminders and sends morning emails.
  The host's scheduler calls it; on the owner's PC it is run by a command.
  Recurring tasks do not need it: the next occurrence is created when the
  current one is completed.
- **Email:** optional, through any SMTP service set in configuration. With no
  email configured, the morning-email switch is hidden.
- **Configuration:** secrets and host-specific values come from environment
  variables, never from the code.
- **Local development:** PostgreSQL in Docker on a port that does not clash
  with the PostgreSQL already installed on the owner's PC; pnpm as the package
  manager.
- **Tests:** automated tests for the rules in section 8 and for permissions
  (run against a real PostgreSQL), plus browser tests for the main journeys:
  sign in, lead to client, project through its stages, task done, invoice to
  paid, and a member being refused money.
- **Hosting:** must not rely on a host's free plan that forbids business use
  (Vercel's Hobby plan does). The app ships with a container definition so it
  can run on any host that runs containers or Node.

## 11. Constraints

- The owner's PC runs Windows 11 with Node 22, pnpm, Docker Desktop and
  PostgreSQL 18 installed. Docker Desktop is installed but was not running
  when checked.
- Assumed team size: up to about 20 people. Nothing in the design needs more
  than one app instance.
- It should fit on free hosting to start: about 500 MB of database and 1 GB of
  files.
- The owner prefers to answer questions by choosing from options.

## 12. Build order

Each phase ends with a working app the owner can open and try.

1. **Foundation:** project setup, sign-in, team and roles, the three-panel
   shell and its look, clients and contacts.
2. **Work:** projects with stages, tasks, My Work, Home, search, activity.
3. **Sales:** leads, the pipeline, winning a lead into a client.
4. **Money:** invoices, PDF, payments, money totals for admins, and the tests
   proving members cannot reach money.
5. **Working together:** comments, files, recurring tasks, bell reminders,
   morning email.
6. **Going online:** choose hosting with the owner, deploy, set up backups,
   create the first admin, write a short how-to for the owner.

Money is admin-only from phase 2 onward (project budget appears there), so the
permission plumbing is built in phase 1.

## 13. Left to the builder

- The exact database tables and columns.
- Component structure and file layout.
- Exact colours, spacing and gradients, matched by eye to the reference.
- Which library renders the PDF and which icon set is used.
- How search is implemented, as long as it is fast at this size.
- Exact wording of labels, empty states and error messages.
- Library versions: use the current stable releases and follow their current
  documentation.

## 14. Calls the owner should check

These were not asked directly. Each is easy to change now and harder later.

1. The app is named "Rapid Tech CRM".
2. The stage names for each service type (section 7.7).
3. A lead's estimated value counts as money and is hidden from members.
4. One currency for the whole business.
5. Admins create accounts with a temporary password; no invitation emails and
   no "forgot password" email.
6. Only admins can delete leads, clients and projects.
7. Members can create and edit everything that is not money.
8. Email reminders are one morning summary, and are optional.
9. English only, light theme only. (Night mode was added on 23 December 2026:
   see `2026-12-23-night-mode-design.md`.)
10. Sending an invoice to a client happens outside the CRM (download the PDF,
    send it yourself).
11. A recurring task has one open copy at a time. The next one appears when
    the current one is done; missed ones do not pile up.
12. An invoice gets its number when it is marked as sent, not while it is a
    draft. Settings has a "next invoice number" so numbering can continue from
    what the business uses today.
13. A payment recorded by mistake can be deleted by an admin. An invoice can
    be voided only when it has no payments.
14. Winning a lead can create a new client or link to an existing one. A won
    or lost lead can be reopened.
