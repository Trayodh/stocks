import { useMemo } from "react";
import { useMarketData } from "../hooks/useMarketData";
import IndexCards from "../components/IndexCard";
import Ticker from "../components/Ticker";
import MiniChart from "../components/MiniChart";
import { NSE_STOCKS, SECTOR_COLORS } from "../data/stocks";
import { formatINR, formatVolume } from "../api/yahooFinance";

function GainersLosers({ title, stocks, color }) {
  return (
    <div className="table-wrapper">
      <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: "1rem" }}>{color === "gain" ? "🚀" : "📉"}</span>
        <span className="section-title" style={{ fontSize: "0.95rem" }}>{title}</span>
      </div>
      <table className="data-table">
        <thead>
          <tr>
            <th>Stock</th>
            <th style={{ textAlign: "right" }}>Price</th>
            <th style={{ textAlign: "right" }}>Change</th>
            <th style={{ textAlign: "right" }}>Chart</th>
          </tr>
        </thead>
        <tbody>
          {stocks.map(s => {
            const cls = s.changePercent >= 0 ? "gain" : "loss";
            const sym = s.symbol.replace(".NS", "");
            return (
              <tr key={s.symbol}>
                <td>
                  <div className="stock-name-cell">
                    <span className="stock-symbol">{sym}</span>
                    <span className="stock-fullname">{s.name}</span>
                  </div>
                </td>
                <td style={{ textAlign: "right" }}>
                  <span className="price-cell">
                    ₹{s.price?.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) ?? "—"}
                  </span>
                </td>
                <td style={{ textAlign: "right" }}>
                  <span className={`change-cell ${cls}`}>
                    {s.changePercent >= 0 ? "+" : ""}{s.changePercent?.toFixed(2) ?? "—"}%
                  </span>
                </td>
                <td style={{ textAlign: "right" }}>
                  <MiniChart data={s.sparkline} width={70} height={28} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SectorHeatmap({ stockQuotes }) {
  const sectorData = useMemo(() => {
    const map = {};
    Object.values(stockQuotes).forEach(s => {
      if (!s.sector) return;
      if (!map[s.sector]) map[s.sector] = { total: 0, count: 0 };
      map[s.sector].total += s.changePercent || 0;
      map[s.sector].count++;
    });
    return Object.entries(map).map(([sector, d]) => ({
      sector,
      avg: d.count > 0 ? d.total / d.count : 0,
      count: d.count,
    })).sort((a, b) => b.avg - a.avg);
  }, [stockQuotes]);

  return (
    <div className="heatmap-grid">
      {sectorData.map(({ sector, avg }) => {
        const intensity = Math.min(Math.abs(avg) / 3, 1);
        const bg = avg >= 0
          ? `rgba(0, 212, 160, ${0.1 + intensity * 0.4})`
          : `rgba(255, 77, 109, ${0.1 + intensity * 0.4})`;
        const textColor = avg >= 0 ? "var(--gain)" : "var(--loss)";
        return (
          <div key={sector} className="heatmap-cell" style={{ background: bg, border: `1px solid ${bg}` }}>
            <div className="heatmap-sector" style={{ color: avg >= 0 ? "rgba(0,212,160,0.8)" : "rgba(255,77,109,0.8)" }}>
              {sector}
            </div>
            <div className="heatmap-change" style={{ color: textColor }}>
              {avg >= 0 ? "+" : ""}{avg.toFixed(2)}%
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MarketBreadth({ stockQuotes }) {
  const { advances, declines, unchanged } = useMemo(() => {
    let a = 0, d = 0, u = 0;
    Object.values(stockQuotes).forEach(s => {
      if (s.changePercent > 0) a++;
      else if (s.changePercent < 0) d++;
      else u++;
    });
    return { advances: a, declines: d, unchanged: u };
  }, [stockQuotes]);

  const total = advances + declines + unchanged || 1;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
        <span style={{ fontSize: "0.8rem", color: "var(--gain)" }}>▲ {advances} Advances</span>
        <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{unchanged} Unchanged</span>
        <span style={{ fontSize: "0.8rem", color: "var(--loss)" }}>{declines} Declines ▼</span>
      </div>
      <div className="breadth-bar">
        <div className="breadth-advance" style={{ width: `${(advances / total) * 100}%` }} />
        <div className="breadth-neutral" style={{ width: `${(unchanged / total) * 100}%` }} />
        <div className="breadth-decline" style={{ width: `${(declines / total) * 100}%` }} />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { indices, stockQuotes, topGainers, topLosers, loading, lastUpdated, error, dataSource, refresh } = useMarketData();

  return (
    <div>
      <Ticker stockQuotes={stockQuotes} />
      <div className="main-content">
        <div className="page-header">
          <div>
            <h1 className="page-title">Market Overview</h1>
            <div className="page-subtitle" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span
                style={{
                  fontSize: "0.72rem", fontWeight: 700, padding: "2px 9px",
                  borderRadius: 20, border: "1px solid",
                  color: dataSource.startsWith("NSE") ? "var(--gain)" : "var(--amber)",
                  background: dataSource.startsWith("NSE") ? "rgba(0,212,160,0.1)" : "rgba(245,158,11,0.1)",
                  borderColor: dataSource.startsWith("NSE") ? "rgba(0,212,160,0.3)" : "rgba(245,158,11,0.3)",
                }}
              >
                {dataSource.startsWith("NSE") ? "🟢" : "🟡"} {dataSource}
              </span>
              {lastUpdated
                ? `Updated ${lastUpdated.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })} IST`
                : "Connecting to NSE…"
              }
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={refresh} id="refresh-btn">
            ↻ Refresh
          </button>
        </div>

        {error && (
          <div style={{
            background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.3)",
            borderRadius: "var(--r-md)", padding: "10px 14px", marginBottom: 16,
            fontSize: "0.82rem", color: "var(--amber)",
          }}>
            ⚠ {error}
          </div>
        )}

        {/* Index Cards */}
        <IndexCards indices={indices} />

        {/* Gainers & Losers */}
        <div className="dashboard-grid" style={{ marginBottom: 24 }}>
          <div>
            <div className="section-header" style={{ marginBottom: 12 }}>
              <div className="section-title"><span className="dot" />Top Gainers</div>
            </div>
            {loading
              ? <div className="table-wrapper" style={{ padding: 20 }}>
                  {[...Array(5)].map((_, i) => <div key={i} className="skeleton skeleton-text" style={{ marginBottom: 14 }} />)}
                </div>
              : <GainersLosers title="Top Gainers" stocks={topGainers} color="gain" />
            }
          </div>
          <div>
            <div className="section-header" style={{ marginBottom: 12 }}>
              <div className="section-title"><span className="dot" style={{ background: "var(--loss)", boxShadow: "0 0 8px var(--loss)" }} />Top Losers</div>
            </div>
            {loading
              ? <div className="table-wrapper" style={{ padding: 20 }}>
                  {[...Array(5)].map((_, i) => <div key={i} className="skeleton skeleton-text" style={{ marginBottom: 14 }} />)}
                </div>
              : <GainersLosers title="Top Losers" stocks={topLosers} color="loss" />
            }
          </div>
        </div>

        {/* Sector Heatmap */}
        <div style={{ marginBottom: 24 }}>
          <div className="section-header">
            <div className="section-title">🗺 Sector Performance</div>
          </div>
          <div className="card">
            {loading
              ? <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  {[...Array(8)].map((_, i) => (
                    <div key={i} className="skeleton" style={{ width: 130, height: 68, borderRadius: "var(--r-md)" }} />
                  ))}
                </div>
              : <SectorHeatmap stockQuotes={stockQuotes} />
            }
          </div>
        </div>

        {/* Market Breadth */}
        <div>
          <div className="section-header">
            <div className="section-title">📊 Market Breadth</div>
          </div>
          <div className="card">
            {loading
              ? <div className="skeleton" style={{ height: 40 }} />
              : <MarketBreadth stockQuotes={stockQuotes} />
            }
          </div>
        </div>
      </div>
    </div>
  );
}
