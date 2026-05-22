// RSI Gauge — SVG arc
export function RSIGauge({ rsi }) {
  if (rsi == null) return <div style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>RSI: N/A</div>;

  const clampedRsi = Math.max(0, Math.min(100, rsi));
  // Map 0-100 to arc: start at 210°, sweep 120° (so 0=red left, 50=yellow top, 100=green right)
  const startAngle = 210;
  const sweepAngle = 120;
  const angle = startAngle + (clampedRsi / 100) * sweepAngle;
  const rad = (a) => (a * Math.PI) / 180;
  const cx = 50, cy = 54, r = 36;

  function arcPath(start, end, color) {
    const s = rad(start), e = rad(end);
    const x1 = cx + r * Math.cos(s), y1 = cy + r * Math.sin(s);
    const x2 = cx + r * Math.cos(e), y2 = cy + r * Math.sin(e);
    const large = end - start > 180 ? 1 : 0;
    return <path d={`M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" />;
  }

  // Needle
  const needleRad = rad(angle);
  const nx = cx + (r - 8) * Math.cos(needleRad);
  const ny = cy + (r - 8) * Math.sin(needleRad);

  const color = rsi < 30 ? "#00d4a0" : rsi > 70 ? "#ff4d6d" : "#f59e0b";
  const label = rsi < 30 ? "Oversold" : rsi > 70 ? "Overbought" : rsi < 45 ? "Weak" : rsi > 55 ? "Strong" : "Neutral";

  return (
    <div style={{ textAlign: "center" }}>
      <svg width="100" height="64" viewBox="0 0 100 64">
        {/* Background arc */}
        {arcPath(210, 330, "rgba(255,255,255,0.08)")}
        {/* Colored fill arc */}
        {arcPath(210, angle, color)}
        {/* Needle dot */}
        <circle cx={nx} cy={ny} r="4" fill={color} />
        <circle cx={cx} cy={cy} r="3" fill="var(--text-muted)" />
        {/* RSI value */}
        <text x={cx} y={cy - 10} textAnchor="middle" fontSize="13" fontWeight="700" fill={color} fontFamily="JetBrains Mono, monospace">
          {rsi.toFixed(1)}
        </text>
      </svg>
      <div style={{ fontSize: "0.7rem", color, fontWeight: 600, marginTop: -8 }}>{label}</div>
      <div style={{ fontSize: "0.65rem", color: "var(--text-muted)", marginTop: 2 }}>RSI(14)</div>
    </div>
  );
}

// MACD Mini Histogram Bars
export function MACDHistogram({ series = [], isBullish, crossover }) {
  if (!series || series.length === 0) {
    return <div style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>MACD: N/A</div>;
  }

  const max = Math.max(...series.map(Math.abs)) || 1;
  const barW = 4, gap = 2;
  const totalW = series.length * (barW + gap);
  const chartH = 40;

  const crossColor = crossover === "bullish_crossover" ? "var(--gain)"
    : crossover === "bearish_crossover" ? "var(--loss)" : "var(--text-muted)";
  const crossLabel = crossover === "bullish_crossover" ? "↑ Bullish Cross"
    : crossover === "bearish_crossover" ? "↓ Bearish Cross" : isBullish ? "Above Signal" : "Below Signal";

  return (
    <div style={{ textAlign: "center" }}>
      <svg width={totalW} height={chartH} viewBox={`0 0 ${totalW} ${chartH}`}>
        {series.map((v, i) => {
          const pct = Math.abs(v) / max;
          const h = Math.max(1, pct * (chartH / 2 - 2));
          const color = v >= 0 ? "#00d4a0" : "#ff4d6d";
          const x = i * (barW + gap);
          const y = v >= 0 ? chartH / 2 - h : chartH / 2;
          return <rect key={i} x={x} y={y} width={barW} height={h} fill={color} rx="1" opacity="0.85" />;
        })}
        <line x1={0} y1={chartH / 2} x2={totalW} y2={chartH / 2} stroke="rgba(255,255,255,0.1)" strokeWidth="0.5" />
      </svg>
      <div style={{ fontSize: "0.7rem", color: crossColor, fontWeight: 600, marginTop: 2 }}>{crossLabel}</div>
      <div style={{ fontSize: "0.65rem", color: "var(--text-muted)", marginTop: 1 }}>MACD(12,26,9)</div>
    </div>
  );
}

// Bollinger %B Bar
export function BollingerBar({ pct }) {
  if (pct == null) return null;
  const clamped = Math.max(0, Math.min(1, pct));
  const color = clamped < 0.2 ? "var(--gain)" : clamped > 0.8 ? "var(--loss)" : "var(--accent)";
  const label = clamped < 0.2 ? "Near Lower Band" : clamped > 0.8 ? "Near Upper Band" : "Mid Range";

  return (
    <div style={{ width: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.65rem", color: "var(--text-muted)", marginBottom: 3 }}>
        <span>Lower</span><span>Bollinger %B</span><span>Upper</span>
      </div>
      <div style={{ height: 6, background: "var(--bg-elevated)", borderRadius: 3, position: "relative" }}>
        <div style={{
          position: "absolute", left: `${clamped * 100}%`, top: "50%",
          transform: "translate(-50%, -50%)", width: 10, height: 10,
          borderRadius: "50%", background: color, boxShadow: `0 0 6px ${color}`,
        }} />
        <div style={{ height: "100%", width: `${clamped * 100}%`, background: `${color}30`, borderRadius: 3 }} />
      </div>
      <div style={{ fontSize: "0.65rem", color, marginTop: 3, textAlign: "center", fontWeight: 600 }}>
        {label} ({(clamped * 100).toFixed(0)}%)
      </div>
    </div>
  );
}
