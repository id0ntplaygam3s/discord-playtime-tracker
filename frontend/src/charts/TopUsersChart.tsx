import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { RankedPlaytime, GameUserPlaytime } from '../types';
import { formatDuration } from '../utils/time';

const truncate = (label: string, max = 22) => (label.length <= max ? label : `${label.slice(0, max - 1)}...`);
const formatLabelDuration = (value: unknown) => formatDuration(Number(value || 0));

interface TopUsersChartProps {
  data: Array<RankedPlaytime | GameUserPlaytime & { avatar_url?: string | null }>;
  title?: string;
  height?: number;
  showValues?: boolean;
  barColor?: string;
  rowColorsByName?: Record<string, string>;
  frameless?: boolean;
}

export default function TopUsersChart({
  data,
  title = 'Most Active Players',
  height = 320,
  showValues = false,
  barColor = 'var(--accent)',
  rowColorsByName,
  frameless = false,
}: TopUsersChartProps) {
  const yAxisWidth = Math.min(
    280,
    Math.max(
      140,
      data.reduce((max, row) => Math.max(max, Math.min(row.name.length, 36) * 7), 140)
    )
  );

  const chart = (
    <>
      {title ? <h3>{title}</h3> : null}
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 24, left: 16, bottom: 8 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" width={yAxisWidth} stroke="var(--muted)" tickFormatter={(v) => truncate(String(v))} />
          <Tooltip
            formatter={(value: number) => [formatDuration(value), 'Total play time']}
            labelFormatter={(label) => String(label)}
            contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text)' }}
          />
          <Bar
            dataKey="total_seconds"
            fill={barColor}
            radius={[6, 6, 6, 6]}
            isAnimationActive
            animationDuration={700}
            animationEasing="ease-out"
          >
            {data.map((row) => (
              <Cell key={`user-${row.id}`} fill={rowColorsByName?.[row.name] || barColor} />
            ))}
            {showValues && (
              <LabelList dataKey="total_seconds" position="right" formatter={formatLabelDuration} fill="var(--muted)" />
            )}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </>
  );

  if (frameless) return chart;
  return <div className="panel">{chart}</div>;
}
