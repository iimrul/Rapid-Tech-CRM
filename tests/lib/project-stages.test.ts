import { expect, it } from 'vitest';
import {
  LAST_STAGE,
  PROJECT_STATUS_LABELS,
  SERVICE_TYPE_LABELS,
  SERVICE_TYPES,
  STAGES,
  stageName,
  statusAfterStage,
} from '@/lib/project-stages';

it('has the design’s names for each kind of work and its five stages', () => {
  expect(SERVICE_TYPE_LABELS).toEqual({
    web_software: 'Websites & software',
    marketing_design: 'Marketing & design',
    it_support: 'IT services & support',
  });
  expect(STAGES.web_software).toEqual(['Planning', 'Design', 'Development', 'Testing', 'Launched']);
  expect(STAGES.marketing_design).toEqual(['Brief', 'Strategy', 'Production', 'Live', 'Reported']);
  expect(STAGES.it_support).toEqual([
    'Requested',
    'Assessment',
    'In progress',
    'Verification',
    'Closed',
  ]);
  expect(stageName('it_support', 2)).toBe('In progress');
  for (const type of SERVICE_TYPES) expect(STAGES[type]).toHaveLength(LAST_STAGE + 1);
});

it('names each status', () => {
  expect(PROJECT_STATUS_LABELS).toEqual({
    active: 'Active',
    on_hold: 'On hold',
    completed: 'Completed',
    cancelled: 'Cancelled',
  });
});

it('the last stage means completed, and leaving it reopens', () => {
  expect(statusAfterStage('active', LAST_STAGE)).toBe('completed');
  expect(statusAfterStage('on_hold', LAST_STAGE)).toBe('completed');
  expect(statusAfterStage('completed', 2)).toBe('active');
  expect(statusAfterStage('on_hold', 2)).toBe('on_hold');
  expect(statusAfterStage('cancelled', 0)).toBe('cancelled');
});
