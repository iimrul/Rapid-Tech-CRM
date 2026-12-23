import Link from 'next/link';
import { BarList } from '@/components/charts/bar-list';
import { ColumnChart } from '@/components/charts/column-chart';
import { barPercent } from '@/components/charts/scale';
import { Card } from '@/components/ui/card';
import { CountTile } from '@/components/ui/count-link';
import { Panel } from '@/components/ui/panel';
import { Tabs } from '@/components/ui/tabs';
import { changeOf, PERIODS, periodOf, type Period } from '@/lib/analytics';
import { cn } from '@/lib/cn';
import { formatAmount, type Currency } from '@/lib/currency';
import { SERVICE_TYPE_LABELS, SERVICE_TYPES, STAGES } from '@/lib/project-stages';
import {
  moneyFigures,
  teamFigures,
  workFigures,
  type MoneyFigures,
  type TeamRow,
  type WorkFigures,
} from '@/server/analytics/service';
import { canSeeMoney } from '@/server/auth/permissions';
import { requireViewer, type Viewer } from '@/server/auth/viewer';
import { getSettings } from '@/server/settings/service';
import { businessTimeZone, businessToday } from '@/server/today';

export const metadata = { title: 'Analytics' };

/** Given twice in the address, the first one counts. */
const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/** A count on a chart's scale: whole numbers only. */
const whole = (value: number): string => (Number.isInteger(value) ? String(value) : '');

const SHORT = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
/** An amount on a chart's scale, in few letters: 1.5K, 20M. */
const shortAmount = (minor: number): string => SHORT.format(minor / 100);

// How the business is doing: money (admins only), work and the team. The
// figures are counted on the server each time the page is opened; the period
// is in the address, so a view can be bookmarked or sent to a colleague.
export default async function AnalyticsPage({ searchParams }: PageProps<'/analytics'>) {
  const viewer = await requireViewer();
  const period = periodOf(first((await searchParams).months));
  const [today, timeZone] = await Promise.all([businessToday(), businessTimeZone()]);

  const [work, team, money] = await Promise.all([
    workFigures(viewer, today, timeZone),
    teamFigures(viewer, today, timeZone, period),
    // Only an admin's page works out, names or carries anything about money.
    canSeeMoney(viewer) ? moneyOf(viewer, today, period) : null,
  ]);

  return (
    <Panel tone="wash" className="flex flex-1 flex-col gap-8 p-5 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-medium">Analytics</h1>
        <Tabs
          label="Period"
          tabs={PERIODS.map((months) => ({
            id: String(months),
            label: `${months} months`,
            href: `/analytics?months=${months}`,
          }))}
          activeId={String(period)}
        />
      </div>

      {money ? <Money {...money} period={period} /> : null}
      <Work work={work} />
      <Team team={team} period={period} />
    </Panel>
  );
}

async function moneyOf(viewer: Viewer, today: string, period: Period) {
  const [figures, settings] = await Promise.all([
    moneyFigures(viewer, today, period),
    getSettings(viewer),
  ]);
  return { figures, currency: { code: settings.currencyCode, symbol: settings.currencySymbol } };
}

const SECTION = 'flex flex-col gap-4';
const HEADING = 'text-lg font-medium';
const TILE = 'h-full';
const TABLE_HEAD = 'border-b border-line text-xs text-ink-soft';
const ROW = 'border-b border-line last:border-b-0';

type MoneyProps = { figures: MoneyFigures; currency: Currency; period: Period };

function Money({ figures, currency, period }: MoneyProps) {
  const amount = (minor: number): string => formatAmount(minor, currency);
  // The last column is a month still under way: the chart says so, or a
  // month that has just begun reads as a collapse beside the whole ones.
  const thisMonth = figures.byMonth[figures.byMonth.length - 1]?.label;
  return (
    <section aria-label="Money" className={SECTION}>
      <h2 className={HEADING}>Money</h2>
      <Card>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <li>
            <CountTile
              label="Invoiced this month"
              count={amount(figures.invoicedThisMonth)}
              change={{
                change: changeOf(figures.invoicedThisMonth, figures.invoicedSameDaysLastMonth),
                write: amount,
              }}
              className={TILE}
            />
          </li>
          <li>
            <CountTile
              label="Received this month"
              count={amount(figures.receivedThisMonth)}
              change={{
                change: changeOf(figures.receivedThisMonth, figures.receivedSameDaysLastMonth),
                write: amount,
              }}
              className={TILE}
            />
          </li>
          <li>
            <CountTile label="Outstanding" count={amount(figures.outstanding)} className={TILE} />
          </li>
          <li>
            <CountTile
              label="Overdue"
              count={amount(figures.overdue)}
              className={cn(TILE, figures.overdue > 0 && 'text-danger')}
            />
          </li>
        </ul>
      </Card>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card>
          <ColumnChart
            title="Invoiced and received"
            note={`Last ${period} months · ${thisMonth} so far`}
            series={[
              { name: 'Invoiced', tone: 'chart-soft' },
              { name: 'Received', tone: 'chart' },
            ]}
            groups={figures.byMonth.map(({ label, invoiced, received }) => ({
              label,
              values: [invoiced, received],
              texts: [amount(invoiced), amount(received)],
            }))}
            axis={shortAmount}
            empty="Nothing invoiced or received in this period yet."
          />
        </Card>

        <Card>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h3 className="text-sm font-medium">Top clients</h3>
            <span className="text-xs text-ink-soft">Last {period} months</span>
          </div>
          {figures.topClients.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-soft">
              No invoices in this period yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <caption className="sr-only">Top clients</caption>
                <thead>
                  <tr className={TABLE_HEAD}>
                    <th scope="col" className="py-2 font-medium">
                      Client
                    </th>
                    <th scope="col" className="py-2 pl-3 text-right font-medium">
                      Invoiced
                    </th>
                    <th scope="col" className="py-2 pl-3 text-right font-medium">
                      Received
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {figures.topClients.map((client) => (
                    <tr key={client.id} className={ROW}>
                      <th scope="row" className="min-w-24 py-2 font-normal">
                        <Link
                          href={`/clients/${client.id}`}
                          className="rounded-sm wrap-anywhere underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                        >
                          {client.name}
                        </Link>
                      </th>
                      <td className="py-2 pl-3 text-right whitespace-nowrap tabular-nums">
                        {amount(client.invoiced)}
                      </td>
                      <td className="py-2 pl-3 text-right whitespace-nowrap tabular-nums">
                        {amount(client.received)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}

function Work({ work }: { work: WorkFigures }) {
  const kinds = SERVICE_TYPES.filter((type) => work.projectsByType[type] > 0);
  return (
    <section aria-label="Work" className={SECTION}>
      <h2 className={HEADING}>Work</h2>
      <Card>
        <ul className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <li>
            <CountTile
              label="Tasks finished this month"
              count={work.finishedThisMonth}
              change={{
                change: changeOf(work.finishedThisMonth, work.finishedSameDaysLastMonth),
                write: String,
              }}
              className={TILE}
            />
          </li>
          <li>
            <CountTile label="Open tasks" count={work.openTasks} className={TILE} />
          </li>
          <li>
            <CountTile
              label="Overdue tasks"
              count={work.overdueTasks}
              className={cn(TILE, work.overdueTasks > 0 && 'text-danger')}
            />
          </li>
          <li>
            <CountTile label="Active projects" count={work.activeProjects} className={TILE} />
          </li>
        </ul>
      </Card>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card>
          <ColumnChart
            title="Tasks finished per week"
            note="Last 12 weeks"
            series={[{ name: 'Tasks finished', tone: 'chart' }]}
            groups={work.finishedByWeek.map(({ label, count }) => ({
              label,
              values: [count],
              texts: [String(count)],
            }))}
            axis={whole}
            empty="No tasks finished in these weeks yet."
          />
        </Card>

        <Card>
          <BarList
            title="Active projects by kind of work"
            rows={SERVICE_TYPES.map((type) => ({
              label: SERVICE_TYPE_LABELS[type],
              value: work.projectsByType[type],
              text: String(work.projectsByType[type]),
            }))}
            empty="No active projects."
          />
        </Card>
      </div>

      {kinds.length === 0 ? null : (
        <Card className="flex flex-col gap-4">
          <h3 className="text-sm font-medium">Active projects by stage</h3>
          <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {kinds.map((type) => (
              <BarList
                key={type}
                heading="h4"
                title={SERVICE_TYPE_LABELS[type]}
                // Reaching the last stage completes a project, so it is listed only if something is there.
                rows={STAGES[type]
                  .map((stage, at) => ({
                    label: stage,
                    value: work.projectsByStage[type][at] ?? 0,
                    text: String(work.projectsByStage[type][at] ?? 0),
                  }))
                  .filter(({ value }, at) => at < STAGES[type].length - 1 || value > 0)}
                empty="No active projects."
              />
            ))}
          </div>
        </Card>
      )}
    </section>
  );
}

function Team({ team, period }: { team: TeamRow[]; period: Period }) {
  const mostOpen = Math.max(0, ...team.map(({ open }) => open));
  return (
    <section aria-label="Team" className={SECTION}>
      <h2 className={HEADING}>Team</h2>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Team</caption>
            <thead>
              <tr className={TABLE_HEAD}>
                <th scope="col" className="py-2 font-medium">
                  Person
                </th>
                <th scope="col" className="py-2 pl-3 font-medium sm:w-2/5">
                  Open
                </th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">
                  Overdue
                </th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">
                  Finished
                  <span className="font-normal max-sm:sr-only"> · last {period} months</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {team.map((person) => (
                <tr key={person.id} className={ROW}>
                  <th scope="row" className="py-2.5 font-normal wrap-anywhere">
                    {person.name}
                  </th>
                  <td className="py-2.5 pl-3">
                    <div className="flex items-center gap-3">
                      <span className="w-6 tabular-nums">{person.open}</span>
                      {/* How their open work stands against the busiest person's. */}
                      <div
                        aria-hidden="true"
                        className="h-2 flex-1 overflow-hidden rounded-full bg-brand-soft max-sm:hidden"
                      >
                        <div
                          className="h-full rounded-full bg-chart"
                          style={{ width: `${barPercent(person.open, mostOpen)}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td
                    className={cn(
                      'py-2.5 pl-3 text-right tabular-nums',
                      person.overdue > 0 && 'text-danger',
                    )}
                  >
                    {person.overdue}
                  </td>
                  <td className="py-2.5 pl-3 text-right tabular-nums">{person.finished}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </section>
  );
}
