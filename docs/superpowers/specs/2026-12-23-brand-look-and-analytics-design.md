# The Rapid Tech look, and Analytics: design

23 December 2026. Follows the night-mode design of the same day.

## 1. Intent

The owner looked at the CRM beside the Rapid Tech logo and said the screens do
not match the brand, and that the CRM needs analytics. He supplied a reference
picture: white cards on a pale page, small "+4 / −8%" chips that compare this
month with the last one, a chart-led overview and a tidy table.

The CRM's lime and teal came from the first reference picture, not from the
logo. The logo is a vivid blue (`#0063FD`; `#3A86FF` where it sits on dark)
with navy and white. So the look moves to the logo's colours, and the numbers
the CRM already holds are drawn as charts.

## 2. What the owner decided

- **How far the look goes:** brand colours and cleaner cards. The side menu
  and the three panels stay where they are.
- **Analytics:** Money (admins only), Work and Team. Not Sales, for now.
- **Forecast:** none. Real numbers only.
- **Who designs it:** the builder; no outside design service.

## 3. Goals

1. Every screen is in the Rapid Tech colours, in day mode and in night mode:
   blue is the one strong colour, navy is the ink, the page is pale.
2. Cards are white with a hairline edge on a pale page, as in the picture.
3. A new **Analytics** screen, reached from the side menu, with three parts:
   - **Money** (admins only): invoiced and received per month; what is
     outstanding and overdue now; the clients invoiced the most.
   - **Work**: tasks finished per week; active projects by kind of work and
     by stage; tasks overdue now.
   - **Team**: for each person, open tasks, overdue tasks and tasks finished.
4. The period is chosen at the top of Analytics: the last 3, 6 or 12 months
   (this month so far and the months before it). Six is where it starts.
5. Figures for "this month" carry a chip that compares them with last month,
   on Analytics and on Home.
6. Text stays readable: 4.5 to 1 against what is behind it (3 to 1 for large
   text), in both modes, on every screen. This time the day look is held to
   it as well, and the three faint places the night-mode check found in the
   day look (section 11 of that design) are put right by the new colours.
7. It works on a phone.

## 4. Non-goals

- Moving the menu to tabs along the top, or any other change of layout.
- Sales analytics (leads, win rate), forecasts, AI advice.
- Choosing any two dates, comparing two periods side by side, or opening a
  chart's bar to see what is in it.
- Downloading a chart or its figures.
- Changing the logo artwork, invoice PDFs or emails.
- New kinds of data. Analytics only counts what the CRM already records.

## 5. Anti-goals

- **Money reaching a member.** Not on the screen, not in the page's data, not
  through a link. A member's Analytics has no Money part at all.
- A figure on Analytics that disagrees with the same figure on Invoices or
  Home.
- A screen that is all one blue. Green, red and amber keep their meanings
  (good, bad, needs attention), and people's initials keep their soft colours.
- A chart that can only be read by hovering, or only by colour.
- A comparison that misleads: a month that has just begun set against the
  whole of the month before.

## 6. Constraints

- The colours stay in the two lists in `src/app/globals.css`, day and night.
  A screen never names a colour by number.
- The readability check from night mode (`e2e/contrast.ts`) is the limit. It
  now runs in both modes, with no list of exceptions.
- Every page and every figure checks the signed-in person on the server.
  Money figures are worked out only for an admin.
- Months, weeks and "today" follow the business's time zone, as the rest of
  the CRM does.
- Tests first: the rules in vitest, the screens in Playwright at desktop and
  phone size.
- The data is small (a handful of people, hundreds of records), so figures
  are counted when the page is opened. Nothing is stored for Analytics, and
  nothing changes in the database.

## 7. Approaches

**For the look**

1. **Rename the colours for what they do, and give them brand values**
   (chosen). `lime` and `teal` become names like `brand` and `brand-soft`;
   the two lists get their new values; the shared pieces (card, panel, badge,
   button, stage bar, tabs, menu) are restyled once and every screen follows.
   More files change than in 2, but the names stay true.
2. Keep the names and change only the values. The smallest change, but the
   code would then say "lime" for something blue, and the next person to
   touch it would be misled.
3. Bring in a ready-made set of components. Everything would be restyled at
   once to someone else's design, with a large new dependency, for a look
   that needs a change of colour and of card edges.

**For the charts**

1. **Drawn by the CRM itself** (chosen): each chart is plain shapes worked
   out on the server from the figures, with the figures also given as a
   table for a screen reader. Four simple bar charts do not need a library,
   and nothing extra is sent to the browser.
2. A chart library. It gives hover effects and animation, and adds a large
   download and a browser-only drawing step for charts this simple.

**For the figures**

1. **Counted when the page opens** (chosen). Always up to date, and nothing
   new to keep in step.
2. Worked out each night by the daily job and stored. Only worth it with far
   more data; it would also be a day behind.

## 8. How it is built (designer's calls)

### 8.1 The colours

Starting values. The readability check and real pictures decide the final
ones, as they did for night mode.

| Role | Day | Night | Used for |
| --- | --- | --- | --- |
| page | `#EEF2F8` | navy-black | behind everything |
| panel | `#F7F9FC` | a step lighter | the menu, list and record areas |
| card | `#FFFFFF`, hairline edge | a step lighter still | cards |
| ink | `#0E1726` | near white | text |
| ink-soft | slate grey | pale grey | labels and hints |
| line | `#DCE3EE` | dark slate | edges and dividers |
| brand | `#0063FD` | the logo's `#3A86FF` | main buttons, the current stage, links, a chart's main bars |
| brand-deep | darker blue | lighter blue | blue text on a pale blue background |
| brand-soft | `#E1ECFF` | deep navy-blue | the selected menu entry, list card and tab |
| good / bad / attention | green / red / amber | lighter of each | chips, overdue, due soon |

**Final values** (after the readability check and the pictures; the
stylesheet, `src/app/globals.css`, is the one place they are kept):

| Role | Day | Night | Used for |
| --- | --- | --- | --- |
| page | `#EEF2F8` | `#0B1220` | behind everything |
| panel | `#F7F9FC` | `#111A2C` | the menu, list and record areas |
| card | `#FFFFFF` | `#18233A` | cards, with a hairline edge |
| ink | `#0E1726` | `#EEF2F8` | text |
| ink-soft | `#4F5A6E` | `#A9B4C7` | labels, hints, the hint in an empty field |
| line | `#DCE3EE` | `#2A3650` | edges and dividers |
| brand | `#0063FD` | `#3A86FF` | main buttons, the current stage, links |
| brand-deep | `#0047B8` | `#9CC2FF` | blue text on pale blue; the main button under the pointer |
| brand-soft | `#E1ECFF` | `#16305F` | whatever is selected: menu entry, list card, tab |
| on-solid | `#FFFFFF` | `#0B1220` | lettering on a solid blue, green or red |
| good | `#0E6540` | `#6FD3A2` | done, paid, more than last month |
| attention | `#834F00` | `#F0B45A` | needs attention |
| danger | `#AE2727` | `#F29494` | overdue, errors, less than last month |
| wash | `#E4EDFF` | `#14254A` | the wash behind a record, fading to the panel colour |
| chart | `#0063FD` | `#6FA8FF` | a chart’s bubbles and bars |
| focus | `#0E1726` | `#EEF2F8` | the ring that shows where the keyboard is |
| scrim | `#0E1726` | `#000000` | the veil behind a dialog |
| brand-panel | `#0B1730` | `#0B1730` | the panel behind the white logo on the sign-in screen |

Green, amber and red are darker by day than first drawn, and the soft text is
a darker slate, so that each reads at 4.5 to 1 or better on its own pale chip
as well as on a card. Everything a chart draws is one blue, 5 to 1 against the
card by day and 6.5 to 1 at night; two kinds of column are told apart by their
form, outlined and filled, not by a second shade.

- **Selected things are quiet.** The selected menu entry, list card and tab
  are pale blue with blue text, where today they are a solid lime block.
  Solid blue is kept for the one main button of a screen.
- **The main button is blue with white lettering** (today it is black). At
  night the blue is the logo's lighter one, and white on it is too faint
  (3.5 to 1), so there the lettering is dark navy.
- **Amber** is added for "needs attention". No screen gains a new marker for
  it; it is there for what Analytics and later work need.
- **The colour wash** behind a record, from lime through cream to pink,
  becomes a quiet wash from pale blue to the panel colour.
- **Lime and teal go completely**, and with them the "stays bright at night"
  rule for lime cards. People's initials keep their soft colours and still
  stay bright at night.
- The typeface stays Outfit.
- **One brand detail:** the comparison chips use a small arrow, up-right or
  down-right, echoing the arrow in the logo.

### 8.2 Analytics

- One screen at `/analytics`, in the side menu under Home and My Work, for
  everyone. Parts in this order: Money (admins only), Work, Team.
- The period is in the address (`?months=3`, `6` or `12`), so a link or a
  reload keeps it. Anything else there means 6.
- **Money:** four figures (invoiced this month, received this month,
  outstanding now, overdue now); a chart with two bars per month, invoiced
  and received; the five clients invoiced the most in the period, each with
  what was invoiced and what was received. An invoice counts in the month of
  its issue date, a payment in the month of its date. Drafts and void
  invoices are not counted, as on Invoices.
- **Work:** four figures (tasks finished this month, open tasks, overdue
  tasks, active projects); a chart of tasks finished per week; active
  projects by kind of work; active projects by stage.
  - *Weeks are counted back from today:* each bar is seven days and the last
    one ends today, so no bar is a part week and it does not matter which
    day the business's week starts on. The chart always shows the last
    twelve weeks, whatever period is chosen, and says so in its heading;
    each bar is labelled with its first day.
  - *By stage* is one small chart for each kind of work, because each kind
    has its own five stage names.
- **Team:** one row per active person: open tasks, overdue tasks, tasks
  finished in the period, with a bar for open work so an overloaded person
  stands out. Sorted by most open work. A task belongs to the person it is
  assigned to. A person who has been switched off has no row; their open
  tasks still count in the Work figures.
- **Comparison chips:** this month so far against the same days of last
  month (the 1st to the 23rd against the 1st to the 23rd; on the 31st,
  against all of a shorter month). Green with an
  up arrow for more, red with a down arrow for less, grey for no change.
  When last month's figure is zero the chip shows the difference as a number,
  not a percentage. For overdue figures no chip is shown.
- **Home** gains the same chip on "Received this month" (admins), a
  "Tasks finished this month" figure for the whole business (the same
  figure as on Analytics) with its chip, and a link to Analytics.
- Each chart has a heading, labelled axes, a legend where there are two
  kinds of bar, the figure printed on or above each bar where there is room,
  and the same figures as a table for a screen reader. An empty period says
  so in words.
- **As built, after the review:** a chart writes a figure on its tallest and
  its latest bar only (one kind of bar) and leaves the rest to the scale and
  the table; the labels under a crowded chart are thinned by the room the
  chart has (every third, every second, or all); the month chart names the
  month still under way beside its title ("Dec so far"); and every screen
  with charts is measured at 360, 412, 768, 1024, 1280 and 1440 px for
  anything wider than the screen or running together.
- **Changed after the first version, at the owner's request** (a picture of a
  dashboard whose chart is made of round bubbles): the two upright charts are
  columns of bubbles instead of bars. The sideways bars stay bars.
  - One bubble is one round amount, chosen so that the tallest column has at
    most 14 and never a part of a task. What is left over is a smaller bubble
    with its share of the area. The chart says what a bubble stands for
    ("1 bubble = 500") unless that is simply one.
  - Invoiced is outlined and received is filled, in the one blue.
  - The column pointed at, tapped, or reached with the arrow keys stays bright
    while the others step back; a small card gives its exact figures and a
    dashed line leads to its place on the scale. No figure is only there: the
    table under the chart has every one.
  - On a touch screen a finger still slides and zooms the page from a chart. A
    tap picks a column, a sideways slide goes from one to the next, and a tap
    somewhere else puts the card away.
  - Not taken from the picture: projected figures (section 2), the drop-downs
    (the period buttons do that) and the download button (section 4).

### 8.3 Night mode

The night list is redone in the same roles: navy-tinted darks, and the logo's
lighter blue as the brand colour. The switch and how the look is chosen do
not change.

## 9. Left to the builder

- The exact colour values, checked by the readability check in both modes
  and by looking at real pictures at desktop and phone size.
- The names of the renamed colours and the order of the renaming.
- How each chart is laid out on a phone.
- The queries. They must give the same totals as Invoices and Home.

## 10. Calls the owner should check

1. Lime and teal go completely. Blue is the one strong colour.
2. Selected things turn pale blue with blue text, not a solid bright block.
3. The main button turns blue (it is black today).
4. Analytics is one screen in the side menu that everyone can open; only
   admins get its Money part.
5. "This month" is compared with the same days of last month.
6. The period is the last 3, 6 or 12 months. No free choice of dates.
7. Charts are drawn by the CRM itself: plain bars, no hover effects.
   *Changed since at the owner's request:* the two upright charts are now
   columns of bubbles that show a column's exact figures (8.2).
8. Invoice PDFs and emails keep their present look.
9. Weeks are counted back from today (seven days ending today, then the
   seven before), not Monday to Sunday or Sunday to Saturday; the weekly
   chart always shows twelve of them.
10. The top clients are ranked by what was invoiced, with what they paid
    beside it.
11. "Tasks finished this month" on Home is the whole business's figure, not
    only the signed-in person's.
12. At night the blue button has dark lettering, so that it stays readable.

## 11. Checked by a second reader

A second reader went through this design as someone who would have to build
from it. Their four questions (whose tasks Home counts, how stages of
different kinds of work are shown together, how the top clients are ranked,
which day a week starts on) are answered above as the designer's calls:
items 9 to 12 of the list, and the notes under Work in 8.2.
