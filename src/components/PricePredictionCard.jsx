import { useMemo } from "react";

const COLORS = {
  hist:    "#6366f1",
  base:    "#f59e0b",
  upper2:  "rgba(0,212,160,0.08)",
  upper1:  "rgba(0,212,160,0.16)",
  lower1:  "rgba(255,77,109,0.16)",
  lower2:  "rgba(255,77,109,0.08)",
  bull:    "#00d4a0",
  bear:    "#ff4d6d",
  support: "rgba(0,212,160,0.5)",
  resist:  "rgba(255,77,109,0.5)",
  today:   "rgba(255,255,255,0.2)",
};

function PredictionChart({ prediction }) {
  const { historicalSlice: hist, projected, lastPrice, keyLevels } = prediction;

  // Layout
  const W = 600, H = 200;
  const PAD = { top: 14, bottom: 28, left: 52, right: 16 };
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;

  const histLen = hist.length;
  const projLen = projected.length;
  const totalLen = histLen + projLen;

  // Collect all values for y-scale
  const allVals = [
    ...hist,
    ...projected.map(p => p.upper2),
    ...projected.map(p => p.lower2),
  ].filter(Boolean);
  const yMin = Math.min(...allVals) * 0.995;
  const yMax = Math.max(...allVals) * 1.005;
  const yRange = yMax - yMin || 1;

  const toX = i => PAD.left + (i / (totalLen - 1)) * chartW;
  const toY = v => PAD.top + chartH - ((v - yMin) / yRange) * chartH;

  const todayX = toX(histLen - 1);

  // Historical path
  const histPath = hist
    .map((v, i) => `${i === 0 ? "M" : "L"} ${toX(i).toFixed(1)} ${toY(v).toFixed(1)}`)
    .join(" ");

  // Projected base path
  const basePath = projected
    .map((p, i) => `${i === 0 ? `M ${todayX.toFixed(1)} ${toY(lastPrice).toFixed(1)} L` : "L"} ${toX(histLen + i).toFixed(1)} ${toY(p.base).toFixed(1)}`)
    .join(" ");

  // Confidence band paths (filled areas)
  const band = (upper, lower) => {
    const fwd = projected.map((p, i) => ({
      x: toX(histLen + i),
      u: toY(p[upper]),
      l: toY(p[lower]),
    }));
    const top = fwd.map((p, i) => `${i === 0 ? `M ${todayX.toFixed(1)} ${toY(lastPrice).toFixed(1)} L` : "L"} ${p.x.toFixed(1)} ${p.u.toFixed(1)}`).join(" ");
    const bot = [...fwd].reverse().map((p, i) => `${i === 0 ? "L" : "L"} ${p.x.toFixed(1)} ${p.l.toFixed(1)}`).join(" ");
    return `${top} ${bot} Z`;
  };

  // Price y-axis ticks
  const tickCount = 5;
  const ticks = Array.from({ length: tickCount }, (_, i) => {
    const val = yMin + (i / (tickCount - 1)) * yRange;
    return { y: toY(val), label: `₹${Math.round(val).toLocaleString("en-IN")}` };
  });

  // Scenario end dots
  const lastX = toX(totalLen - 1);
  const bullY  = toY(prediction.scenarios.bull);
  const baseY  = toY(prediction.scenarios.base);
  const bearY  = toY(prediction.scenarios.bear);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      style={{ display: "block", overflow: "visible" }}
      aria-label="Price prediction chart"
    >
      {/* Y-axis ticks */}
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={PAD.left - 4} y1={t.y} x2={PAD.left + chartW} y2={t.y}
            stroke="rgba(255,255,255,0.05)" strokeWidth="0.5" />
          <text x={PAD.left - 6} y={t.y + 4} textAnchor="end"
            fill="rgba(255,255,255,0.35)" fontSize="8">{t.label}</text>
        </g>
      ))}

      {/* Key levels */}
      {keyLevels.support && (() => {
        const y = toY(keyLevels.support);
        return y > PAD.top && y < PAD.top + chartH ? (
          <line key="sup" x1={PAD.left} y1={y} x2={W - PAD.right} y2={y}
            stroke={COLORS.support} strokeWidth="0.8" strokeDasharray="4 4" />
        ) : null;
      })()}
      {keyLevels.resistance && (() => {
        const y = toY(keyLevels.resistance);
        return y > PAD.top && y < PAD.top + chartH ? (
          <line key="res" x1={PAD.left} y1={y} x2={W - PAD.right} y2={y}
            stroke={COLORS.resist} strokeWidth="0.8" strokeDasharray="4 4" />
        ) : null;
      })()}

      {/* Today divider */}
      <line x1={todayX} y1={PAD.top} x2={todayX} y2={PAD.top + chartH}
        stroke={COLORS.today} strokeWidth="1" strokeDasharray="3 3" />
      <text x={todayX + 4} y={PAD.top + 10} fill="rgba(255,255,255,0.4)" fontSize="8">Today</text>

      {/* 2σ band */}
      <path d={band("upper2", "lower2")} fill={COLORS.upper2} />
      {/* 1σ band */}
      <path d={band("upper1", "lower1")} fill={COLORS.upper1} />

      {/* Base projection */}
      <path d={basePath} fill="none" stroke={COLORS.base}
        strokeWidth="1.5" strokeDasharray="5 3" opacity="0.85" />

      {/* Historical line */}
      <path d={histPath} fill="none" stroke={COLORS.hist} strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round" />

      {/* Last price dot */}
      <circle cx={todayX} cy={toY(lastPrice)} r="3" fill={COLORS.hist} />

      {/* Scenario end dots + labels */}
      <circle cx={lastX} cy={bullY} r="4" fill={COLORS.bull} />
      <text x={lastX + 5} y={bullY + 4} fill={COLORS.bull} fontSize="8" fontWeight="bold">
        ₹{prediction.scenarios.bull.toLocaleString("en-IN")}
      </text>

      <circle cx={lastX} cy={baseY} r="3" fill={COLORS.base} />
      <text x={lastX + 5} y={baseY + 4} fill={COLORS.base} fontSize="8">
        ₹{prediction.scenarios.base.toLocaleString("en-IN")}
      </text>

      <circle cx={lastX} cy={bearY} r="4" fill={COLORS.bear} />
      <text x={lastX + 5} y={bearY + 4} fill={COLORS.bear} fontSize="8" fontWeight="bold">
        ₹{prediction.scenarios.bear.toLocaleString("en-IN")}
      </text>

      {/* X-axis labels */}
      <text x={PAD.left} y={H - 4} fill="rgba(255,255,255,0.3)" fontSize="8">
        -{historicalSlice?.length ?? 60}d
      </text>
      <text x={todayX} y={H - 4} textAnchor="middle" fill="rgba(255,255,255,0.3)" fontSize="8">
        Now
      </text>
      <text x={W - PAD.right} y={H - 4} textAnchor="end" fill="rgba(255,255,255,0.3)" fontSize="8">
        +30d
      </text>
    </svg>
  );
}

function ProbabilityBar({ bullProb, bearProb }) {
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: "0.72rem" }}>
        <span style={{ color: "var(--gain)", fontWeight: 700 }}>▲ {bullProb}% Bull</span>
        <span style={{ color: "var(--loss)", fontWeight: 700 }}>Bear {bearProb}% ▼</span>
      </div>
      <div style={{
        height: 6, borderRadius: 3, overflow: "hidden",
        display: "flex", background: "var(--bg-elevated)",
      }}>
        <div style={{
          width: `${bullProb}%`, height: "100%",
          background: "linear-gradient(90deg, var(--gain), #22c55e)",
          transition: "width 0.6s ease",
        }} />
        <div style={{
          flex: 1, height: "100%",
          background: "linear-gradient(90deg, #f59e0b, var(--loss))",
        }} />
      </div>
    </div>
  );
}

export default function PricePredictionCard({ prediction, aiOutlook }) {
  if (!prediction) return null;

  const { lastPrice, scenarios, trend, dailyVol, annualizedVol, bullProb, bearProb,
          expectedHigh, expectedLow, keyLevels, forwardDays } = prediction;

  const trendIcon  = trend === "uptrend" ? "📈" : trend === "downtrend" ? "📉" : "➡️";
  const trendColor = trend === "uptrend" ? "var(--gain)" : trend === "downtrend" ? "var(--loss)" : "var(--amber)";
  const trendLabel = trend === "uptrend" ? "Uptrend" : trend === "downtrend" ? "Downtrend" : "Sideways";

  const pctChange = (target, base) =>
    `${target >= base ? "+" : ""}${(((target - base) / base) * 100).toFixed(1)}%`;

  return (
    <div style={{
      marginTop: 16,
      border: "1px solid rgba(99,102,241,0.2)",
      borderRadius: "var(--r-md)",
      overflow: "hidden",
      background: "linear-gradient(135deg, rgba(99,102,241,0.04), var(--bg-card))",
    }}>
      {/* Header */}
      <div style={{
        padding: "12px 16px",
        borderBottom: "1px solid rgba(255,255,255,0.06)",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        flexWrap: "wrap", gap: 10,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: "1rem" }}>🔮</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: "0.88rem" }}>
              30-Day Price Prediction
            </div>
            <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
              Linear regression · Historical volatility model
            </div>
          </div>
        </div>
        <div style={{
          display: "flex", alignItems: "center", gap: 6,
          padding: "4px 12px", borderRadius: 20,
          background: trend === "uptrend" ? "rgba(0,212,160,0.1)" : trend === "downtrend" ? "rgba(255,77,109,0.1)" : "rgba(245,158,11,0.1)",
          border: `1px solid ${trendColor}40`,
          color: trendColor, fontWeight: 700, fontSize: "0.78rem",
        }}>
          {trendIcon} {trendLabel}
        </div>
      </div>

      {/* Chart */}
      <div style={{ padding: "16px 12px 8px", borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
        <PredictionChart prediction={prediction} historicalSlice={prediction.historicalSlice} />

        {/* Chart legend */}
        <div style={{ display: "flex", gap: 16, marginTop: 8, flexWrap: "wrap", justifyContent: "center" }}>
          {[
            { color: "#6366f1", label: "Historical", dash: false },
            { color: "#f59e0b", label: "Base projection", dash: true },
            { color: "rgba(0,212,160,0.5)", label: "1σ–2σ bands", dash: false, isBox: true },
            { color: "#00d4a0", label: "Bull target", dot: true },
            { color: "#ff4d6d", label: "Bear target", dot: true },
          ].map(item => (
            <div key={item.label} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: "0.68rem", color: "var(--text-muted)" }}>
              {item.dot ? (
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: item.color }} />
              ) : item.isBox ? (
                <div style={{ width: 14, height: 8, background: item.color, borderRadius: 2 }} />
              ) : (
                <div style={{
                  width: 14, height: 2,
                  background: item.color,
                  borderTop: item.dash ? `2px dashed ${item.color}` : `2px solid ${item.color}`,
                }} />
              )}
              {item.label}
            </div>
          ))}
        </div>
      </div>

      {/* Scenario cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 0, borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
        {[
          { label: "🐻 Bear Case", price: scenarios.bear, color: "var(--loss)", bg: "rgba(255,77,109,0.06)" },
          { label: "⚖️ Base Case", price: scenarios.base, color: "var(--amber)", bg: "rgba(245,158,11,0.06)" },
          { label: "🐂 Bull Case", price: scenarios.bull, color: "var(--gain)", bg: "rgba(0,212,160,0.06)" },
        ].map(s => (
          <div key={s.label} style={{
            padding: "12px 8px", textAlign: "center",
            background: s.bg,
            borderRight: "1px solid rgba(255,255,255,0.05)",
          }}>
            <div style={{ fontSize: "0.68rem", color: "var(--text-muted)", marginBottom: 4 }}>{s.label}</div>
            <div style={{ fontFamily: "JetBrains Mono, monospace", fontWeight: 700, fontSize: "0.95rem", color: s.color }}>
              ₹{s.price?.toLocaleString("en-IN")}
            </div>
            <div style={{ fontSize: "0.65rem", color: s.color, marginTop: 2 }}>
              {pctChange(s.price, lastPrice)}
            </div>
          </div>
        ))}
      </div>

      {/* Stats row */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
        {[
          { label: "Annual Vol",   value: `${annualizedVol}%` },
          { label: "Daily Vol",    value: `${dailyVol}%` },
          { label: "Expected High", value: `₹${expectedHigh?.toLocaleString("en-IN")}`, color: "var(--gain)" },
          { label: "Expected Low",  value: `₹${expectedLow?.toLocaleString("en-IN")}`,  color: "var(--loss)" },
        ].map(s => (
          <div key={s.label} style={{ padding: "10px 12px", borderRight: "1px solid rgba(255,255,255,0.04)", textAlign: "center" }}>
            <div style={{ fontSize: "0.62rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 3 }}>{s.label}</div>
            <div style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "0.82rem", fontWeight: 600, color: s.color ?? "var(--text-primary)" }}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Probability bar */}
      <div style={{ padding: "12px 16px", borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
        <div style={{ fontSize: "0.72rem", color: "var(--text-muted)", marginBottom: 8, fontWeight: 600 }}>
          Directional Probability (30 days)
        </div>
        <ProbabilityBar bullProb={bullProb} bearProb={bearProb} />
      </div>

      {/* Key Levels */}
      {(keyLevels.support || keyLevels.resistance) && (
        <div style={{ padding: "10px 16px", display: "flex", gap: 20, borderBottom: "1px solid rgba(255,255,255,0.04)", flexWrap: "wrap" }}>
          <div style={{ fontSize: "0.7rem" }}>
            <span style={{ color: "var(--text-muted)" }}>Support (20d): </span>
            <span style={{ color: "var(--gain)", fontWeight: 700, fontFamily: "JetBrains Mono, monospace" }}>
              ₹{keyLevels.support?.toLocaleString("en-IN")}
            </span>
          </div>
          <div style={{ fontSize: "0.7rem" }}>
            <span style={{ color: "var(--text-muted)" }}>Resistance (20d): </span>
            <span style={{ color: "var(--loss)", fontWeight: 700, fontFamily: "JetBrains Mono, monospace" }}>
              ₹{keyLevels.resistance?.toLocaleString("en-IN")}
            </span>
          </div>
        </div>
      )}

      {/* AI Outlook section */}
      {aiOutlook && (
        <div style={{ padding: "12px 16px" }}>
          <div style={{ fontSize: "0.7rem", color: "var(--accent)", fontWeight: 700, marginBottom: 8 }}>
            🤖 Gemini AI Outlook
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {aiOutlook.outlook_1m && (
              <div style={{ padding: "10px 12px", background: "rgba(99,102,241,0.06)", border: "1px solid rgba(99,102,241,0.15)", borderRadius: "var(--r-sm)" }}>
                <div style={{ fontSize: "0.65rem", color: "var(--accent)", fontWeight: 700, marginBottom: 4 }}>📅 1-Month Outlook</div>
                <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)", lineHeight: 1.5 }}>{aiOutlook.outlook_1m}</div>
              </div>
            )}
            {aiOutlook.outlook_3m && (
              <div style={{ padding: "10px 12px", background: "rgba(99,102,241,0.06)", border: "1px solid rgba(99,102,241,0.15)", borderRadius: "var(--r-sm)" }}>
                <div style={{ fontSize: "0.65rem", color: "var(--accent)", fontWeight: 700, marginBottom: 4 }}>📅 3-Month Outlook</div>
                <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)", lineHeight: 1.5 }}>{aiOutlook.outlook_3m}</div>
              </div>
            )}
          </div>
          {aiOutlook.predicted_range && (
            <div style={{ marginTop: 10, padding: "8px 12px", background: "rgba(245,158,11,0.06)", border: "1px solid rgba(245,158,11,0.15)", borderRadius: "var(--r-sm)", fontSize: "0.78rem", color: "var(--text-secondary)" }}>
              <span style={{ color: "var(--amber)", fontWeight: 700 }}>🎯 AI Price Range: </span>
              {aiOutlook.predicted_range}
            </div>
          )}
        </div>
      )}

      {/* Disclaimer */}
      <div style={{ padding: "8px 16px", borderTop: "1px solid rgba(255,255,255,0.04)", fontSize: "0.62rem", color: "var(--text-muted)", fontStyle: "italic" }}>
        ⚠ Predictions are based on historical data and statistical models. Not financial advice. Past performance does not guarantee future results.
      </div>
    </div>
  );
}
