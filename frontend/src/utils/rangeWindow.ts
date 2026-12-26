import dayjs from 'dayjs';
import { DateRangeKey } from '../types';

/**
 * Human-readable window for a dashboard range. N-day ranges are
 * calendar-aligned (start = local midnight of today - (N-1) days) so the
 * caption matches the server's `resolve_range` and the chart buckets.
 */
export function rangeWindowLabel(range: DateRangeKey, from?: string, to?: string): string {
  const today = dayjs().endOf('day');
  if (range === 'all') return 'All time';
  if (range === 'ytd') {
    return `${dayjs().startOf('year').format('D MMM YYYY')} – ${today.format('D MMM YYYY')}`;
  }
  if (range === 'custom') {
    if (from && to) return `${dayjs(from).format('D MMM YYYY')} – ${dayjs(to).format('D MMM YYYY')}`;
    if (from) return `${dayjs(from).format('D MMM YYYY')} – now`;
    if (to) return `Up to ${dayjs(to).format('D MMM YYYY')}`;
    return 'Custom range';
  }
  const days = Number(range.replace('d', ''));
  if (!Number.isFinite(days) || days <= 0) return 'Selected range';
  const start = today.subtract(days - 1, 'day').startOf('day');
  return `${start.format('D MMM YYYY')} – ${today.format('D MMM YYYY')}`;
}