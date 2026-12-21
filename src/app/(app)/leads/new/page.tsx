import { ListDetail } from '@/components/shell/list-detail';
import { personChoices } from '@/lib/person-choices';
import { canSeeMoney } from '@/server/auth/permissions';
import { requireViewer } from '@/server/auth/viewer';
import { listPeople } from '@/server/people/service';
import { readFilter, withFilter } from '../filter';
import { NewLeadForm } from '../lead-form';
import { LeadList } from '../lead-list';

export const metadata = { title: 'New lead' };

export default async function NewLeadPage({ searchParams }: PageProps<'/leads/new'>) {
  const viewer = await requireViewer();
  const filter = readFilter(await searchParams);
  const people = await listPeople(viewer);
  const listHref = withFilter('/leads', filter);

  return (
    <ListDetail
      list={<LeadList viewer={viewer} filter={filter} basePath="/leads/new" />}
      detail={
        <NewLeadForm
          owners={personChoices(people, null, 'No owner')}
          defaultOwnerId={viewer.id}
          withValue={canSeeMoney(viewer)}
          cancelHref={listHref}
        />
      }
      hasSelection
      backHref={listHref}
      backLabel="Leads"
    />
  );
}
