import { useMemo } from "react";

export default function Ticker({ stockQuotes }) {
  const items = useMemo(() => {
    const stocks = Object.values(stockQuotes).slice(0, 24);
    return [...stocks, ...stocks]; // duplicate for seamless loop
  }, [stockQuotes]);

  if (items.length === 0) {
    return (
      <div className="ticker-bar" style={{ display: "flex", alignItems: "center", paddingLeft: 16 }}>
        <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Loading market data...</span>
      </div>
    );
  }

  return (
    <div className="ticker-bar">
      <div className="ticker-track">
        {items.map((s, i) => {
          const cls = s.changePercent > 0 ? "gain" : s.changePercent < 0 ? "loss" : "neutral";
          const arrow = s.changePercent > 0 ? "▲" : s.changePercent < 0 ? "▼" : "●";
          const sym = s.symbol.replace(".NS", "").replace(".BO", "");
          return (
            <span key={`${s.symbol}-${i}`} className="ticker-item">
              <span className="ticker-name">{sym}</span>
              <span className="ticker-price">
                ₹{s.price != null ? s.price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—"}
              </span>
              <span className={`ticker-change ${cls}`}>
                {arrow} {s.changePercent != null ? `${s.changePercent > 0 ? "+" : ""}${s.changePercent.toFixed(2)}%` : "—"}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
