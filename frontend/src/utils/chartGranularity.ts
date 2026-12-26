import dayjs from 'dayjs';
import { DateRangeKey } from '../types';

export type ChartGranularity = 'daily' | 'weekly' | 'monthly';

export const GRANULARITY_LABEL: Record<ChartGranularity, string> = {
  daily: 'day',
  weekly: 'week',
  monthly: 'month',
};

/**
 * Mirror of the server-side granularity rule in
 * `backend/app/api/routes/stats.py` (activity_over_time): long ranges are
 * bucketed weekly, "all" monthly, everything else (including custom) daily.
 * Keep the two in sync - the chart labels depend on it.
 */
export function granularityForRange(rangeKey: DateRangeKey): ChartGranularity {
  if (rangeKey === 'all') return 'monthly';
  if (rangeKey === '180d' || rangeKey === '365d' || rangeKey === 'ytd') return 'weekly';
  return 'daily';
}

export function formatBucketLabel(bucketIso: string, granularity: ChartGranularity): string {
  const d = dayjs(bucketIso);
  if (granularity === 'monthly') return d.format('MMM YYYY');
  return d.year() === dayjs().year() ? d.format('D MMM') : d.format('D MMM YYYY');
}