import { useCallback, useState } from 'react';

export interface DisplayOptions {
  splitByPlayer: boolean;
  showLegend: boolean;
  showValues: boolean;
  showRangeDates: boolean;
  showDateAxis: boolean;
}

const STORAGE_KEY = 'tracker_display_options';

const DEFAULTS: DisplayOptions = {
  splitByPlayer: false,
  showLegend: true,
  showValues: true,
  showRangeDates: true,
  showDateAxis: true,
};

function readStored(): DisplayOptions {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<DisplayOptions>;
    return {
      splitByPlayer: typeof parsed.splitByPlayer === 'boolean' ? parsed.splitByPlayer : DEFAULTS.splitByPlayer,
      showLegend: typeof parsed.showLegend === 'boolean' ? parsed.showLegend : DEFAULTS.showLegend,
      showValues: typeof parsed.showValues === 'boolean' ? parsed.showValues : DEFAULTS.showValues,
      showRangeDates: typeof parsed.showRangeDates === 'boolean' ? parsed.showRangeDates : DEFAULTS.showRangeDates,
      showDateAxis: typeof parsed.showDateAxis === 'boolean' ? parsed.showDateAxis : DEFAULTS.showDateAxis,
    };
  } catch {
    return DEFAULTS;
  }
}

export function useDisplayOptions(): [DisplayOptions, (patch: Partial<DisplayOptions>) => void] {
  const [options, setOptions] = useState<DisplayOptions>(readStored);

  const update = useCallback((patch: Partial<DisplayOptions>) => {
    setOptions((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* storage full or blocked - keep in-memory state */
      }
      return next;
    });
  }, []);

  return [options, update];
}