import { DateRangeKey } from '../types';

/** Dashboard range keys, in picker order. */
export const RANGE_KEYS: readonly DateRangeKey[] = [
  '7d',
  '14d',
  '30d',
  '60d',
  '90d',
  '180d',
  '365d',
  'ytd',
  'all',
  'custom',
];

export const RANGE_LABELS: Record<DateRangeKey, string> = {
  '7d': '7 days',
  '14d': '14 days',
  '30d': '30 days',
  '60d': '60 days',
  '90d': '90 days',
  '180d': '6 months',
  '365d': '365 days',
  ytd: 'YTD',
  all: 'All time',
  custom: 'Custom',
};

/**
 * Ranges that can be stored as a saved default: 'custom' needs a From/To
 * pair, so it is never a valid stored default.
 */
export const DEFAULT_RANGE_KEYS: readonly DateRangeKey[] = RANGE_KEYS.filter(
  (key) => key !== 'custom',
);