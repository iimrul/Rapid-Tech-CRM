import { rm } from 'node:fs/promises';
import path from 'node:path';
import { Pool } from 'pg';
import { pool } from '@/db';
import { runMigrations } from '@/db/migrate';
import { env } from '@/env';
import { addDays } from '@/lib/dates';
import { LAST_STAGE } from '@/lib/project-stages';
import type { Viewer } from '@/server/auth/viewer';
import { createClient, setClientStatus } from '@/server/clients/service';
import { addComment } from '@/server/comments/service';
import { addFile } from '@/server/files/service';
import { createInvoice, markInvoiceSent, recordPayment } from '@/server/invoices/service';
import { runDailyJob } from '@/server/jobs/daily';
import { createLead, markLeadLost, setLeadStage, winLead } from '@/server/leads/service';
import { listNotifications, openNotification } from '@/server/notifications/service';
import { createAccount } from '@/server/people/accounts';
import { createProject, setProjectStage, setProjectStatus } from '@/server/projects/service';
import { updateSettings } from '@/server/settings/service';
import { completeTask, createTask } from '@/server/tasks/service';
import { businessToday } from '@/server/today';

// Fills the demo copy with sample data, so the app can be tried without
// touching real data. Run with: pnpm demo:seed (settings in .env.demo).
// It empties the crm_demo database and the storage/demo-files folder first,
// and refuses to run against any other database or folder.

/**
 * The people of the demo copy. They sign in to the demo at
 * http://localhost:3200, on this PC only: these passwords open nothing else.
 */
export const DEMO_PEOPLE = {
  admin: {
    name: 'Nadia Karim',
    email: 'admin@demo.test',
    password: 'demo-admin-2026',
    role: 'admin',
  },
  member: {
    name: 'Arif Hossain',
    email: 'member@demo.test',
    password: 'demo-member-2026',
    role: 'member',
  },
  designer: {
    name: 'Mitu Das',
    email: 'mitu@demo.test',
    password: 'demo-mitu-2026',
    role: 'member',
  },
} as const;

const DEMO_DATABASE = 'crm_demo';
const DEMO_FILES = path.resolve(process.cwd(), 'storage/demo-files');

/** Creates the demo database when it is not there yet (a fresh PC). */
async function ensureDemoDatabase(): Promise<void> {
  const address = new URL(env.DATABASE_URL);
  if (address.pathname !== `/${DEMO_DATABASE}`) {
    throw new Error(`Refused: this fills ${DEMO_DATABASE} only. Check DATABASE_URL in .env.demo.`);
  }
  address.pathname = '/postgres';
  const admin = new Pool({ connectionString: address.toString(), max: 1 });
  try {
    const { rowCount } = await admin.query('select 1 from pg_database where datname = $1', [
      DEMO_DATABASE,
    ]);
    if (rowCount === 0) await admin.query(`create database ${DEMO_DATABASE}`);
  } finally {
    await admin.end();
  }
}

/** Empties every table, and the demo's files folder. Never another database or folder. */
async function emptyDemo(): Promise<void> {
  const current = await pool.query<{ name: string }>('select current_database() as name');
  if (current.rows[0].name !== DEMO_DATABASE) {
    throw new Error(`Refused: "${current.rows[0].name}" is not the demo database.`);
  }
  if (path.resolve(process.cwd(), env.FILES_DIR ?? 'storage/files') !== DEMO_FILES) {
    throw new Error('Refused: set FILES_DIR=storage/demo-files in .env.demo.');
  }

  const tables = await pool.query<{ tablename: string }>(
    "select tablename from pg_tables where schemaname = 'public'",
  );
  const list = tables.rows.map((row) => `"public"."${row.tablename}"`).join(', ');
  if (list) await pool.query(`truncate table ${list} restart identity cascade`);
  await rm(DEMO_FILES, { recursive: true, force: true });
}

async function person(key: keyof typeof DEMO_PEOPLE): Promise<Viewer> {
  const { name, email, password, role } = DEMO_PEOPLE[key];
  const { id } = await createAccount({ name, email, password, role, mustChangePassword: false });
  return { id, name, email, role, mustChangePassword: false };
}

const text = (body: string) => new TextEncoder().encode(body);

/** The last day of the month that `date` (YYYY-MM-DD) falls in. */
function lastOfMonth(date: string): string {
  const [year, month] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

async function main(): Promise<void> {
  await ensureDemoDatabase();
  await runMigrations();
  await emptyDemo();

  const admin = await person('admin');
  const member = await person('member');
  const designer = await person('designer');

  const today = await businessToday();
  const day = (days: number) => addDays(today, days);

  await updateSettings(admin, {
    businessName: 'Rapid Tech',
    currencyCode: 'BDT',
    currencySymbol: '৳',
    paymentInstructions: 'Please pay by bank transfer within 15 days of the invoice date.',
    // The owner's numbers: the year, then a count that carries on from 1363.
    invoicePrefix: '',
    nextInvoiceNumber: '1363',
  });

  // Clients
  const greenLeaf = (
    await createClient(admin, {
      name: 'Green Leaf Organics',
      industry: 'Organic food shops',
      website: 'greenleaf.example',
      ownerId: member.id,
      notes: 'Three shops in the city. Wants to sell online too.',
      firstContact: {
        name: 'Farhana Akter',
        jobTitle: 'Owner',
        email: 'farhana@greenleaf.example',
      },
    })
  ).id;
  const delta = (
    await createClient(admin, {
      name: 'Delta Logistics',
      industry: 'Transport and delivery',
      website: 'deltalogistics.example',
      ownerId: admin.id,
      notes: 'An office of 25 people. We look after their network and computers.',
      firstContact: {
        name: 'Kamal Uddin',
        jobTitle: 'Operations manager',
        email: 'kamal@deltalogistics.example',
      },
    })
  ).id;
  const brightSmile = (
    await createClient(admin, {
      name: 'Bright Smile Dental',
      industry: 'Dental clinic',
      website: 'brightsmile.example',
      ownerId: designer.id,
      firstContact: {
        name: 'Dr. Shirin Sultana',
        jobTitle: 'Clinic director',
        email: 'shirin@brightsmile.example',
      },
    })
  ).id;
  const urbanThreads = (
    await createClient(admin, {
      name: 'Urban Threads',
      industry: 'Clothing brand',
      website: 'urbanthreads.example',
      ownerId: designer.id,
      firstContact: {
        name: 'Rakib Hasan',
        jobTitle: 'Marketing lead',
        email: 'rakib@urbanthreads.example',
      },
    })
  ).id;
  const oldTown = (
    await createClient(admin, {
      name: 'Old Town Bakery',
      industry: 'Bakery',
      notes: 'Their website was finished last year. No work at the moment.',
      firstContact: { name: 'Selina Parvin', jobTitle: 'Owner' },
    })
  ).id;
  await setClientStatus(admin, oldTown, 'inactive');

  // Projects, each moved to its stage (the last stage completes a project)
  const shop = (
    await createProject(admin, {
      name: 'Online shop',
      clientId: greenLeaf,
      serviceType: 'web_software',
      startDate: day(-30),
      dueDate: day(25),
      ownerId: member.id,
      description: 'A shop on their website: catalogue, cart, cash on delivery and card payments.',
      budget: '350,000',
    })
  ).id;
  await setProjectStage(admin, shop, 2);
  const packaging = (
    await createProject(admin, {
      name: 'Logo and packaging',
      clientId: greenLeaf,
      serviceType: 'marketing_design',
      startDate: day(-70),
      dueDate: day(-35),
      ownerId: designer.id,
      budget: '90,000',
    })
  ).id;
  await setProjectStage(admin, packaging, LAST_STAGE);
  const network = (
    await createProject(admin, {
      name: 'Office network upgrade',
      clientId: delta,
      serviceType: 'it_support',
      startDate: day(-21),
      dueDate: day(4),
      ownerId: member.id,
      description: 'A new router, two switches and Wi-Fi that reaches the warehouse.',
      budget: '120,000',
    })
  ).id;
  await setProjectStage(admin, network, 2);
  const fleet = (
    await createProject(admin, {
      name: 'Fleet tracking dashboard',
      clientId: delta,
      serviceType: 'web_software',
      startDate: day(7),
      dueDate: day(75),
      ownerId: member.id,
      description: 'Where every van is, and which deliveries are late.',
      budget: '500,000',
    })
  ).id;
  const campaign = (
    await createProject(admin, {
      name: 'Social media campaign',
      clientId: brightSmile,
      serviceType: 'marketing_design',
      startDate: day(-14),
      dueDate: day(16),
      ownerId: designer.id,
      budget: '80,000',
    })
  ).id;
  await setProjectStage(admin, campaign, 2);
  const clinicEmail = (
    await createProject(admin, {
      name: 'Email and backups',
      clientId: brightSmile,
      serviceType: 'it_support',
      startDate: day(-40),
      dueDate: day(-10),
      ownerId: member.id,
      description: 'On hold until the clinic chooses an email provider.',
      budget: '40,000',
    })
  ).id;
  await setProjectStage(admin, clinicEmail, 1);
  await setProjectStatus(admin, clinicEmail, 'on_hold');
  const refresh = (
    await createProject(admin, {
      name: 'Brand refresh',
      clientId: urbanThreads,
      serviceType: 'marketing_design',
      startDate: day(-5),
      dueDate: day(40),
      ownerId: designer.id,
      budget: '150,000',
    })
  ).id;
  await setProjectStage(admin, refresh, 1);

  // Leads, along the pipeline
  await createLead(admin, {
    contactName: 'Sadia Islam',
    company: 'Blue Bay Resort',
    email: 'sadia@bluebay.example',
    source: 'referral',
    services: ['web_software', 'marketing_design'],
    ownerId: admin.id,
    notes: 'Wants online booking and a fresh look before the tourist season.',
    estimatedValue: '400,000',
  });
  const pixel = (
    await createLead(admin, {
      contactName: 'Tanvir Ahmed',
      company: 'Pixel Print House',
      source: 'website',
      services: ['it_support'],
      ownerId: member.id,
      notes: 'Their 12 computers need a support plan.',
      estimatedValue: '60,000',
    })
  ).id;
  await setLeadStage(admin, pixel, 'contacted');
  const freshMart = (
    await createLead(admin, {
      contactName: 'Nusrat Jahan',
      company: 'FreshMart',
      email: 'nusrat@freshmart.example',
      source: 'cold_outreach',
      services: ['web_software'],
      ownerId: admin.id,
      notes: 'A grocery delivery app. Asked for a proposal with two price options.',
      estimatedValue: '250,000',
    })
  ).id;
  await setLeadStage(admin, freshMart, 'proposal_sent');
  const cityGym = (
    await createLead(admin, {
      contactName: 'Jahid Hasan',
      company: 'City Gym',
      source: 'social_media',
      services: ['marketing_design'],
      ownerId: designer.id,
      estimatedValue: '45,000',
    })
  ).id;
  await markLeadLost(admin, cityGym, 'Chose a cheaper freelancer.');
  const skylineLead = (
    await createLead(admin, {
      contactName: 'Mahmud Reza',
      company: 'Skyline Builders',
      email: 'mahmud@skyline.example',
      source: 'referral',
      services: ['web_software'],
      ownerId: admin.id,
      estimatedValue: '220,000',
    })
  ).id;
  const skyline = (
    await winLead(admin, skylineLead, {
      client: 'new',
      name: 'Skyline Builders',
      contactName: 'Mahmud Reza',
      email: 'mahmud@skyline.example',
    })
  ).clientId;
  await createProject(admin, {
    name: 'Company website',
    clientId: skyline,
    serviceType: 'web_software',
    dueDate: day(45),
    ownerId: member.id,
    budget: '220,000',
  });
  // A member adds leads too, without an estimated value (money is for admins).
  await createLead(member, {
    contactName: 'Farzana Haque',
    company: 'Little Stars School',
    source: 'other',
    services: ['it_support', 'web_software'],
    ownerId: member.id,
    notes: 'Met at the school fair. Computer lab and a simple website.',
  });

  // Tasks: given by the admin (each tells its person on the bell), and some
  // that people add for themselves.
  const productPages = (
    await createTask(admin, {
      title: 'Build the product pages',
      description: 'Catalogue, product page and search. Photos are in the project files.',
      assigneeId: member.id,
      dueDate: today,
      priority: 'high',
      status: 'in_progress',
      projectId: shop,
    })
  ).id;
  await createTask(admin, {
    title: 'Connect the card payment test account',
    assigneeId: member.id,
    dueDate: day(1),
    priority: 'medium',
    projectId: shop,
  });
  const router = (
    await createTask(admin, {
      title: 'Replace the office router',
      assigneeId: member.id,
      dueDate: day(-2),
      priority: 'high',
      projectId: network,
    })
  ).id;
  await createTask(admin, {
    title: 'Write the handover notes for Delta',
    assigneeId: member.id,
    dueDate: day(4),
    priority: 'low',
    projectId: network,
  });
  const survey = (
    await createTask(admin, {
      title: 'Survey the office network',
      assigneeId: member.id,
      dueDate: day(-14),
      priority: 'medium',
      projectId: network,
    })
  ).id;
  await completeTask(member, survey);
  await createTask(admin, {
    title: 'Plan the dashboard screens',
    assigneeId: member.id,
    dueDate: day(10),
    projectId: fleet,
  });
  // A weekly task done today: its next one is added a week after this one.
  const backups = (
    await createTask(admin, {
      title: 'Check Delta’s server backups',
      description: 'Open the backup report and try restoring one file.',
      assigneeId: member.id,
      dueDate: day(-4),
      priority: 'medium',
      clientId: delta,
      repeatUnit: 'week',
      repeatEvery: '1',
    })
  ).id;
  await completeTask(member, backups);
  await createTask(member, {
    title: 'Call Tanvir about the support plan',
    assigneeId: member.id,
    dueDate: day(1),
    leadId: pixel,
  });

  const posts = (
    await createTask(admin, {
      title: 'Design six Facebook posts',
      assigneeId: designer.id,
      dueDate: day(2),
      priority: 'high',
      status: 'in_progress',
      projectId: campaign,
    })
  ).id;
  await createTask(admin, {
    title: 'Mood board for the brand refresh',
    assigneeId: designer.id,
    dueDate: day(6),
    projectId: refresh,
  });
  const guidelines = (
    await createTask(designer, {
      title: 'Collect the brand guidelines',
      assigneeId: designer.id,
      dueDate: day(-3),
      projectId: refresh,
    })
  ).id;
  await completeTask(designer, guidelines);
  await createTask(admin, {
    title: 'Send the monthly social media report',
    assigneeId: designer.id,
    dueDate: lastOfMonth(today),
    clientId: brightSmile,
    repeatUnit: 'month',
    repeatEvery: '1',
  });

  await createTask(admin, {
    title: 'Send the proposal to FreshMart',
    assigneeId: admin.id,
    dueDate: today,
    priority: 'high',
    leadId: freshMart,
  });
  await createTask(admin, {
    title: 'Chase the Urban Threads invoice',
    assigneeId: admin.id,
    dueDate: day(1),
    clientId: urbanThreads,
  });
  await createTask(admin, {
    title: 'Weekly team check-in',
    assigneeId: admin.id,
    dueDate: day(2),
    priority: 'low',
    repeatUnit: 'week',
    repeatEvery: '1',
  });
  await createTask(member, {
    title: 'Approve the shop’s colour scheme',
    assigneeId: admin.id,
    dueDate: day(2),
    projectId: shop,
  });

  // Comments (one on a task tells its person on the bell)
  const onShop = { kind: 'project', id: shop } as const;
  await addComment(admin, onShop, {
    body: 'Farhana would like the shop open by the end of next month.',
  });
  await addComment(member, onShop, {
    body: 'The product photos arrive on Thursday. I will fill the catalogue then.',
  });
  await addComment(admin, { kind: 'task', id: router }, {
    body: 'Kamal says the old router drops video calls every afternoon, so this one comes first.',
  });
  await addComment(designer, { kind: 'task', id: productPages }, {
    body: 'The product card design is in the project’s Files tab.',
  });
  await addComment(designer, { kind: 'task', id: posts }, {
    body: 'First three are ready for the clinic to check.',
  });
  await addComment(admin, { kind: 'task', id: posts }, {
    body: 'Keep the clinic’s blue and white colours.',
  });
  await addComment(member, { kind: 'lead', id: freshMart }, {
    body: 'They asked for home delivery time slots in both price options.',
  });
  await addComment(admin, { kind: 'client', id: delta }, {
    body: 'Kamal prefers a phone call for anything urgent.',
  });

  // Files
  await addFile(designer, onShop, {
    name: 'product-card-design.txt',
    type: 'text/plain',
    bytes: text('Product card: photo on top, name, price, and an Add to cart button.\n'),
  });
  await addFile(member, onShop, {
    name: 'sitemap.txt',
    type: 'text/plain',
    bytes: text('Home\nShop\n  Fruit and vegetables\n  Rice and grains\nAbout us\nContact\n'),
  });
  await addFile(member, { kind: 'project', id: network }, {
    name: 'network-devices.csv',
    type: 'text/csv',
    bytes: text('Device,Where,Status\nRouter,Office,To replace\nSwitch 1,Office,New\n'),
  });
  await addFile(admin, { kind: 'lead', id: freshMart }, {
    name: 'proposal-outline.txt',
    type: 'text/plain',
    bytes: text('Option A: web shop only.\nOption B: web shop and phone app.\n'),
  });

  // Invoices: paid, partly paid and overdue, unpaid, overdue, and a draft
  const logoInvoice = (
    await createInvoice(admin, {
      clientId: greenLeaf,
      projectId: packaging,
      issueDate: day(-40),
      dueDate: day(-25),
      lines: [
        { description: 'Logo design', quantity: '1', unitPrice: '45,000' },
        { description: 'Packaging design, per box', quantity: '3', unitPrice: '15,000' },
      ],
    })
  ).id;
  await markInvoiceSent(admin, logoInvoice);
  await recordPayment(admin, logoInvoice, {
    date: day(-28),
    amount: '90,000',
    method: 'bank_transfer',
  });
  const networkInvoice = (
    await createInvoice(admin, {
      clientId: delta,
      projectId: network,
      issueDate: day(-20),
      dueDate: day(-5),
      taxRate: '5',
      lines: [
        { description: 'Network survey', quantity: '1', unitPrice: '20,000' },
        { description: 'Router and two switches, installed', quantity: '1', unitPrice: '65,000' },
      ],
    })
  ).id;
  await markInvoiceSent(admin, networkInvoice);
  await recordPayment(admin, networkInvoice, {
    date: day(-12),
    amount: '40,000',
    method: 'mobile_payment',
  });
  const campaignInvoice = (
    await createInvoice(admin, {
      clientId: brightSmile,
      projectId: campaign,
      issueDate: day(-3),
      dueDate: day(12),
      lines: [{ description: 'Campaign setup and first month', quantity: '1', unitPrice: '30,000' }],
    })
  ).id;
  await markInvoiceSent(admin, campaignInvoice);
  const workshopInvoice = (
    await createInvoice(admin, {
      clientId: urbanThreads,
      issueDate: day(-35),
      dueDate: day(-20),
      lines: [{ description: 'Brand workshop, half a day', quantity: '1', unitPrice: '25,000' }],
    })
  ).id;
  await markInvoiceSent(admin, workshopInvoice);
  await createInvoice(admin, {
    clientId: greenLeaf,
    projectId: shop,
    issueDate: today,
    dueDate: day(15),
    notes: 'The second half is due when the shop opens.',
    lines: [{ description: 'Online shop, first half', quantity: '1', unitPrice: '175,000' }],
  });

  // The daily job adds the due-date reminders; the member has read a couple.
  const job = await runDailyJob();
  const memberNotes = await listNotifications(member);
  for (const note of memberNotes.slice(-2)) await openNotification(member, note.id);

  console.log(
    `Demo ready for ${job.day}: 6 clients, 8 projects, 6 leads, tasks, invoices, comments, ` +
      `files and ${job.reminders} due-date reminders. Start it with pnpm demo:start.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
