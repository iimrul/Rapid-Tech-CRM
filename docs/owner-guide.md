# Rapid Tech CRM: the owner's guide

How to run the CRM now that it is online. No programming needed; where a command is given, copy
it into PowerShell on this PC (or press its Run button).

**The CRM's address:** `https://rapidtechcrm.duckdns.org` (online since 22 December 2026; the
name is kept at duckdns.org, under the Google account you signed in with there).

## Where everything lives

- **The CRM itself** runs on your server at Oracle Cloud (Mumbai). Your team uses it in a
  browser, on a computer or a phone. Nothing needs installing. The server is a permanent free
  one: see "The server" below.
- **Your data** (clients, leads, projects, tasks, invoices, attached files) lives on that server.
  It is backed up there every night, and you can keep a second copy on this PC (see Backups).
- **The code** lives on this PC, in `E:\Rapid Tech CRM`, and on GitHub. It holds no data and no
  passwords.

## Signing in

Go to the address and sign in with your email and password.

After 5 wrong passwords for one email from one place (one office or home connection), sign-in for
that email from that place pauses for 15 minutes. This stops anyone guessing passwords, and
someone guessing from elsewhere does not lock you out of your own office. Wait, or ask an admin
to reset your password, which ends the pause at once. (Sign-in also pauses after 20 wrong tries
from one place, or 20 for one email from all places together.)

**Your own account, once.** The CRM starts with nobody in it. This creates the first admin; it
asks for your name, your email and a password (not shown while you type it). In PowerShell on
this PC:

```powershell
ssh -t rapid-tech-crm "cd /srv/rapid-tech-crm/app/deploy && docker compose run --rm app node_modules/.bin/tsx scripts/create-admin.ts"
```

Everyone else is added from inside the CRM (see Your team).

## Night mode

The menu under your initials, top right, has **Night mode**. It turns every screen dark, and the
same entry then reads **Day mode**. Each phone or PC remembers its own choice, so a phone can be
dark while the office PC stays light. A device on which nobody has used the switch follows its
own setting: if that phone or PC is set to dark, so is the CRM. Invoice PDFs and emails always
look the same.

The choice is kept by each browser, not by your account. If someone clears the saved data their
browser keeps for the CRM's address, that browser goes back to following the device.

## Analytics

**Analytics** is third in the menu, under My Work. It shows how the business is doing, in three
parts:

- **Money** (admins only): what was invoiced and received this month, what is outstanding and
  overdue, a chart of invoiced and received by month, and the clients invoiced most. A member
  never sees this part, and nothing about money is sent to their screen.
- **Work** (everyone): tasks finished this month, open and overdue tasks, active projects, a
  chart of tasks finished each week, and the active projects by kind of work and by stage.
- **Team** (everyone): for each active person, their open tasks, how many of those are overdue,
  and how many they finished.

Good to know:

- **3 months, 6 months, 12 months** at the top changes how far back the month chart, the top
  clients and the team's "finished" count look. The address changes with it, so a view can be
  bookmarked or sent to a colleague.
- **The small arrow beside "this month"** compares it with the same days of last month: on the
  10th, the 1st to the 10th of this month against the 1st to the 10th of the last. Up is more,
  down is less. When last month had nothing, it shows the plain difference instead of a percent.
- **Reading the bubble charts:** each column is a month or a week, and the taller it is, the more
  there was. Where one bubble stands for more than one, the chart says how much ("1 bubble =
  500"); a smaller bubble on top is the part left over. In the money chart, outlined bubbles are
  what was invoiced and full ones what was received.
- **Point at a column, or tap it on a phone,** to see its exact figures. On a phone they stay until
  you tap somewhere else, and you can slide a finger sideways along the chart to go from one
  column to the next. With the keyboard, press Tab until the chart has a ring around it, then use
  the left and right arrow keys.
- **Weeks are counted back from today:** the last column is the seven days ending today, the one
  before it the seven days before that, for twelve weeks.
- **The last column of the month chart is this month so far**, and the chart says so beside its
  title ("Dec so far"). Early in a month it is short because the month has only begun.
- On a narrow screen a chart writes a date under every second or third column, to keep them apart;
  **Show the figures** has every one.
- **Only sent invoices count** as invoiced: drafts and void invoices count for nothing, as on the
  Invoices screen. Received is by the date of each payment.
- Under each chart, **Show the figures** opens the same numbers as a table.
- Home has the same "tasks finished this month" figure in its **This month** card, with a link
  to Analytics.

## First steps: Settings

Open **Settings** (admins only):

- **Business:** name, address, phone, email, tax number, and your logo, which goes on invoices.
- **Money:** currency code `BDT` and symbol `৳`, the usual tax %, and the payment instructions
  printed on every invoice.
- **Invoices:** leave the prefix empty and set **Next invoice number** to `1363`. Invoices are
  then numbered with the year they are dated and a count that keeps going: 2026-1363,
  2026-1364, then 2027-1365 in January. Settings shows the next number as you type.
- **Time zone:** Asia/Dhaka, so "today", "due" and "overdue" follow Bangladesh time.

## Your team

**Team → Add person:** their name, email, role and a temporary password.

- An **admin** sees and handles everything, money included.
- A **member** works with clients, leads, projects and tasks, but never sees money: no
  invoices, payments, budgets or values.

Give them the temporary password in person or by phone (not in the same email as the address).
They choose their own password the first time they sign in.

- Forgot their password: **Team →** their menu **→ Reset password**, with a new temporary one.
- Leaving: **Team →** their menu **→ Deactivate**. They are signed out everywhere at once and
  cannot sign in again. Their work stays. **Reactivate** brings them back.

## Every morning

At 08:00 (Dhaka time) the CRM puts reminders on each person's bell for tasks due tomorrow, due
today and overdue. (A repeating task gets its next copy as soon as it is marked done.)

It can also send each person a morning email with their day. That needs an email account for the
CRM to send from (for example a mailbox at your domain, or a free mail service's SMTP). When you
have one, ask for help to put its settings (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`,
`MAIL_FROM`) into the server's settings file, `/srv/rapid-tech-crm/.env`, then put the CRM live
again (below). Without them everything else works the same.

## Backups

- **On the server, every night at 02:30:** the database and the attached files are saved into
  `/srv/rapid-tech-crm/backups`. The last 14 nights are kept.
- **On this PC:** this copies the newest backup into `storage\backups` in this folder and keeps
  the newest 30:

  ```powershell
  pwsh scripts/backup-pull.ps1
  ```

  Windows does it every morning at 09:00: the task **CRM backup copy** in Task Scheduler, set up
  on 22 December 2026. If the PC is off or asleep at 09:00, it runs when the PC is next on. It
  runs with no window on the screen, and writes how each run went into `copy-log.txt`, beside
  the copies. (To make it again, on another PC for example: **Task Scheduler → Create Basic
  Task**, **Daily** at 09:00, **Start a program**, program `conhost.exe`, arguments
  `--headless pwsh -NoProfile -File "E:\Rapid Tech CRM\scripts\backup-pull-daily.ps1"`.)

  Look in `storage\backups` now and then: the newest files should be from last night. If the
  server stops making backups, or cannot be reached, the copy fails and the last line of
  `copy-log.txt` says why. (Task Scheduler's **Last Run Result** reads as a success every time
  for this task, because it runs without a window; the log is the place to look.) Get help then,
  and show them the log's last lines and this, from PowerShell:

  ```powershell
  ssh rapid-tech-crm "systemctl status rapid-tech-crm-backup.service --no-pager"
  ```
- **At Oracle, early every Friday:** Oracle copies the server's whole disk and keeps each copy for
  four weeks (the free allowance is five copies). The first is due on Friday 25 December 2026. The
  Oracle console lists them under **Storage → Block Storage → Boot Volume Backups**. They are for
  the day the whole server is lost; the two backups above are newer and easier to put back, so
  keep the copy on this PC going.

The `storage` folder never goes to GitHub: backups hold your data.

**Putting a backup back** replaces everything in the CRM with that night's copy. It is rarely
needed; ask for help, or on the server run (with the backup's date and time):

```
sudo bash /srv/rapid-tech-crm/app/deploy/restore.sh 2026-12-22_0230
```

It checks that the backup can be read, asks you to type `yes`, and first keeps a backup of the
CRM as it is at that moment. That backup's date and time are printed after "Backed up:"; running
the same command with them undoes the restore. If it stops halfway (a lost connection, for
example), the CRM stays switched off: run the same command again.

## Putting a new version online

When a change has been made and committed on this PC, open **Docker Desktop**, wait until it says
it is running, and then:

```powershell
pwsh scripts/deploy.ps1
```

It builds the new version on this PC (the free server has too little memory for that), sends the
server what has changed, updates the database, starts the new version and checks that the site
answers. That takes about 5 minutes, or about 12 when the programs the CRM is made with have
changed too, because much more then goes over your internet line. The CRM is unavailable for
about 10 seconds of that, while the new version starts. Only committed work goes online.

Its last line is `Live: https://…` when all went well; anything else means the new version is not
online. A new version that starts but does not answer is taken off again after about 3 minutes,
and the server puts the one before it back by itself.

Each time, it also fetches the latest security fixes for the database and the web server
programs the CRM runs on, so put the CRM online again every month or two even with no changes.

## The server

Since the evening of 23 December 2026 the CRM runs on one of Oracle's **permanent free servers**. It
costs nothing, now and after Oracle's trial ends on 19 January 2027. (For its first day the CRM ran
on a temporary server, paid from the $300 trial credit, because Oracle had no free one left. That
server has been deleted.)

- At Oracle it is named `rapid-tech-crm-permanent`: type VM.Standard.E2.1.Micro, an eighth of a
  processor core, 1 GB of memory, a 100 GB disk.
- It is a small server, and enough for a small team. In a test with three people working at once,
  most clicks took half a second to one and a half seconds, and the first page after signing in
  about three and a half. With ten people opening pages without a pause, a page took about five.
- What slows it down most is several big files at once: while three files of 25 MB came in together,
  a page took 25 seconds. Upload big files one after another.

**This PC still asks Oracle for a larger free server, every 5 minutes**, while it is on, awake and
you are signed in to Windows (not while it sleeps), and stops at the first yes. You chose that on
23 December 2026: the larger kind has 2 processor cores and 12 GB of memory, and Oracle's free
allowance covers one of it beside the small one. It would be named `rapid-tech-crm-permanent-large`.
Its 100 GB disk and the small server's 100 GB together use all 200 GB of the free disk.

- When Oracle says yes, a file appears on your Desktop: **Rapid Tech CRM - free server ready**.
  Tell whoever looks after the CRM. It can then be moved the way it was moved on 23 December: a last
  backup, put back on the new server, and the address pointed there. That time the CRM was offline
  for a little over a minute. (To try first: the larger kind has another sort of processor, and the
  CRM has not been built for that yet.)
- It is made of three things, all removable at any time. The task **Rapid Tech CRM - ask Oracle
  for the free server** in Windows' Task Scheduler. The script `scripts\free-server-retry.ps1`
  in this folder. And, in the folder `.oci` in your user folder: its settings, its list of every
  try (`rapid-tech-crm-free-server.log`) and an access key to your Oracle account. The key's
  other half is at Oracle under **Profile → My profile → Tokens and keys → API keys**; deleting
  it there switches the key off.
- To stop it: open **Task Scheduler**, find the task by its name, and **Disable** or **Delete**
  it.

## What "free" means at Oracle

The server is in Oracle's **Always Free** allowance, which costs nothing: up to two small servers
of 1 GB each, an Ampere A1 server of up to 2 processor cores and 12 GB of memory, 200 GB of disk
between them and five disk backups. (Oracle halved the A1 part in 2026; a server made larger than
the allowance is charged for or switched off.)

- **Oracle may take back a free server that looks idle**: for a week, both its processor and its
  network are used less than 20%. A small team's CRM is often that quiet. Oracle's page does not
  say whether such a server is only stopped or removed. Both are covered below: see "If the site is
  down" and "If the server is lost". Your data is then in the copies on this PC, one more reason to
  keep those going.
- Upgrading the Oracle account to **Pay As You Go** is the usual way to keep such a server
  (Oracle's own page does not promise it), and Always Free resources stay free on it: you pay only
  for paid extras, if you ever add any. Set a budget alert (for example $1) in Oracle's billing
  pages so nothing paid goes unnoticed.
- The free DuckDNS address is fine to start with. A domain of your own (about $10 a year) looks
  more professional; moving to one later is a small job.

## If the site is down

1. Try it from another network, such as your phone on mobile data.
2. Restart the CRM. In PowerShell on this PC:

   ```powershell
   ssh rapid-tech-crm "cd /srv/rapid-tech-crm/app/deploy && docker compose restart"
   ```

3. Still down: look at the server in the Oracle console (**Compute → Instances →**
   `rapid-tech-crm-permanent`). If it says **Stopped**, press **Start**; if it says **Running**,
   press **Reboot**. The CRM starts by itself with the server, in about two minutes. If the server
   is not there any more, see "If the server is lost".
4. Still down: get help, and show them the CRM's own log:

   ```powershell
   ssh rapid-tech-crm "cd /srv/rapid-tech-crm/app/deploy && docker compose logs --tail 100"
   ```

The server installs security updates by itself, and restarts at 04:00 when an update needs it.

## If the server is lost

The data survives in the backups on this PC (`storage\backups`). To start again:

1. Create a new server at Oracle as before: **Compute → Instances → Create instance**, shape
   **VM.Standard.E2.1.Micro** (the small free kind, which the CRM runs on now), image
   **Ubuntu 24.04**, a boot volume of 100 GB, on the network `rapid-tech-crm-net`, whose ports 80
   and 443 are already open, with this PC's public key (`.ssh\rapid_tech_crm_oracle.pub` in your
   user folder).
2. Point the DuckDNS address at the new server's public IP address, and put that IP address in
   this PC's SSH settings (`.ssh\config` in your user folder, under `Host rapid-tech-crm`).
3. With Docker Desktop running, in PowerShell, in this folder, set the new server up and put the
   CRM on it (about 15 minutes the first time):

   ```powershell
   pwsh scripts/deploy.ps1 -Setup -Site rapidtechcrm.duckdns.org
   ```

   ```powershell
   pwsh scripts/deploy.ps1
   ```

4. Send the newest backup to it (both files, the same date and time), then put it back:

   ```powershell
   scp storage/backups/crm-2026-12-22_0230.dump storage/backups/files-2026-12-22_0230.tar.gz rapid-tech-crm:/srv/rapid-tech-crm/backups/
   ```

   ```powershell
   ssh -t rapid-tech-crm "sudo bash /srv/rapid-tech-crm/app/deploy/restore.sh 2026-12-22_0230"
   ```

Everyone signs in again with their usual password.
