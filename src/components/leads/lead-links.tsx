import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { LEAD_STAGE_LABELS, LEAD_STAGE_TONES, leadName, type LeadStage } from '@/lib/lead-stages';

type LinkedLead = {
  id: string;
  contactName: string;
  company: string | null;
  stage: LeadStage;
};

/**
 * Leads as rows on a white card, each opening its lead: the name, who to talk
 * to when it goes by its company, and the stage. Never an estimated value.
 */
export function LeadLinks({ leads }: { leads: LinkedLead[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {leads.map((lead) => (
        <li key={lead.id}>
          <Link
            href={`/leads/${lead.id}`}
            className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-card bg-panel px-4 py-3 transition-colors hover:bg-panel/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <span className="min-w-0 flex-1 basis-40">
              <span className="block truncate text-base font-medium">{leadName(lead)}</span>{' '}
              {lead.company === null ? null : (
                <span className="block truncate text-sm text-ink-soft">{lead.contactName}</span>
              )}
            </span>{' '}
            <Badge tone={LEAD_STAGE_TONES[lead.stage]}>{LEAD_STAGE_LABELS[lead.stage]}</Badge>
          </Link>
        </li>
      ))}
    </ul>
  );
}
