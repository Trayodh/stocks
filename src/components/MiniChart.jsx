export default function MiniChart({ data = [], color = "#00d4a0", width = 80, height = 32 }) {
  if (!data || data.length < 2) {
    return <div style={{ width, height, opacity: 0.2, background: "var(--bg-elevated)", borderRadius: 4 }} />;
  }

  const valid = data.filter(v => v != null && !isNaN(v));
  if (valid.length < 2) return null;

  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const range = max - min || 1;

  const points = valid.map((v, i) => {
    const x = (i / (valid.length - 1)) * width;
    const y = height - ((v - min) / range) * height;
    return `${x},${y}`;
  });

  const pathD = `M ${points.join(" L ")}`;
  const areaD = `M ${points[0]} L ${points.join(" L ")} L ${width},${height} L 0,${height} Z`;

  const trend = valid[valid.length - 1] >= valid[0];
  const c = color !== "#00d4a0" ? color : trend ? "#00d4a0" : "#ff4d6d";
  const fillId = `fill-${Math.random().toString(36).slice(2, 8)}`;

  return (
    <svg width={width} height={height} className="sparkline-svg" viewBox={`0 0 ${width} ${height}`}>
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={c} stopOpacity="0.3" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#${fillId})`} />
      <path d={pathD} fill="none" stroke={c} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
