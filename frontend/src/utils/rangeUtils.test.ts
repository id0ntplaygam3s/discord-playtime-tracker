import { describe, expect, it } from 'vitest';
import dayjs from 'dayjs';
import { formatBucketLabel, granularityForRange } from './chartGranularity';
import { rangeWindowLabel } from './rangeWindow';

describe('granularityForRange (server mirror)', () => {
  it('buckets short and custom ranges daily', () => {
    expect(granularityForRange('7d')).toBe('daily');
    expect(granularityForRange('14d')).toBe('daily');
    expect(granularityForRange('30d')).toBe('daily');
    expect(granularityForRange('60d')).toBe('daily');
    expect(granularityForRange('90d')).toBe('daily');
    expect(granularityForRange('custom')).toBe('daily');
  });

  it('buckets long ranges weekly', () => {
    expect(granularityForRange('180d')).toBe('weekly');
    expect(granularityForRange('365d')).toBe('weekly');
    expect(granularityForRange('ytd')).toBe('weekly');
  });

  it('buckets all-time monthly', () => {
    expect(granularityForRange('all')).toBe('monthly');
  });
});

describe('formatBucketLabel', () => {
  it('formats monthly buckets as month + year', () => {
    expect(formatBucketLabel('2026-12-01T00:00:00', 'monthly')).toBe('Dec 2026');
  });

  it('formats daily/weekly buckets without the year in the current year', () => {
    const currentYear = dayjs().year();
    expect(formatBucketLabel(`${currentYear}-03-09T00:00:00`, 'daily')).toBe('9 Mar');
    expect(formatBucketLabel(`${currentYear}-11-24T00:00:00`, 'weekly')).toBe('24 Nov');
  });

  it('includes the year when the bucket is from another year', () => {
    const otherYear = dayjs().year() - 1;
    expect(formatBucketLabel(`${otherYear}-11-27T00:00:00`, 'daily')).toBe(`27 Nov ${otherYear}`);
  });
});

describe('rangeWindowLabel', () => {
  it('calendar-aligns N-day windows to include today', () => {
    const today = dayjs().endOf('day');
    const start = today.subtract(6, 'day').startOf('day');
    expect(rangeWindowLabel('7d')).toBe(`${start.format('D MMM YYYY')} – ${today.format('D MMM YYYY')}`);
    const start14 = today.subtract(13, 'day').startOf('day');
    expect(rangeWindowLabel('14d')).toBe(`${start14.format('D MMM YYYY')} – ${today.format('D MMM YYYY')}`);
  });

  it('describes all-time and YTD', () => {
    expect(rangeWindowLabel('all')).toBe('All time');
    const jan1 = dayjs().startOf('year');
    expect(rangeWindowLabel('ytd')).toContain(jan1.format('D MMM YYYY'));
  });

  it('describes custom ranges from the given bounds', () => {
    expect(rangeWindowLabel('custom', '2026-11-27', '2026-12-26')).toBe('27 Nov 2026 – 26 Dec 2026');
    expect(rangeWindowLabel('custom', '2026-11-27')).toContain('27 Nov 2026');
    expect(rangeWindowLabel('custom', undefined, '2026-12-26')).toContain('26 Dec 2026');
    expect(rangeWindowLabel('custom')).toBe('Custom range');
  });
});