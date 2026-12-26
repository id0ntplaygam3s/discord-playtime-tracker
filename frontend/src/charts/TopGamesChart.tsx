import { Bar, BarChart, Cell, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { RankedPlaytime } from '../types';
import { formatDuration } from '../utils/time';

const truncate = (label: string, max = 22) => (label.length <= max ? label : `${label.slice(0, max - 1)}...`);
const formatLabelDuration = (value: unknown) => formatDuration(Number(value || 0));

interface TopGamesChartProps {
  data: RankedPlaytime[];
  title?: string;
  height?: number;
  selectedGameId?: number;
  onGameSelect?: (gameId: number) => void;
  onGameOpen?: (gameId: number) => void;
  splitMode?: boolean;
  splitRows?: Array<Record<string, string | number>>;
  splitPlayers?: Array<{ key: string; name: string; color: string }>;
  showLegend?: boolean;
  showValues?: boolean;
  frameless?: boolean;
}

function resolveGameId(entry: any): number {
  const raw = entry?.id ?? entry?.payload?.id;
  return Number(raw || 0);
}

function renderSplitTooltip({ active, label, payload, splitPlayers }: any) {
  if (!active || !payload || payload.length === 0) return null;

  const rows = payload
    .map((item: any) => {
      const value = Number(item?.value || 0);
      const key = String(item?.dataKey || '');
      if (key === 'total_seconds') return null;
      const player = splitPlayers?.find((p: any) => p.key === key);
      return {
        key,
        name: player?.name || key,
        color: player?.color || item?.color || 'var(--muted)',
        value,
      };
    })
    .filter((item: any) => item)
    .filter((item: any) => item.value > 0)
    .sort((a: any, b: any) => b.value - a.value);

  if (rows.length === 0) return null;

  return (
    <div style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', padding: '8px 10px', borderRadius: 8 }}>
      <div style={{ color: 'var(--text)', marginBottom: 6 }}>{String(label)}</div>
      {rows.map((row: any) => (
        <div key={row.key} style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--muted)', marginBottom: 2 }}>
          <span style={{ width: 10, height: 10, borderRadius: 999, background: row.color, display: 'inline-block' }} />
          <span>{row.name}</span>
          <span style={{ marginLeft: 'auto' }}>{formatDuration(row.value)}</span>
        </div>
      ))}
    </div>
  );
}

export default function TopGamesChart({
  data,
  title = 'Most Played Games',
  height = 320,
  selectedGameId,
  onGameSelect,
  onGameOpen,
  splitMode = false,
  splitRows,
  splitPlayers,
  showLegend = true,
  showValues = false,
  frameless = false,
}: TopGamesChartProps) {
  const yAxisWidth = Math.min(
    280,
    Math.max(
      140,
      data.reduce((max, row) => Math.max(max, Math.min(row.name.length, 36) * 7), 140)
    )
  );

  const chartRows = splitMode && splitRows && splitRows.length > 0 ? splitRows : data;

  const handleBarClick = (entry: any) => {
    if (!onGameSelect) return;
    const id = resolveGameId(entry);
    if (id > 0) onGameSelect(id);
  };

  const handleChartRowClick = (state: any) => {
    if (!onGameSelect) return;
    const payload = state?.activePayload?.[0]?.payload;
    const id = resolveGameId(payload);
    if (id > 0) onGameSelect(id);
  };

  const renderGameTick = (props: any) => {
    const { x, y, index } = props;
    const row = chartRows[index] as any;
    if (!row) return <g />;
    const id = Number(row.id || 0);
    const label = truncate(String(row.name || ''), 22);
    return (
      <g transform={`translate(${x},${y})`}>
        <text
          x={-6}
          y={0}
          dy={4}
          textAnchor="end"
          fill="var(--accent)"
          style={{ cursor: onGameOpen ? 'pointer' : 'default', fontSize: '0.85rem', fontWeight: 600 }}
          onClick={(e) => {
            e.stopPropagation();
            if (onGameOpen && id > 0) onGameOpen(id);
          }}
        >
          {label}
        </text>
      </g>
    );
  };

  const chart = (
    <>
      {title ? <h3>{title}</h3> : null}
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={chartRows} layout="vertical" margin={{ top: 8, right: 24, left: 16, bottom: 8 }} onClick={handleChartRowClick}>
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey="name"
            width={yAxisWidth}
            stroke="var(--muted)"
            tick={splitMode ? true : (renderGameTick as any)}
            tickFormatter={(v) => truncate(String(v))}
          />
          <Tooltip
            formatter={(value: number, key: string) => {
              if (splitMode) {
                const player = splitPlayers?.find((p) => p.key === key);
                return [formatDuration(Number(value || 0)), player?.name || key];
              }
              return [formatDuration(Number(value || 0)), 'Total play time'];
            }}
            labelFormatter={(label) => String(label)}
            contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text)' }}
            content={splitMode ? (props) => renderSplitTooltip({ ...props, splitPlayers }) : undefined}
          />
          {splitMode && splitPlayers && splitPlayers.length > 0 ? (
            <>
              {showLegend && <Legend wrapperStyle={{ color: 'var(--muted)' }} />}
              {splitPlayers.map((player, idx) => (
                <Bar
                  key={player.key}
                  dataKey={player.key}
                  name={player.name}
                  stackId="players"
                  fill={player.color}
                  onClick={handleBarClick}
                  isAnimationActive
                  animationDuration={700}
                  animationEasing="ease-out"
                >
                  {showValues && idx === splitPlayers.length - 1 && (
                    <LabelList
                      position="right"
                      formatter={(entry: any) => {
                        const total = splitPlayers.reduce((sum, p) => sum + Number(entry[p.key] || 0), 0);
                        return total >= 1800 ? formatLabelDuration(total) : '';
                      }}
                      fill="var(--muted)"
                    />
                  )}
                </Bar>
              ))}
            </>
          ) : (
            <Bar
              dataKey="total_seconds"
              fill="#FB7185"
              radius={[6, 6, 6, 6]}
              onClick={handleBarClick}
              isAnimationActive
              animationDuration={700}
              animationEasing="ease-out"
            >
              {data.map((row) => (
                <Cell
                  key={`game-${row.id}`}
                  fill={selectedGameId && row.id === selectedGameId ? '#f97316' : '#FB7185'}
                  cursor={onGameSelect ? 'pointer' : 'default'}
                />
              ))}
              {showValues && (
                <LabelList dataKey="total_seconds" position="right" formatter={formatLabelDuration} fill="var(--muted)" />
              )}
            </Bar>
          )}
        </BarChart>
      </ResponsiveContainer>
    </>
  );

  if (frameless) return chart;
  return <div className="panel">{chart}</div>;
}
