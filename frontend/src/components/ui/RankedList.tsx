import { ReactNode } from 'react';
import { formatDuration } from '../../utils/time';

export interface RankedListRow {
  id: number;
  name: string;
  totalSeconds: number;
  /** Small secondary line under the name (e.g. session counts). */
  sub?: ReactNode;
  /** Stacked bar segments (split-by-player etc.); each value in seconds. */
  segments?: Array<{ key: string; value: number; color: string }>;
  avatarUrl?: string | null;
}

export interface SplitPlayer {
  key: string;
  name: string;
  color: string;
}

interface RankedListProps {
  rows: RankedListRow[];
  selectedId?: number | null;
  onSelect?: (id: number) => void;
  splitPlayers?: SplitPlayer[];
  showLegend?: boolean;
  showValues?: boolean;
  /** Hide the initial/avatar circle (e.g. game rows, which have no avatar). */
  showAvatars?: boolean;
  formatValue?: (seconds: number) => string;
  emptyMessage?: string;
}

function initialOf(name: string): string {
  return (name.trim()[0] || '?').toUpperCase();
}

export default function RankedList({
  rows,
  selectedId,
  onSelect,
  splitPlayers = [],
  showLegend = false,
  showValues = true,
  showAvatars = true,
  formatValue = formatDuration,
  emptyMessage = 'Nothing here yet.',
}: RankedListProps) {
  if (rows.length === 0) {
    return <div className="empty">{emptyMessage}</div>;
  }

  const maxSeconds = Math.max(
    1,
    ...rows.map((row) =>
      row.segments ? row.segments.reduce((sum, seg) => sum + seg.value, 0) : row.totalSeconds,
    ),
  );

  const playerColor = (key: string): string =>
    splitPlayers.find((p) => p.key === key)?.color || 'var(--accent)';

  return (
    <div className="rank-list">
      {rows.map((row, index) => {
        const value = row.segments
          ? row.segments.reduce((sum, seg) => sum + seg.value, 0)
          : row.totalSeconds;
        const interactive = Boolean(onSelect);
        const selected = selectedId === row.id;
        const Tag = interactive ? 'button' : 'div';

        return (
          <Tag
            key={row.id}
            {...(interactive
              ? {
                  type: 'button' as const,
                  onClick: () => onSelect?.(row.id),
                  'aria-pressed': selected || undefined,
                  className: `rank-row is-button${selected ? ' is-selected' : ''}${showAvatars ? '' : ' no-avatar'}`,
                }
              : {
                  className: `rank-row${selected ? ' is-selected' : ''}${showAvatars ? '' : ' no-avatar'}`,
                })}
          >
            <span className="rank-num">{index + 1}</span>
            {showAvatars && (
              <span className="rank-avatar" aria-hidden="true">
                {row.avatarUrl ? <img src={row.avatarUrl} alt="" loading="lazy" /> : initialOf(row.name)}
              </span>
            )}
            <span className="rank-main">
              <span className="rank-name-line">
                <span className="rank-name">{row.name}</span>
              </span>
              {row.sub && <span className="rank-sub">{row.sub}</span>}
              <span className="rank-bar" aria-hidden="true">
                {row.segments ? (
                  row.segments.map((seg) => (
                    <span
                      key={seg.key}
                      className="rank-bar-seg"
                      style={{
                        width: `${(seg.value / maxSeconds) * 100}%`,
                        background: seg.color,
                      }}
                    />
                  ))
                ) : (
                  <span
                    className="rank-bar-fill"
                    style={{ width: `${Math.max(2, (value / maxSeconds) * 100)}%` }}
                  />
                )}
              </span>
            </span>
            {showValues && <span className="rank-value">{formatValue(value)}</span>}
          </Tag>
        );
      })}
      {showLegend && splitPlayers.length > 1 && (
        <div className="rank-legend">
          {splitPlayers.map((player) => (
            <span key={player.key}>
              <span className="rank-legend-swatch" style={{ background: playerColor(player.key) }} />
              {player.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
