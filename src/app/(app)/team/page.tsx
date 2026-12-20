import { Panel } from '@/components/ui/panel';
import { requireAdmin } from '@/server/auth/viewer';
import { listPeople } from '@/server/people/service';
import { AddPersonDialog } from './add-person-dialog';
import { TeamList } from './team-list';

export const metadata = { title: 'Team' };

export default async function TeamPage() {
  // Admins only: anyone else gets the not-found page.
  const viewer = await requireAdmin();
  const people = await listPeople(viewer);

  return (
    <Panel tone="wash" className="flex flex-1 flex-col gap-6 p-5 md:p-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-medium">Team</h1>
        <AddPersonDialog />
      </div>
      <TeamList
        viewerId={viewer.id}
        people={people.map(({ id, name, email, role, active, mustChangePassword }) => ({
          id,
          name,
          email,
          role,
          active,
          mustChangePassword,
        }))}
      />
    </Panel>
  );
}
