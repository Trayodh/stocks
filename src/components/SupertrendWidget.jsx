// Supertrend mini SVG chart — shows the last N candles with
// the Supertrend line colored green (bullish) or red (bearish)
export function SupertrendChart({ series = [], currentPrice }) {
  if (!series || series.length < 3) return null;

  const values = series.map(s => s.value);
  const min = Math.min(...values, currentPrice ?? Infinity) * 0.998;
  const max = Math.max(...values, currentPrice ?? -Infinity) * 1.002;
  const range = max - min || 1;

  const W = 200, H = 56;
  const toX = i => (i / (series.length - 1)) * W;
  const toY = v => H - ((v - min) / range) * H;

  // Build path segments split by direction change
  const segments = [];
  let cur = null;
  series.forEach((pt, i) => {
    if (!cur || cur.dir !== pt.dir) {
      if (cur) segments.push(cur);
      cur = { dir: pt.dir, points: [] };
    }
    cur.points.push({ x: toX(i), y: toY(pt.value) });
  });
  if (cur) segments.push(cur);

  const toPath = pts => pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const lastPt = series[series.length - 1];
  const isLast = lastPt.dir === 1;

  return (
    <div style={{ width: "100%" }}>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ display: "block" }}>
        {/* Zero line */}
        <line x1={0} y1={H / 2} x2={W} y2={H / 2} stroke="rgba(255,255,255,0.05)" strokeWidth="0.5" />

        {/* Supertrend segments */}
        {segments.map((seg, i) => (
          <path
            key={i}
            d={toPath(seg.points)}
            fill="none"
            stroke={seg.dir === 1 ? "#00d4a0" : "#ff4d6d"}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {/* Current price dot */}
        {currentPrice != null && (
          <circle
            cx={W}
            cy={toY(currentPrice)}
            r="3"
            fill={isLast ? "#00d4a0" : "#ff4d6d"}
            opacity="0.9"
          />
        )}
      </svg>
    </div>
  );
}

// Supertrend signal pill
export function SupertrendBadge({ supertrend }) {
  if (!supertrend || supertrend.direction == null) {
    return (
      <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>Supertrend: N/A</div>
    );
  }

  const bull = supertrend.isBullish;
  const fresh = supertrend.changedRecently;
  const color = bull ? "#00d4a0" : "#ff4d6d";
  const bg    = bull ? "rgba(0,212,160,0.1)" : "rgba(255,77,109,0.1)";
  const border = bull ? "rgba(0,212,160,0.3)" : "rgba(255,77,109,0.3)";
  const icon  = bull ? "▲" : "▼";
  const label = bull ? "BULLISH" : "BEARISH";

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
      <div style={{
        display: "inline-flex", alignItems: "center", gap: 6,
        padding: "5px 14px", borderRadius: 20,
        background: bg, border: `1px solid ${border}`, color,
        fontWeight: 800, fontSize: "0.8rem", letterSpacing: "0.04em",
      }}>
        <span style={{ fontSize: "0.75rem" }}>{icon}</span>
        <span>Supertrend {label}</span>
        {fresh && (
          <span style={{
            fontSize: "0.62rem", background: color, color: "#0a0e1a",
            padding: "1px 6px", borderRadius: 10, fontWeight: 900,
          }}>NEW</span>
        )}
      </div>
      <div style={{ fontSize: "0.68rem", color: "var(--text-muted)" }}>
        {bull ? "Support" : "Resistance"}: ₹{supertrend.value?.toLocaleString("en-IN")}
        &nbsp;·&nbsp;ATR({supertrend.period}) × {supertrend.multiplier}
      </div>
    </div>
  );
}
