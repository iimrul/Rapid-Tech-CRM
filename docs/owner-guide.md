# Rapid Tech CRM: the owner's guide

How to run the CRM now that it is online. No programming needed; where a command is given, copy
it into PowerShell on this PC (or press its Run button).

**The CRM's address:** `https://YOUR-ADDRESS.duckdns.org` (the address chosen when it went
online; it is also in `SITE_ADDRESS` on the server).

## Where everything lives

- **The CRM itself** runs on your server at Oracle Cloud (Singapore). Your team uses it in a
  browser, on a computer or a phone. Nothing needs installing.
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

  To have Windows do it every morning: open **Task Scheduler → Create Basic Task**, name it
  "CRM backup copy", choose **Daily** at 09:00, **Start a program**, program `pwsh`, arguments
  `-NoProfile -File "E:\Rapid Tech CRM\scripts\backup-pull.ps1"`. The PC needs to be on at that
  time (a missed day is caught up the next time it runs).

  Look in `storage\backups` now and then: the newest files should be from last night. If the
  server stops making backups, or cannot be reached, the copy fails and says why, and Task
  Scheduler shows the task's **Last Run Result** as something other than "The operation completed
  successfully". Get help then, and show them this, from PowerShell:

  ```powershell
  ssh rapid-tech-crm "systemctl status rapid-tech-crm-backup.service --no-pager"
  ```
- **At Oracle:** the server's whole disk is also copied by Oracle's own backup policy, set when
  the CRM went online.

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

When a change has been made and committed on this PC:

```powershell
pwsh scripts/deploy.ps1
```

It sends the code to the server, builds it there, updates the database and starts the new
version, then checks the site answers. It takes a few minutes; the CRM is unavailable for a few
seconds while the new version starts. Only committed work goes online. Its last line is
`Live: https://…` when all went well; anything else means the new version is not online.

Each time, it also fetches the latest security fixes for the database and the web server
programs the CRM runs on, so put the CRM online again every month or two even with no changes.

## What "free" means at Oracle

The server is in Oracle's **Always Free** allowance, which costs nothing: an Ampere A1 server of
up to 2 processor cores and 12 GB of memory, 200 GB of disk and five disk backups. (Oracle halved
the server part in 2026; a server made larger than the allowance is charged for or switched off.)

- Oracle may take back an Always Free server that looks **idle** for a week (for example, its
  processor busy less than 20% of the time). A small team's CRM is often that quiet. Upgrading the
  Oracle account to **Pay As You Go** is the usual way to keep such a server (Oracle's own page
  does not promise it), and Always Free resources stay free on it: you pay only for paid extras,
  if you ever add any. Set a budget alert (for example $1) in Oracle's
  billing pages so nothing paid goes unnoticed.
- The free DuckDNS address is fine to start with. A domain of your own (about $10 a year) looks
  more professional; moving to one later is a small job.

## If the site is down

1. Try it from another network, such as your phone on mobile data.
2. Restart the CRM. In PowerShell on this PC:

   ```powershell
   ssh rapid-tech-crm "cd /srv/rapid-tech-crm/app/deploy && docker compose restart"
   ```

3. Still down: restart the whole server in the Oracle console (**Compute → Instances →** the
   server **→ Reboot**). The CRM starts by itself with the server.
4. Still down: get help, and show them the CRM's own log:

   ```powershell
   ssh rapid-tech-crm "cd /srv/rapid-tech-crm/app/deploy && docker compose logs --tail 100"
   ```

The server installs security updates by itself, and restarts at 04:00 when an update needs it.

## If the server is lost

The data survives in the backups on this PC (`storage\backups`). To start again:

1. Create a new server at Oracle as before: **Compute → Instances → Create instance**, shape
   **VM.Standard.A1.Flex**, image **Ubuntu 24.04**, with this PC's public key
   (`.ssh\rapid_tech_crm_oracle.pub` in your user folder). Allow ports 80 and 443 in its
   network's security list.
2. Point the DuckDNS address at the new server's public IP address, and put that IP address in
   this PC's SSH settings (`.ssh\config` in your user folder, under `Host rapid-tech-crm`).
3. In PowerShell, in this folder, set the new server up and put the CRM on it:

   ```powershell
   pwsh scripts/deploy.ps1 -Setup -Site YOUR-ADDRESS.duckdns.org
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
