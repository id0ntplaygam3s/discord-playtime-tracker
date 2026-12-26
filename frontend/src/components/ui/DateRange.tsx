import { DateRangeKey } from '../../types';

export interface DateRangeOption {
  key: DateRangeKey;
  label: string;
}

interface DateRangeProps {
  options: DateRangeOption[];
  value: DateRangeKey;
  onChange: (key: DateRangeKey) => void;
  customFrom?: string;
  customTo?: string;
  onCustomChange?: (from: string, to: string) => void;
  ariaLabel: string;
}

export default function DateRange({
  options,
  value,
  onChange,
  customFrom,
  customTo,
  onCustomChange,
  ariaLabel,
}: DateRangeProps) {
  return (
    <div className="range-control" role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          className={`range-pill${value === option.key ? ' is-active' : ''}`}
          aria-pressed={value === option.key}
          onClick={() => onChange(option.key)}
        >
          {option.label}
        </button>
      ))}
      {value === 'custom' && onCustomChange && (
        <span className="range-custom-fields">
          <label className="sr-only" htmlFor="range-custom-from">From</label>
          <input
            id="range-custom-from"
            type="date"
            value={customFrom || ''}
            max={customTo || undefined}
            onChange={(e) => onCustomChange(e.target.value, customTo || '')}
          />
          <label className="sr-only" htmlFor="range-custom-to">To</label>
          <input
            id="range-custom-to"
            type="date"
            value={customTo || ''}
            min={customFrom || undefined}
            onChange={(e) => onCustomChange(customFrom || '', e.target.value)}
          />
        </span>
      )}
    </div>
  );
}
