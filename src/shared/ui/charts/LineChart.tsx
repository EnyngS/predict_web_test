import type { ReactNode } from 'react';

type Point = { x: number; y: number | null | undefined };
type Series = {
  label: string;
  color?: string;
  points: Point[];
};

type Props = {
  series: Series[];
  width?: number;
  height?: number;
  showLegend?: boolean;
  xLabel?: ReactNode;
  yLabel?: ReactNode;
  xFormat?: (value: number) => string;
  yFormat?: (value: number) => string;
};

const DEFAULT_COLORS = [
  'var(--mantine-color-blue-5, #228be6)',
  'var(--mantine-color-teal-5, #12b886)',
  'var(--mantine-color-orange-5, #fd7e14)',
  'var(--mantine-color-violet-5, #845ef7)',
];

const AXIS_COLOR = 'var(--mantine-color-dark-3, #adb5bd)';
const TEXT_COLOR = 'var(--mantine-color-text, #111)';

export const LineChart = ({
  series,
  width = 360,
  height = 200,
  showLegend = true,
  xLabel,
  yLabel,
  xFormat,
  yFormat,
}: Props) => {
  const prepared = series
    .map((line, idx) => {
      const points = line.points
        .filter(
          (point) =>
            typeof point.x === 'number' &&
            typeof point.y === 'number' &&
            Number.isFinite(point.x) &&
            Number.isFinite(point.y as number),
        )
        .sort((a, b) => a.x - b.x);
      return {
        ...line,
        color: line.color ?? DEFAULT_COLORS[idx % DEFAULT_COLORS.length],
        points,
      };
    })
    .filter((line) => line.points.length > 0);

  if (!prepared.length) {
    return (
      <div
        style={{
          width,
          height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: AXIS_COLOR,
          fontSize: 12,
        }}
      >
        No data
      </div>
    );
  }

  const padding = 32;
  const innerWidth = width - padding * 2;
  const innerHeight = height - padding * 2;

  const xs = prepared.flatMap((line) => line.points.map((p) => p.x));
  const ys = prepared.flatMap((line) => line.points.map((p) => p.y ?? 0));
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const xRange = maxX - minX || 1;
  const yRange = maxY - minY || 1;

  const toX = (x: number) => padding + ((x - minX) / xRange) * innerWidth;
  const toY = (y: number) => height - padding - ((y - minY) / yRange) * innerHeight;

  const formatX = xFormat ?? ((value: number) => value.toFixed(0));
  const formatY = yFormat ?? ((value: number) => value.toFixed(2));

  return (
    <div style={{ width }}>
      <svg width={width} height={height} role="img">
        <line
          x1={padding}
          y1={padding}
          x2={padding}
          y2={height - padding}
          stroke={AXIS_COLOR}
          strokeWidth={1}
        />
        <line
          x1={padding}
          y1={height - padding}
          x2={width - padding}
          y2={height - padding}
          stroke={AXIS_COLOR}
          strokeWidth={1}
        />
        {prepared.map((line) => {
          const pathD = line.points
            .map((point, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(point.x)} ${toY(point.y as number)}`)
            .join(' ');
          return (
            <g key={line.label}>
              <path d={pathD} fill="none" stroke={line.color} strokeWidth={2} />
              {line.points.map((point, idx) => (
                <circle
                  key={`${line.label}-${idx}`}
                  cx={toX(point.x)}
                  cy={toY(point.y as number)}
                  r={3}
                  fill={line.color}
                  opacity={0.9}
                />
              ))}
            </g>
          );
        })}

        <text x={padding} y={padding - 8} fontSize={10} fill={TEXT_COLOR}>
          {formatY(maxY)}
        </text>
        <text x={padding} y={height - padding + 16} fontSize={10} fill={TEXT_COLOR}>
          {formatY(minY)}
        </text>
        <text x={padding} y={height - padding + 28} fontSize={10} fill={TEXT_COLOR}>
          {formatX(minX)}
        </text>
        <text
          x={width - padding}
          y={height - padding + 28}
          fontSize={10}
          textAnchor="end"
          fill={TEXT_COLOR}
        >
          {formatX(maxX)}
        </text>

        {xLabel ? (
          <text
            x={width / 2}
            y={height - 4}
            fontSize={11}
            textAnchor="middle"
            fill={TEXT_COLOR}
          >
            {xLabel}
          </text>
        ) : null}
        {yLabel ? (
          <text
            x={12}
            y={height / 2}
            fontSize={11}
            textAnchor="middle"
            transform={`rotate(-90 12 ${height / 2})`}
            fill={TEXT_COLOR}
          >
            {yLabel}
          </text>
        ) : null}
      </svg>
      {showLegend ? (
        <div
          style={{
            display: 'flex',
            gap: 12,
            marginTop: 6,
            flexWrap: 'wrap',
            fontSize: 12,
            color: TEXT_COLOR,
          }}
        >
          {prepared.map((line) => (
            <div key={line.label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span
                aria-hidden
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 6,
                  background: line.color,
                  display: 'inline-block',
                }}
              />
              <span>{line.label}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
};
