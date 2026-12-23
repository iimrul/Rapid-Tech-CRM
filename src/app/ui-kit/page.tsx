import {
  Bell,
  CalendarDays,
  Inbox,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { BarList } from '@/components/charts/bar-list';
import { ColumnChart } from '@/components/charts/column-chart';
import { ListDetail } from '@/components/shell/list-detail';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { CountLink, CountTile } from '@/components/ui/count-link';
import { EmptyState } from '@/components/ui/empty-state';
import { SelectField, TextAreaField, TextField } from '@/components/ui/fields';
import { IconButton } from '@/components/ui/icon-button';
import { ListCard } from '@/components/ui/list-card';
import { Panel } from '@/components/ui/panel';
import { PillButton, PillLink } from '@/components/ui/pill-button';
import { StageBar } from '@/components/ui/stage-bar';
import { Tabs } from '@/components/ui/tabs';
import { changeOf } from '@/lib/analytics';
import { ConfirmDialogDemo, DialogDemo, MenuDemo, StageBarDemo } from './demos';

export const metadata = { title: 'UI kit' };

// Sample figures for the charts.
const MONTHS: [string, number, number][] = [
  ['Jul', 1200, 900],
  ['Aug', 2400, 1800],
  ['Sep', 800, 1500],
  ['Oct', 0, 600],
  ['Nov', 3000, 1500],
  ['Dec', 1500, 1900],
];
const WEEKS: [string, number][] = [
  ['1 Oct', 2],
  ['8 Oct', 4],
  ['15 Oct', 3],
  ['22 Oct', 7],
  ['29 Oct', 5],
  ['5 Nov', 0],
  ['12 Nov', 6],
  ['19 Nov', 4],
  ['26 Nov', 9],
  ['3 Dec', 5],
  ['10 Dec', 3],
  ['17 Dec', 4],
];
/** Too many to draw one bubble for each. */
const LEADS: [string, number][] = [
  ['Oct', 12],
  ['Nov', 29],
  ['Dec', 18],
];
const amount = (value: number): string =>
  value.toLocaleString('en-GB', { minimumFractionDigits: 2 });
const short = (value: number): string =>
  new Intl.NumberFormat('en', { notation: 'compact' }).format(value);

function Section({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-medium tracking-wide text-ink-soft">{name}</h2>
      {children}
    </section>
  );
}

/** A development-only page that shows every shared component. */
export default function UiKitPage() {
  if (process.env.NODE_ENV === 'production') notFound();

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-10 p-4 md:p-8">
      <h1 className="text-3xl font-medium">UI kit</h1>

      <Section name="Panel">
        <div className="grid gap-4 md:grid-cols-[18rem_1fr]">
          <Panel className="flex flex-col gap-3 p-4">
            <p className="px-1 text-lg font-medium">Plain panel</p>
            <ListCard
              href="/ui-kit"
              selected
              title="Northwind Traders"
              subtitle="Retail"
              avatarName="Northwind Traders"
              badge={<Badge tone="neutral">Active</Badge>}
            />
            <ListCard
              href="/ui-kit"
              selected={false}
              title="Blue Yonder Airlines"
              subtitle="Travel"
              avatarName="Blue Yonder Airlines"
            />
          </Panel>

          <Panel tone="wash" className="flex flex-col gap-5 p-4 md:p-6">
            <div className="flex flex-wrap gap-2">
              <PillButton icon={Pencil}>Edit</PillButton>
              <PillButton icon={Plus}>Add contact</PillButton>
              <PillButton icon={Trash2}>Delete</PillButton>
            </div>
            <div className="flex items-center gap-4">
              <Avatar name="Gabriela Christiansen" size="lg" />
              <div>
                <p className="text-2xl font-medium">Gabriela Christiansen</p>
                <p className="text-sm text-ink-soft">Northwind Traders · Purchasing manager</p>
              </div>
            </div>
            <Tabs
              activeId="summary"
              tabs={[
                { id: 'summary', label: 'Summary', href: '/ui-kit?tab=summary' },
                { id: 'contacts', label: 'Contacts', href: '/ui-kit?tab=contacts' },
                { id: 'notes', label: 'Notes', href: '/ui-kit?tab=notes' },
              ]}
            />
            <div className="grid gap-4 lg:grid-cols-3">
              <Card tone="glass" title="Contact">
                <div className="flex flex-col gap-4">
                  <TextField label="Email" name="demo-email" defaultValue="gabriela@northwind.example" />
                  <TextField label="Phone" name="demo-phone" defaultValue="+880 1700 000000" />
                </div>
              </Card>
              <Card tone="white" title="Company">
                <div className="flex flex-col gap-4">
                  <TextField label="Industry" name="demo-industry" defaultValue="Retail" />
                  <TextField label="Website" name="demo-website" defaultValue="northwind.example" />
                </div>
              </Card>
              <Card tone="soft" title="Notes">
                <TextAreaField
                  label="About this client"
                  name="demo-notes"
                  defaultValue="Prefers a call on Sunday mornings."
                />
              </Card>
            </div>
          </Panel>
        </div>
      </Section>

      <div className="grid gap-10 md:grid-cols-2">
        <Section name="Card">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card tone="white" title="White">
              <p className="text-sm text-ink-soft">Default card.</p>
            </Card>
            <Card tone="glass" title="Glass" className="ring-1 ring-line">
              <p className="text-sm text-ink-soft">Sits on the wash.</p>
            </Card>
            <Card tone="soft" title="Soft" actions={<Badge>3</Badge>}>
              <p className="text-sm">Highlight card.</p>
            </Card>
          </div>
        </Section>

        <Section name="PillButton">
          <div className="flex flex-wrap gap-2">
            <PillButton variant="primary" icon={Plus}>
              Primary
            </PillButton>
            <PillButton>Outline</PillButton>
            <PillButton variant="soft">Soft</PillButton>
            <PillButton variant="danger">Danger</PillButton>
            <PillButton disabled>Disabled</PillButton>
            <PillLink href="/ui-kit" icon={Users}>
              A link
            </PillLink>
          </div>
        </Section>

        <Section name="IconButton">
          <div className="flex gap-2">
            <IconButton icon={Search} label="Search" />
            <IconButton icon={Bell} label="Notifications" />
            <IconButton icon={Plus} label="New" variant="solid" />
          </div>
        </Section>

        <Section name="Avatar">
          <div className="flex items-center gap-3">
            <Avatar name="Halle Griffiths" size="sm" />
            <Avatar name="Josiah van der Love" />
            <Avatar name="আব্দুল করিম" />
            <Avatar name="😀 Smile" />
            <Avatar name="madonna" size="lg" />
          </div>
        </Section>

        <Section name="Badge">
          <div className="flex flex-wrap gap-2">
            <Badge>Neutral</Badge>
            <Badge tone="brand">Brand</Badge>
            <Badge tone="good">Good</Badge>
            <Badge tone="attention">Attention</Badge>
            <Badge tone="danger">Danger</Badge>
          </div>
        </Section>

        <Section name="Tabs">
          <Tabs
            activeId="b"
            tabs={[
              { id: 'a', label: 'First', href: '/ui-kit?tabs=a' },
              { id: 'b', label: 'Second', href: '/ui-kit?tabs=b' },
              { id: 'c', label: 'Third', href: '/ui-kit?tabs=c' },
            ]}
          />
        </Section>

        <Section name="ListCard">
          <Panel className="flex flex-col gap-3 p-4">
            <ListCard
              href="/ui-kit"
              selected
              title="Selected card"
              subtitle="With an avatar, a badge and a meta row"
              avatarName="Selected card"
              badge={<Badge tone="neutral">Active</Badge>}
              meta={
                <>
                  <CalendarDays aria-hidden="true" className="size-3.5" />
                  <span>Added 20 Dec 2026</span>
                </>
              }
            />
            <ListCard href="/ui-kit" selected={false} title="Plain card" subtitle="Title and subtitle only" />
          </Panel>
        </Section>

        <Section name="Fields">
          <Card>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Name" name="kit-name" required defaultValue="Northwind Traders" />
              <TextField
                label="Email"
                name="kit-email"
                type="email"
                defaultValue="not-an-email"
                error="Enter a valid email address."
              />
              <SelectField
                label="Status"
                name="kit-status"
                defaultValue="active"
                options={[
                  { value: 'active', label: 'Active' },
                  { value: 'inactive', label: 'Inactive' },
                ]}
              />
              <TextField label="Phone" name="kit-phone" placeholder="Optional" />
              <TextAreaField label="Notes" name="kit-notes" className="sm:col-span-2" />
            </div>
          </Card>
        </Section>

        <Section name="Menu">
          <MenuDemo />
        </Section>

        <Section name="Dialog">
          <div>
            <DialogDemo />
          </div>
        </Section>

        <Section name="ConfirmDialog">
          <ConfirmDialogDemo />
        </Section>

        <Section name="EmptyState">
          <Panel className="flex">
            <EmptyState
              icon={Inbox}
              title="No clients yet"
              hint="Clients you add show up here."
              action={
                <PillLink href="/ui-kit" variant="primary" icon={Plus}>
                  New client
                </PillLink>
              }
            />
          </Panel>
        </Section>
      </div>

      <Section name="Charts">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card>
            <ColumnChart
              title="Invoiced and received"
              note="Last 6 months"
              series={[
                { name: 'Invoiced', look: 'outlined' },
                { name: 'Received', look: 'solid' },
              ]}
              groups={MONTHS.map(([label, invoiced, received]) => ({
                label,
                values: [invoiced, received],
                texts: [amount(invoiced), amount(received)],
              }))}
              axis={short}
              empty="Nothing in this period yet."
            />
          </Card>
          <Card>
            <ColumnChart
              title="Tasks finished"
              note="Last 12 weeks"
              series={[{ name: 'Tasks finished', look: 'solid' }]}
              groups={WEEKS.map(([label, count]) => ({
                label,
                values: [count],
                texts: [String(count)],
              }))}
              axis={String}
              empty="Nothing in this period yet."
            />
          </Card>
          <Card>
            <ColumnChart
              title="Leads added"
              note="Last 3 months"
              series={[{ name: 'Leads added', look: 'solid' }]}
              groups={LEADS.map(([label, count]) => ({
                label,
                values: [count],
                texts: [String(count)],
              }))}
              axis={String}
              empty="Nothing in this period yet."
            />
          </Card>
          <Card>
            <ColumnChart
              title="A chart with nothing in it"
              series={[{ name: 'Tasks finished', look: 'solid' }]}
              groups={WEEKS.map(([label]) => ({ label, values: [0], texts: ['0'] }))}
              axis={String}
              empty="Nothing in this period yet."
            />
          </Card>
          <Card>
            <BarList
              title="Active projects by kind of work"
              rows={[
                { label: 'Websites & software', value: 4, text: '4' },
                { label: 'Marketing & design', value: 2, text: '2' },
                { label: 'IT services', value: 0, text: '0' },
              ]}
              empty="No active projects."
            />
          </Card>
        </div>
        <Card className="grid gap-3 sm:grid-cols-3">
          <CountLink
            href="/ui-kit"
            label="Tasks finished this month"
            count={12}
            change={{ change: changeOf(112, 100), write: String }}
          />
          <CountTile
            label="Received this month"
            count="1,840.00"
            change={{ change: changeOf(92, 100), write: amount }}
          />
          <CountTile
            label="Invoiced this month"
            count="3,000.00"
            change={{ change: changeOf(5, 5), write: amount }}
          />
        </Card>
      </Section>

      <Section name="StageBar">
        <div className="flex flex-col gap-3">
          <StageBarDemo />
          {/* Without a handler the stages are plain text. */}
          <StageBar
            label="Read-only sample"
            stages={['Requested', 'Assigned', 'In progress', 'Resolved', 'Closed']}
            current={3}
          />
        </div>
      </Section>

      <Section name="ListDetail">
        <div className="grid gap-6">
          <div data-testid="list-detail-idle" className="flex min-h-48">
            <ListDetail
              hasSelection={false}
              backHref="/ui-kit"
              backLabel="All samples"
              list={<Card>Sample list</Card>}
              detail={<p className="text-sm text-ink-soft">Choose a sample</p>}
            />
          </div>
          <div data-testid="list-detail-chosen" className="flex min-h-48">
            <ListDetail
              hasSelection
              backHref="/ui-kit"
              backLabel="All samples"
              list={<Card tone="soft">Sample list</Card>}
              detail={<Card tone="glass">Sample detail</Card>}
            />
          </div>
        </div>
      </Section>

      <p className="flex items-center gap-4 text-xs text-ink-soft">
        <span className="inline-flex items-center gap-1">
          <Mail aria-hidden="true" className="size-3.5" /> Icons come from lucide-react
        </span>
        <span className="inline-flex items-center gap-1">
          <Phone aria-hidden="true" className="size-3.5" /> This page is not served in production
        </span>
      </p>
    </main>
  );
}
