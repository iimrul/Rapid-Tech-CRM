// The kinds of work the business does, and the stages a project of each kind
// moves through. A project stores its stage as a position, 0 to 4.

import type { BadgeTone } from '@/components/ui/badge';

export const SERVICE_TYPES = ['web_software', 'marketing_design', 'it_support'] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  web_software: 'Websites & software',
  marketing_design: 'Marketing & design',
  it_support: 'IT services & support',
};

export const STAGES: Record<ServiceType, readonly string[]> = {
  web_software: ['Planning', 'Design', 'Development', 'Testing', 'Launched'],
  marketing_design: ['Brief', 'Strategy', 'Production', 'Live', 'Reported'],
  it_support: ['Requested', 'Assessment', 'In progress', 'Verification', 'Closed'],
};

/** The position of every kind's last stage. */
export const LAST_STAGE = 4;

export function stageName(type: ServiceType, stage: number): string {
  return STAGES[type][stage];
}

export const PROJECT_STATUSES = ['active', 'on_hold', 'completed', 'cancelled'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: 'Active',
  on_hold: 'On hold',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

/** The colour a status is shown in (one of the Badge's tones). */
export const PROJECT_STATUS_TONES: Record<ProjectStatus, BadgeTone> = {
  active: 'brand',
  on_hold: 'neutral',
  completed: 'good',
  cancelled: 'danger',
};

/**
 * The status a project has after being moved to a stage: reaching the last
 * stage completes it, and moving a completed project back makes it active
 * again. On hold and Cancelled are set by hand and stay as they are.
 */
export function statusAfterStage(current: ProjectStatus, stage: number): ProjectStatus {
  if (stage === LAST_STAGE) return 'completed';
  return current === 'completed' ? 'active' : current;
}
