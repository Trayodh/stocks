const RISK_COLOR = {
  LOW: "var(--gain)", MODERATE: "var(--accent)", HIGH: "var(--amber)", VERY_HIGH: "var(--loss)"
};

const OUTLOOK_CONFIG = {
  BULLISH: { icon: "🐂", color: "var(--gain)", label: "Bullish" },
  NEUTRAL: { icon: "⚖️", color: "var(--amber)", label: "Neutral" },
  BEARISH: { icon: "🐻", color: "var(--loss)", label: "Bearish" },
};

export default function PortfolioInsightPanel({ aiPortfolio, stocks }) {
  if (!aiPortfolio) return null;

  const {
    risk_rating, diversification_score, overall_outlook,
    key_strengths, key_risks, top_actions,
    suggested_additions, summary_paragraph,
  } = aiPortfolio;

  const riskColor = RISK_COLOR[risk_rating] ?? "var(--text-muted)";
  const outlookCfg = OUTLOOK_CONFIG[overall_outlook] ?? OUTLOOK_CONFIG.NEUTRAL;

  return (
    <div className="portfolio-insight-panel">
      {/* Header */}
      <div className="insight-panel-header">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: "1.5rem" }}>🧠</span>
          <div>
            <div style={{ fontFamily: "Outfit, sans-serif", fontWeight: 800, fontSize: "1.15rem" }}>AI Portfolio Assessment</div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Powered by Google Gemini · For informational purposes only</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 12 }}>
          {/* Risk Rating */}
          <div className="insight-stat-box" style={{ borderColor: `${riskColor}40` }}>
            <div style={{ fontSize: "0.65rem", color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>Risk Rating</div>
            <div style={{ color: riskColor, fontWeight: 800, fontSize: "0.95rem" }}>{risk_rating?.replace("_", " ")}</div>
          </div>
          {/* Diversification */}
          <div className="insight-stat-box">
            <div style={{ fontSize: "0.65rem", color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>Diversity Score</div>
            <div style={{ fontWeight: 800, fontSize: "0.95rem" }}>
              <span style={{ color: diversification_score >= 7 ? "var(--gain)" : diversification_score >= 4 ? "var(--amber)" : "var(--loss)" }}>
                {diversification_score}
              </span>
              <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>/10</span>
            </div>
          </div>
          {/* Outlook */}
          <div className="insight-stat-box" style={{ borderColor: `${outlookCfg.color}40` }}>
            <div style={{ fontSize: "0.65rem", color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>Outlook</div>
            <div style={{ color: outlookCfg.color, fontWeight: 800, fontSize: "0.95rem" }}>{outlookCfg.icon} {outlookCfg.label}</div>
          </div>
        </div>
      </div>

      {/* Summary */}
      {summary_paragraph && (
        <div className="insight-summary">
          <p style={{ fontSize: "0.88rem", color: "var(--text-secondary)", lineHeight: 1.7 }}>{summary_paragraph}</p>
        </div>
      )}

      {/* Three columns: Strengths / Risks / Actions */}
      <div className="insight-grid">
        {/* Strengths */}
        <div className="insight-col" style={{ borderColor: "rgba(0,212,160,0.15)" }}>
          <div className="insight-col-title" style={{ color: "var(--gain)" }}>✅ Strengths</div>
          <ul className="insight-list">
            {(key_strengths ?? []).map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>

        {/* Risks */}
        <div className="insight-col" style={{ borderColor: "rgba(255,77,109,0.15)" }}>
          <div className="insight-col-title" style={{ color: "var(--loss)" }}>⚠ Risks</div>
          <ul className="insight-list">
            {(key_risks ?? []).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>

        {/* Actions */}
        <div className="insight-col" style={{ borderColor: "rgba(99,102,241,0.15)" }}>
          <div className="insight-col-title" style={{ color: "var(--accent)" }}>🎯 Top Actions</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {(top_actions ?? []).map((a, i) => (
              <div key={i} style={{ padding: "8px 10px", background: "rgba(99,102,241,0.07)", borderRadius: "var(--r-sm)", border: "1px solid rgba(99,102,241,0.15)" }}>
                <div style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--text-primary)", marginBottom: 3 }}>{a.action}</div>
                <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>{a.reason}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Suggested Additions */}
      {suggested_additions?.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--text-secondary)", marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.06em" }}>
            💡 Suggested Additions
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {suggested_additions.map((s, i) => (
              <div key={i} style={{
                padding: "10px 14px", borderRadius: "var(--r-md)",
                background: "rgba(0,212,160,0.06)", border: "1px solid rgba(0,212,160,0.2)",
                minWidth: 160, flex: "1 1 160px",
              }}>
                <div style={{ fontFamily: "JetBrains Mono, monospace", fontWeight: 700, fontSize: "0.9rem", color: "var(--gain)", marginBottom: 4 }}>
                  {(s.symbol ?? "").replace(".NS", "")}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>{s.reason}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Disclaimer */}
      <div style={{ marginTop: 16, padding: "8px 12px", background: "rgba(245,158,11,0.06)", borderRadius: "var(--r-sm)", border: "1px solid rgba(245,158,11,0.15)" }}>
        <span style={{ fontSize: "0.72rem", color: "var(--amber)" }}>
          ⚠ Disclaimer: This AI analysis is for educational purposes only. It is not SEBI-registered investment advice. Always consult a SEBI-registered financial advisor before making investment decisions.
        </span>
      </div>
    </div>
  );
}
