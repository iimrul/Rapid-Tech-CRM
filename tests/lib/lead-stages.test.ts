import { expect, it } from 'vitest';
import {
  LEAD_SOURCE_LABELS,
  LEAD_SOURCES,
  LEAD_STAGE_LABELS,
  LEAD_STAGES,
  leadName,
  OPEN_LEAD_STAGES,
  passedStages,
} from '@/lib/lead-stages';

it('a lead moves through New, Contacted and Proposal sent to Won or Lost', () => {
  expect(LEAD_STAGES.map((stage) => LEAD_STAGE_LABELS[stage])).toEqual([
    'New',
    'Contacted',
    'Proposal sent',
    'Won',
    'Lost',
  ]);
  expect(OPEN_LEAD_STAGES).toEqual(['new', 'contacted', 'proposal_sent']);
});

it('a lead comes from one of five sources', () => {
  expect(LEAD_SOURCES.map((source) => LEAD_SOURCE_LABELS[source])).toEqual([
    'Referral',
    'Website',
    'Social media',
    'Cold outreach',
    'Other',
  ]);
});

it('a lead is called by its company, else by its contact', () => {
  expect(leadName({ company: 'Acme', contactName: 'Sara Khan' })).toBe('Acme');
  expect(leadName({ company: null, contactName: 'Sara Khan' })).toBe('Sara Khan');
});

it('the stages before the current one are passed, but a lost lead never passed Won', () => {
  const passed = (stage: (typeof LEAD_STAGES)[number]) =>
    LEAD_STAGES.filter((_, index) => passedStages(stage)(index));
  expect(passed('new')).toEqual([]);
  expect(passed('proposal_sent')).toEqual(['new', 'contacted']);
  expect(passed('won')).toEqual(['new', 'contacted', 'proposal_sent']);
  expect(passed('lost')).toEqual(['new', 'contacted', 'proposal_sent']);
});
