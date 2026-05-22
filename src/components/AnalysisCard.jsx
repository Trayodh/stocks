import { useState } from "react";
import { RSIGauge, MACDHistogram, BollingerBar } from "./TechnicalGauge";
import { TradingViewMiniChart } from "./TradingViewChart";
import { SupertrendBadge, SupertrendChart } from "./SupertrendWidget";
import PricePredictionCard from "./PricePredictionCard";
import StrategyBacktester from "./StrategyBacktester";

const SIGNAL_CONFIG = {
  STRONG_BUY:  { label: "STRONG BUY",  color: "#00d4a0", bg: "rgba(0,212,160,0.12)", border: "rgba(0,212,160,0.35)", icon: "🚀" },
  BUY:         { label: "BUY",          color: "#22c55e", bg: "rgba(34,197,94,0.1)",  border: "rgba(34,197,94,0.3)",  icon: "📈" },
  HOLD:        { label: "HOLD",         color: "#f59e0b", bg: "rgba(245,158,11,0.1)", border: "rgba(245,158,11,0.3)", icon: "⚖️" },
  SELL:        { label: "SELL",         color: "#ff6b6b", bg: "rgba(255,107,107,0.1)",border: "rgba(255,107,107,0.3)",icon: "📉" },
  STRONG_SELL: { label: "STRONG SELL", color: "#ff4d6d", bg: "rgba(255,77,109,0.12)",border: "rgba(255,77,109,0.35)",icon: "🔴" },
};

const CONF_COLOR = { HIGH: "var(--gain)", MEDIUM: "var(--amber)", LOW: "var(--loss)" };

function InfoRow({ label, value, valueColor }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "5px 0", borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
      <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{label}</span>
      <span style={{ fontSize: "0.82rem", fontFamily: "JetBrains Mono, monospace", fontWeight: 600, color: valueColor ?? "var(--text-primary)" }}>{value}</span>
    </div>
  );
}

export default function AnalysisCard({ stock, aiData }) {
  const [expanded, setExpanded] = useState(false);

  const signal = aiData?.signal ?? stock.ruleSignal ?? "HOLD";
  const cfg = SIGNAL_CONFIG[signal] ?? SIGNAL_CONFIG.HOLD;
  const tech = stock.technicals ?? {};
  const fund = stock.fundamentals ?? {};
  const sym = stock.symbol.replace(".NS", "");

  const pnlCls  = stock.pnlPercent >= 0 ? "gain" : "loss";
  const pnlSign = stock.pnlPercent >= 0 ? "+" : "";
  const loading = stock.loadingIndicators;

  return (
    <div
      className="analysis-card"
      style={{ borderColor: cfg.border, background: `linear-gradient(135deg, ${cfg.bg} 0%, var(--bg-card) 40%)` }}
    >
      {/* Header */}
      <div className="analysis-card-header" onClick={() => setExpanded(e => !e)}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {/* Signal Badge */}
          {loading ? (
            <div className="signal-badge" style={{ background: "rgba(99,102,241,0.1)", border: "1px solid rgba(99,102,241,0.25)", color: "var(--accent)", animation: "pulse 1.5s infinite" }}>
              <span>⏳</span>
              <span>Computing…</span>
            </div>
          ) : (
            <div className="signal-badge" style={{ background: cfg.bg, border: `1px solid ${cfg.border}`, color: cfg.color }}>
              <span>{cfg.icon}</span>
              <span>{cfg.label}</span>
            </div>
          )}

          {/* Stock Info */}
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontFamily: "JetBrains Mono, monospace", fontWeight: 700, fontSize: "1rem" }}>{sym}</span>
              {aiData?.confidence && (
                <span style={{ fontSize: "0.68rem", fontWeight: 700, color: CONF_COLOR[aiData.confidence], background: `${CONF_COLOR[aiData.confidence]}20`, padding: "2px 7px", borderRadius: 10 }}>
                  {aiData.confidence} CONF
                </span>
              )}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{stock.name} · {stock.sector}</div>
          </div>
        </div>

        {/* Right: Price & P&L */}
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "1.05rem", fontWeight: 600 }}>
              ₹{stock.currentPrice?.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) ?? "—"}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
              Avg ₹{stock.avgPrice?.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "0.9rem", fontWeight: 700, color: stock.pnlPercent >= 0 ? "var(--gain)" : "var(--loss)" }}>
              {pnlSign}{stock.pnlPercent?.toFixed(2) ?? "0.00"}%
            </div>
            <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>P&L</div>
          </div>
          <span style={{ fontSize: "1.2rem", color: "var(--text-muted)", userSelect: "none" }}>{expanded ? "⌃" : "⌄"}</span>
        </div>
      </div>

      {/* AI Reasoning strip — always visible */}
      {aiData?.reasoning && (
        <div className="ai-reasoning">
          <span style={{ fontSize: "0.7rem", color: "var(--accent)", fontWeight: 700, marginRight: 6 }}>🤖 AI</span>
          <span style={{ fontSize: "0.82rem", color: "var(--text-secondary)", lineHeight: 1.5 }}>{aiData.reasoning}</span>
        </div>
      )}

      {/* Rule-based reasons when no AI */}
      {!aiData?.reasoning && stock.ruleReasons?.length > 0 && (
        <div className="ai-reasoning" style={{ borderColor: "rgba(245,158,11,0.2)" }}>
          <span style={{ fontSize: "0.7rem", color: "var(--amber)", fontWeight: 700, marginRight: 6 }}>📊 Rule-based</span>
          <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>{stock.ruleReasons.slice(0, 2).join(" · ")}</span>
        </div>
      )}

      {/* Expanded Detail */}
      {expanded && (
        <div className="analysis-card-body">
          {/* Supertrend Banner */}
          {tech.supertrend?.direction != null && (
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              gap: 16, padding: "12px 16px", marginBottom: 16,
              background: tech.supertrend.isBullish ? "rgba(0,212,160,0.06)" : "rgba(255,77,109,0.06)",
              border: `1px solid ${tech.supertrend.isBullish ? "rgba(0,212,160,0.2)" : "rgba(255,77,109,0.2)"}`,
              borderRadius: "var(--r-md)",
            }}>
              <SupertrendBadge supertrend={tech.supertrend} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <SupertrendChart series={tech.supertrend.series} currentPrice={tech.currentPrice} />
              </div>
            </div>
          )}

          {/* Technical Gauges Row */}
          <div className="gauge-row">
            <div className="gauge-box">
              <RSIGauge rsi={tech.rsi} />
            </div>
            <div className="gauge-box">
              <MACDHistogram
                series={tech.macd?.histogramSeries}
                isBullish={tech.macd?.isBullish}
                crossover={tech.macd?.crossover}
              />
            </div>
            <div className="gauge-box" style={{ flex: 2 }}>
              <BollingerBar pct={tech.bollinger?.pct} />
              <div style={{ marginTop: 12, width: "100%" }}>
                <TradingViewMiniChart symbol={stock.symbol} height={200} dateRange="6M" />
              </div>
            </div>
          </div>

          {/* Two-column info */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 16 }}>
            <div>
              <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>Technicals</div>
              <InfoRow label="SMA 20" value={tech.sma20 ? `₹${tech.sma20.toFixed(0)}` : "N/A"} />
              <InfoRow label="SMA 50" value={tech.sma50 ? `₹${tech.sma50.toFixed(0)}` : "N/A"} />
              <InfoRow label="SMA 200" value={tech.sma200 ? `₹${tech.sma200.toFixed(0)}` : "N/A"} />
              <InfoRow label="ATR(14)" value={tech.atr ? `₹${tech.atr}` : "N/A"} />
              <InfoRow label="30d Change" value={tech.priceChange30d != null ? `${tech.priceChange30d > 0 ? "+" : ""}${tech.priceChange30d}%` : "N/A"}
                valueColor={tech.priceChange30d > 0 ? "var(--gain)" : tech.priceChange30d < 0 ? "var(--loss)" : undefined} />
            </div>
            <div>
              <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>Fundamentals</div>
              <InfoRow label="P/E Ratio" value={fund.pe ?? "N/A"} />
              <InfoRow label="EPS" value={fund.eps ? `₹${fund.eps}` : "N/A"} />
              <InfoRow label="Div Yield" value={fund.dividendYield ? `${fund.dividendYield}%` : "N/A"} />
              <InfoRow label="52W High" value={fund.high52w ? `₹${fund.high52w.toLocaleString("en-IN")}` : "N/A"} />
              <InfoRow label="52W Low" value={fund.low52w ? `₹${fund.low52w.toLocaleString("en-IN")}` : "N/A"} />
            </div>
          </div>

          {/* AI Target & Stop Loss */}
          {(aiData?.target_price || aiData?.stop_loss) && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 16 }}>
              {aiData.target_price && (
                <div style={{ background: "rgba(0,212,160,0.08)", border: "1px solid rgba(0,212,160,0.2)", borderRadius: "var(--r-md)", padding: "12px 16px", textAlign: "center" }}>
                  <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 600, marginBottom: 4 }}>🎯 AI Target Price</div>
                  <div style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "1.1rem", fontWeight: 700, color: "var(--gain)" }}>
                    ₹{aiData.target_price.toLocaleString("en-IN")}
                  </div>
                  {stock.currentPrice && (
                    <div style={{ fontSize: "0.72rem", color: "var(--gain)", marginTop: 2 }}>
                      +{(((aiData.target_price - stock.currentPrice) / stock.currentPrice) * 100).toFixed(1)}% upside
                    </div>
                  )}
                </div>
              )}
              {aiData.stop_loss && (
                <div style={{ background: "rgba(255,77,109,0.08)", border: "1px solid rgba(255,77,109,0.2)", borderRadius: "var(--r-md)", padding: "12px 16px", textAlign: "center" }}>
                  <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 600, marginBottom: 4 }}>🛑 Stop Loss</div>
                  <div style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "1.1rem", fontWeight: 700, color: "var(--loss)" }}>
                    ₹{aiData.stop_loss.toLocaleString("en-IN")}
                  </div>
                  {stock.currentPrice && (
                    <div style={{ fontSize: "0.72rem", color: "var(--loss)", marginTop: 2 }}>
                      {(((aiData.stop_loss - stock.currentPrice) / stock.currentPrice) * 100).toFixed(1)}% downside
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Key Catalyst & Risk */}
          {(aiData?.key_catalyst || aiData?.key_risk) && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 12 }}>
              {aiData.key_catalyst && (
                <div style={{ padding: "10px 14px", background: "rgba(99,102,241,0.08)", borderRadius: "var(--r-sm)", border: "1px solid rgba(99,102,241,0.2)" }}>
                  <div style={{ fontSize: "0.7rem", color: "var(--accent)", fontWeight: 700, marginBottom: 4 }}>⚡ Key Catalyst</div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>{aiData.key_catalyst}</div>
                </div>
              )}
              {aiData.key_risk && (
                <div style={{ padding: "10px 14px", background: "rgba(245,158,11,0.08)", borderRadius: "var(--r-sm)", border: "1px solid rgba(245,158,11,0.2)" }}>
                  <div style={{ fontSize: "0.7rem", color: "var(--amber)", fontWeight: 700, marginBottom: 4 }}>⚠ Key Risk</div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>{aiData.key_risk}</div>
                </div>
              )}
            </div>
          )}
          {/* Price Prediction */}
          <PricePredictionCard
            prediction={stock.prediction ?? null}
            aiOutlook={stock.aiData ?? null}
          />

          {/* Supertrend Strategy Backtest */}
          <StrategyBacktester
            ohlcv={stock.ohlcv ?? null}
            symbol={stock.symbol}
          />
        </div>
      )}
    </div>
  );
}
