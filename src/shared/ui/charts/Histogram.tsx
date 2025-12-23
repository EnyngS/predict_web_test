type Bin = {
  label: string;
  value: number;
};

type Props = {
  bins: Bin[];
  width?: number;
  height?: number;
  color?: string;
};

const AXIS_COLOR = 'var(--mantine-color-dark-3, #adb5bd)';
const TEXT_COLOR = 'var(--mantine-color-text, #111)';

export const Histogram = ({
  bins,
  width = 360,
  height = 200,
  color = 'var(--mantine-color-blue-5, #228be6)',
}: Props) => {
  if (!bins.length) {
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
  const maxValue = Math.max(...bins.map((bin) => bin.value), 1);
  const barWidth = innerWidth / bins.length;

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
        {bins.map((bin, idx) => {
          const normalizedHeight = (bin.value / maxValue) * innerHeight;
          const x = padding + idx * barWidth + barWidth * 0.1;
          const y = height - padding - normalizedHeight;
          return (
            <g key={bin.label}>
              <rect
                x={x}
                y={y}
                width={barWidth * 0.8}
                height={normalizedHeight}
                fill={color}
                opacity={0.8}
                rx={3}
              />
              <text
                x={x + barWidth * 0.4}
                y={height - padding + 14}
                fontSize={10}
                textAnchor="middle"
                fill={TEXT_COLOR}
              >
                {bin.label}
              </text>
              <text
                x={x + barWidth * 0.4}
                y={y - 4}
                fontSize={10}
                textAnchor="middle"
                fill={TEXT_COLOR}
              >
                {bin.value}
              </text>
            </g>
          );
        })}
        <text x={padding} y={padding - 8} fontSize={10} fill={TEXT_COLOR}>
          max {maxValue}
        </text>
        <text x={padding} y={height - padding + 26} fontSize={10} fill={TEXT_COLOR}>
          bins
        </text>
      </svg>
    </div>
  );
};
