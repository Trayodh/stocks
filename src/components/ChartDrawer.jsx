import { useEffect } from "react";
import { TradingViewChart, TradingViewSymbolInfo } from "./TradingViewChart";

const INTERVALS = [
  { label: "1D", value: "1" },
  { label: "1W", value: "W" },
  { label: "1M", value: "M" },
  { label: "Daily", value: "D" },
  { label: "Weekly", value: "W" },
];

const INTERVAL_OPTIONS = [
  { label: "1 min",   value: "1" },
  { label: "5 min",   value: "5" },
  { label: "15 min",  value: "15" },
  { label: "1 hour",  value: "60" },
  { label: "Daily",   value: "D" },
  { label: "Weekly",  value: "W" },
  { label: "Monthly", value: "M" },
];

import { useState } from "react";

export default function ChartDrawer({ stock, onClose }) {
  const [interval, setInterval] = useState("D");

  // Close on Escape key
  useEffect(() => {
    const handle = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handle);
    // Lock scroll
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handle);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  if (!stock) return null;

  const sym = stock.symbol?.replace(".NS", "") ?? stock;
  const pnlSign = stock.changePercent >= 0 ? "+" : "";
  const cls = stock.changePercent >= 0 ? "var(--gain)" : "var(--loss)";

  return (
    <>
      {/* Backdrop */}
      <div className="drawer-backdrop" onClick={onClose} />

      {/* Drawer */}
      <div className="chart-drawer" role="dialog" aria-label={`Chart for ${sym}`}>
        {/* Drawer Header */}
        <div className="drawer-header">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontFamily: "JetBrains Mono, monospace", fontWeight: 800, fontSize: "1.1rem" }}>
                  {sym}
                </span>
                <span style={{
                  fontSize: "0.68rem", fontWeight: 700, padding: "2px 8px",
                  background: "rgba(99,102,241,0.15)", color: "var(--accent)",
                  border: "1px solid rgba(99,102,241,0.25)", borderRadius: 20,
                }}>NSE</span>
              </div>
              <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 2 }}>
                {stock.name} · {stock.sector}
              </div>
            </div>

            {/* Live price */}
            {stock.price != null && (
              <div style={{ marginLeft: 16 }}>
                <div style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "1.3rem", fontWeight: 600 }}>
                  ₹{stock.price?.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "0.82rem", color: cls, fontWeight: 700 }}>
                  {pnlSign}{stock.changePercent?.toFixed(2)}%
                  &nbsp;({pnlSign}₹{stock.change?.toFixed(2)})
                </div>
              </div>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {/* Interval chips */}
            <div style={{ display: "flex", gap: 4 }}>
              {INTERVAL_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  className={`chip${interval === opt.value ? " active" : ""}`}
                  style={{ padding: "3px 10px", fontSize: "0.72rem" }}
                  onClick={() => setInterval(opt.value)}
                  id={`interval-${opt.value}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Close */}
            <button
              className="btn btn-ghost btn-icon"
              onClick={onClose}
              id="close-chart-drawer-btn"
              style={{ fontSize: "1.1rem", padding: "6px 10px" }}
              aria-label="Close chart"
            >
              ✕
            </button>
          </div>
        </div>

        {/* TradingView Chart */}
        <div style={{ flex: 1, overflow: "hidden", background: "rgba(8,13,26,0.95)" }}>
          <TradingViewChart
            key={`${sym}-${interval}`}
            symbol={stock.symbol ?? sym}
            height="100%"
            interval={interval}
            studies
          />
        </div>

        {/* Footer stats */}
        <div className="drawer-footer">
          {[
            { label: "Open",     value: stock.open    ? `₹${stock.open?.toLocaleString("en-IN")}` : "—" },
            { label: "High",     value: stock.high    ? `₹${stock.high?.toLocaleString("en-IN")}` : "—" },
            { label: "Low",      value: stock.low     ? `₹${stock.low?.toLocaleString("en-IN")}` : "—" },
            { label: "Prev Close",value: stock.prevClose ? `₹${stock.prevClose?.toLocaleString("en-IN")}` : "—" },
            { label: "52W High", value: stock.high52w ? `₹${stock.high52w?.toLocaleString("en-IN")}` : "—" },
            { label: "52W Low",  value: stock.low52w  ? `₹${stock.low52w?.toLocaleString("en-IN")}` : "—" },
            { label: "P/E",      value: stock.pe      ? stock.pe : "—" },
            { label: "Volume",   value: stock.volume  ? (stock.volume > 1e6 ? `${(stock.volume/1e6).toFixed(2)}M` : `${(stock.volume/1e3).toFixed(0)}K`) : "—" },
          ].map(({ label, value }) => (
            <div key={label} className="drawer-stat">
              <div className="drawer-stat-label">{label}</div>
              <div className="drawer-stat-value">{value}</div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
