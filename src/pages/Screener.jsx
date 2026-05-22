import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { NSE_STOCKS, SECTORS } from "../data/stocks";
import { fetchMultipleQuotes } from "../api/yahooFinance";
import MiniChart from "../components/MiniChart";
import ChartDrawer from "../components/ChartDrawer";

const MARKET_CAPS = ["Large", "Mid", "Small"];

const SORT_KEYS = {
  name: (a, b) => a.name.localeCompare(b.name),
  price: (a, b) => (b.price ?? 0) - (a.price ?? 0),
  changePercent: (a, b) => (b.changePercent ?? 0) - (a.changePercent ?? 0),
  volume: (a, b) => (b.volume ?? 0) - (a.volume ?? 0),
  pe: (a, b) => (a.pe ?? 999) - (b.pe ?? 999),
  marketCapRank: (a, b) => {
    const rank = { Large: 0, Mid: 1, Small: 2 };
    return (rank[a.marketCap] ?? 9) - (rank[b.marketCap] ?? 9);
  },
};

export default function Screener() {
  const [quotes, setQuotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [chartStock, setChartStock] = useState(null); // stock to show in drawer

  // Filters
  const [search, setSearch] = useState("");
  const [sector, setSector] = useState("All");
  const [caps, setCaps] = useState([]);
  const [minChange, setMinChange] = useState("");
  const [maxChange, setMaxChange] = useState("");
  const [maxPE, setMaxPE] = useState("");

  // Sort
  const [sortKey, setSortKey] = useState("changePercent");
  const [sortDir, setSortDir] = useState(-1); // -1 = desc

  const timerRef = useRef(null);

  const loadQuotes = useCallback(async () => {
    const symbols = NSE_STOCKS.map(s => s.symbol);
    const BATCH_SIZE = 10;
    const all = {};
    setLoading(true);

    for (let i = 0; i < symbols.length; i += BATCH_SIZE) {
      const batch = symbols.slice(i, i + BATCH_SIZE);
      const batchResults = await fetchMultipleQuotes(batch);
      Object.assign(all, batchResults);
      if (i + BATCH_SIZE < symbols.length) {
        await new Promise(r => setTimeout(r, 400));
      }
    }

    setQuotes(all);
    setLastUpdated(new Date());
    setLoading(false);
  }, []);

  useEffect(() => {
    loadQuotes();
    timerRef.current = setInterval(loadQuotes, 60000);
    return () => clearInterval(timerRef.current);
  }, [loadQuotes]);

  const enriched = useMemo(() => {
    return NSE_STOCKS.map(s => {
      const q = quotes[s.symbol];
      return {
        ...s,
        price: q?.price ?? null,
        change: q?.change ?? null,
        changePercent: q?.changePercent ?? null,
        volume: q?.volume ?? null,
        open: q?.open ?? null,
        high: q?.high ?? null,
        low: q?.low ?? null,
        prevClose: q?.prevClose ?? null,
        sparkline: q?.closes?.filter(Boolean) ?? [],
      };
    });
  }, [quotes]);

  const filtered = useMemo(() => {
    let list = enriched;

    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(s => s.name.toLowerCase().includes(q) || s.symbol.toLowerCase().includes(q));
    }

    if (sector !== "All") list = list.filter(s => s.sector === sector);
    if (caps.length > 0) list = list.filter(s => caps.includes(s.marketCap));

    if (minChange !== "") list = list.filter(s => s.changePercent != null && s.changePercent >= parseFloat(minChange));
    if (maxChange !== "") list = list.filter(s => s.changePercent != null && s.changePercent <= parseFloat(maxChange));
    if (maxPE !== "") list = list.filter(s => s.pe != null && s.pe <= parseFloat(maxPE));

    const sortFn = SORT_KEYS[sortKey] || SORT_KEYS.changePercent;
    list = [...list].sort((a, b) => sortDir * sortFn(a, b));

    return list;
  }, [enriched, search, sector, caps, minChange, maxChange, maxPE, sortKey, sortDir]);

  function handleSort(key) {
    if (sortKey === key) setSortDir(d => -d);
    else { setSortKey(key); setSortDir(-1); }
  }

  function SortIndicator({ k }) {
    if (sortKey !== k) return <span style={{ opacity: 0.3 }}>↕</span>;
    return <span style={{ color: "var(--primary)" }}>{sortDir === -1 ? "↓" : "↑"}</span>;
  }

  function toggleCap(cap) {
    setCaps(prev => prev.includes(cap) ? prev.filter(c => c !== cap) : [...prev, cap]);
  }

  function resetFilters() {
    setSearch(""); setSector("All"); setCaps([]);
    setMinChange(""); setMaxChange(""); setMaxPE("");
    setSortKey("changePercent"); setSortDir(-1);
  }

  return (
    <div className="main-content">
      <div className="page-header">
        <div>
          <h1 className="page-title">Stock Screener</h1>
          <div className="page-subtitle">
            {loading ? "Loading quotes…" : `${filtered.length} stocks · ${lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })} IST` : ""}`}
          </div>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={loadQuotes} id="screener-refresh-btn">
          ↻ Refresh
        </button>
      </div>

      <div className="screener-layout">
        {/* Filter Panel */}
        <div className="filter-panel">
          <h3>Filters</h3>

          <div className="filter-group">
            <span className="filter-label">Search</span>
            <input
              id="screener-search"
              className="filter-input"
              placeholder="Name or symbol…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <div className="filter-group">
            <span className="filter-label">Sector</span>
            <select id="sector-filter" className="filter-select" value={sector} onChange={e => setSector(e.target.value)}>
              <option value="All">All Sectors</option>
              {SECTORS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="filter-group">
            <span className="filter-label">Market Cap</span>
            <div className="filter-chips">
              {MARKET_CAPS.map(cap => (
                <button key={cap} className={`chip${caps.includes(cap) ? " active" : ""}`} onClick={() => toggleCap(cap)} id={`cap-${cap.toLowerCase()}`}>
                  {cap}
                </button>
              ))}
            </div>
          </div>

          <div className="filter-group">
            <span className="filter-label">Today's Change %</span>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input id="min-change" className="filter-input" placeholder="Min" value={minChange} onChange={e => setMinChange(e.target.value)} type="number" style={{ width: "50%" }} />
              <span style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>to</span>
              <input id="max-change" className="filter-input" placeholder="Max" value={maxChange} onChange={e => setMaxChange(e.target.value)} type="number" style={{ width: "50%" }} />
            </div>
          </div>

          <div className="filter-group">
            <span className="filter-label">Max P/E Ratio</span>
            <input id="max-pe" className="filter-input" placeholder="e.g. 30" value={maxPE} onChange={e => setMaxPE(e.target.value)} type="number" />
          </div>

          <button className="btn-reset" onClick={resetFilters} id="reset-filters-btn">✕ Reset All</button>
        </div>

        {/* Results Table */}
        <div className="table-wrapper">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th onClick={() => handleSort("name")} id="sort-name">Stock <SortIndicator k="name" /></th>
                  <th onClick={() => handleSort("marketCapRank")} id="sort-cap">Cap <SortIndicator k="marketCapRank" /></th>
                  <th onClick={() => handleSort("price")} id="sort-price" style={{ textAlign: "right" }}>Price <SortIndicator k="price" /></th>
                  <th onClick={() => handleSort("changePercent")} id="sort-change" style={{ textAlign: "right" }}>Change <SortIndicator k="changePercent" /></th>
                  <th onClick={() => handleSort("volume")} id="sort-volume" style={{ textAlign: "right" }}>Volume <SortIndicator k="volume" /></th>
                  <th onClick={() => handleSort("pe")} id="sort-pe" style={{ textAlign: "right" }}>P/E <SortIndicator k="pe" /></th>
                  <th style={{ textAlign: "right" }}>52W Range</th>
                  <th style={{ textAlign: "center" }}>Chart</th>
                </tr>
              </thead>
              <tbody>
                {loading && filtered.length === 0
                  ? [...Array(10)].map((_, i) => (
                      <tr key={i}>
                        {[...Array(8)].map((_, j) => (
                          <td key={j}><div className="skeleton skeleton-text" style={{ width: j === 0 ? 120 : 60 }} /></td>
                        ))}
                      </tr>
                    ))
                  : filtered.length === 0
                    ? (
                      <tr>
                        <td colSpan={8}>
                          <div className="empty-state">
                            <div className="icon">🔍</div>
                            <h3>No stocks match your filters</h3>
                            <p>Try adjusting or resetting the filters</p>
                          </div>
                        </td>
                      </tr>
                    )
                    : filtered.map(s => {
                        const cls = s.changePercent == null ? "neutral" : s.changePercent > 0 ? "gain" : s.changePercent < 0 ? "loss" : "neutral";
                        const sym = s.symbol.replace(".NS", "");
                        const pricePct = s.price && s.high52w && s.low52w
                          ? ((s.price - s.low52w) / (s.high52w - s.low52w)) * 100
                          : null;

                        return (
                          <tr key={s.symbol} id={`stock-${sym}`}>
                            <td>
                              <div className="stock-name-cell">
                                <span className="stock-symbol">{sym}</span>
                                <span className="stock-fullname">{s.name}</span>
                              </div>
                            </td>
                            <td>
                              <span className={`badge badge-${s.marketCap.toLowerCase()}`}>{s.marketCap}</span>
                            </td>
                            <td style={{ textAlign: "right" }}>
                              <span className="price-cell">
                                {s.price != null ? `₹${s.price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—"}
                              </span>
                            </td>
                            <td style={{ textAlign: "right" }}>
                              <span className={`change-cell ${cls}`}>
                                {s.changePercent != null ? `${s.changePercent >= 0 ? "+" : ""}${s.changePercent.toFixed(2)}%` : "—"}
                              </span>
                            </td>
                            <td style={{ textAlign: "right", color: "var(--text-secondary)", fontSize: "0.82rem" }}>
                              {s.volume != null ? (s.volume >= 1e5 ? `${(s.volume / 1e5).toFixed(1)}L` : s.volume.toLocaleString("en-IN")) : "—"}
                            </td>
                            <td style={{ textAlign: "right", fontFamily: "JetBrains Mono, monospace", fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                              {s.pe ?? "—"}
                            </td>
                            <td style={{ textAlign: "right", minWidth: 120 }}>
                              {pricePct != null ? (
                                <div>
                                  <div style={{ display: "flex", justifyContent: "flex-end", gap: 4, fontSize: "0.68rem", color: "var(--text-muted)", marginBottom: 3 }}>
                                    <span>L:{s.low52w?.toLocaleString("en-IN")}</span>
                                    <span>H:{s.high52w?.toLocaleString("en-IN")}</span>
                                  </div>
                                  <div style={{
                                    width: 80, height: 4, background: "var(--bg-elevated)",
                                    borderRadius: 2, marginLeft: "auto", position: "relative",
                                  }}>
                                    <div style={{
                                      position: "absolute", left: 0, top: 0,
                                      width: `${Math.max(2, Math.min(100, pricePct))}%`,
                                      height: "100%", borderRadius: 2,
                                      background: "linear-gradient(90deg, var(--loss), var(--gain))",
                                    }} />
                                  </div>
                                </div>
                              ) : "—"}
                            </td>
                            {/* Chart Button */}
                            <td style={{ textAlign: "center" }}>
                              <button
                                className="btn-chart"
                                onClick={() => setChartStock(s)}
                                id={`chart-btn-${sym}`}
                                title={`Open TradingView chart for ${sym}`}
                              >
                                📈
                              </button>
                            </td>
                          </tr>
                        );
                      })
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* TradingView Chart Drawer */}
      {chartStock && (
        <ChartDrawer
          stock={chartStock}
          onClose={() => setChartStock(null)}
        />
      )}
    </div>
  );
}
