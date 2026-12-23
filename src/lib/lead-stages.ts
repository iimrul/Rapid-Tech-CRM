// A lead's stages and sources, and what they are called on screen. (Safe to
// use in the browser: nothing here reads the server.)

import type { BadgeTone } from '@/components/ui/badge';

export const LEAD_STAGES = ['new', 'contacted', 'proposal_sent', 'won', 'lost'] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

/** The stages a lead is still being worked in: before it is won or lost. */
export const OPEN_LEAD_STAGES = ['new', 'contacted', 'proposal_sent'] as const;
export type OpenLeadStage = (typeof OPEN_LEAD_STAGES)[number];

export const LEAD_STAGE_LABELS: Record<LeadStage, string> = {
  new: 'New',
  contacted: 'Contacted',
  proposal_sent: 'Proposal sent',
  won: 'Won',
  lost: 'Lost',
};

export const LEAD_STAGE_TONES: Record<LeadStage, BadgeTone> = {
  new: 'neutral',
  contacted: 'neutral',
  proposal_sent: 'neutral',
  won: 'good',
  lost: 'danger',
};

export const LEAD_SOURCES = [
  'referral',
  'website',
  'social_media',
  'cold_outreach',
  'other',
] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_SOURCE_LABELS: Record<LeadSource, string> = {
  referral: 'Referral',
  website: 'Website',
  social_media: 'Social media',
  cold_outreach: 'Cold outreach',
  other: 'Other',
};

/** What a lead is called: its company when it has one, else its contact. */
export function leadName(lead: { company: string | null; contactName: string }): string {
  return lead.company ?? lead.contactName;
}

/**
 * Which stages of the bar a lead at `stage` has passed: those before it,
 * except that a lost lead never passed Won.
 */
export function passedStages(stage: LeadStage): (index: number) => boolean {
  const current = LEAD_STAGES.indexOf(stage);
  const won = LEAD_STAGES.indexOf('won');
  return (index) => index < current && !(stage === 'lost' && index === won);
}
