import { useState, useMemo } from "react";
import { usePortfolio } from "../hooks/usePortfolio";
import { useMarketData } from "../hooks/useMarketData";
import PieChart from "../components/PieChart";
import { NSE_STOCKS } from "../data/stocks";

function formatINR(v) {
  if (v == null) return "—";
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)}L`;
  return `${sign}₹${abs.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function AddHoldingModal({ onClose, onAdd }) {
  const [form, setForm] = useState({ symbol: "", qty: "", avgPrice: "", date: "" });
  const [error, setError] = useState("");

  function handleSubmit(e) {
    e.preventDefault();
    if (!form.symbol || !form.qty || !form.avgPrice) {
      setError("Please fill all required fields");
      return;
    }
    const qty = parseInt(form.qty);
    const avgPrice = parseFloat(form.avgPrice);
    if (isNaN(qty) || qty <= 0) { setError("Quantity must be a positive integer"); return; }
    if (isNaN(avgPrice) || avgPrice <= 0) { setError("Avg price must be positive"); return; }

    const stock = NSE_STOCKS.find(s => s.symbol === form.symbol || s.symbol.replace(".NS", "") === form.symbol.toUpperCase());
    if (!stock) { setError("Stock not found in our database"); return; }

    onAdd({
      symbol: stock.symbol,
      name: stock.name,
      sector: stock.sector,
      qty,
      avgPrice,
      date: form.date || new Date().toISOString().split("T")[0],
    });
    onClose();
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <h2 className="modal-title">➕ Add Holding</h2>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="add-symbol">Stock *</label>
            <select
              id="add-symbol"
              className="form-select"
              value={form.symbol}
              onChange={e => setForm(f => ({ ...f, symbol: e.target.value }))}
              required
            >
              <option value="">Select a stock…</option>
              {NSE_STOCKS.map(s => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol.replace(".NS", "")} — {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="add-qty">Quantity *</label>
              <input
                id="add-qty"
                className="form-input"
                type="number"
                min="1"
                step="1"
                placeholder="e.g. 10"
                value={form.qty}
                onChange={e => setForm(f => ({ ...f, qty: e.target.value }))}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="add-price">Avg Buy Price (₹) *</label>
              <input
                id="add-price"
                className="form-input"
                type="number"
                step="0.01"
                min="0.01"
                placeholder="e.g. 2500.00"
                value={form.avgPrice}
                onChange={e => setForm(f => ({ ...f, avgPrice: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="add-date">Purchase Date</label>
            <input
              id="add-date"
              className="form-input"
              type="date"
              value={form.date}
              max={new Date().toISOString().split("T")[0]}
              onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
            />
          </div>

          {error && (
            <div style={{ color: "var(--loss)", fontSize: "0.82rem", marginBottom: 12 }}>⚠ {error}</div>
          )}

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} id="cancel-add-btn">Cancel</button>
            <button type="submit" className="btn btn-primary" id="confirm-add-btn">Add Holding</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Portfolio() {
  const { holdings, addHolding, removeHolding, getPortfolioStats } = usePortfolio();
  const { stockQuotes, loading: marketLoading } = useMarketData();
  const [showModal, setShowModal] = useState(false);
  const [sortKey, setSortKey] = useState("pnlPercent");
  const [sortDir, setSortDir] = useState(-1);

  const { enriched, totalInvested, totalCurrent, totalPnl, totalPnlPercent } = useMemo(
    () => getPortfolioStats(stockQuotes),
    [holdings, stockQuotes, getPortfolioStats]
  );

  const sorted = useMemo(() => {
    return [...enriched].sort((a, b) => sortDir * ((b[sortKey] ?? 0) - (a[sortKey] ?? 0)));
  }, [enriched, sortKey, sortDir]);

  function handleSort(key) {
    if (sortKey === key) setSortDir(d => -d);
    else { setSortKey(key); setSortDir(-1); }
  }

  function SortIndicator({ k }) {
    if (sortKey !== k) return <span style={{ opacity: 0.3 }}>↕</span>;
    return <span style={{ color: "var(--primary)" }}>{sortDir === -1 ? "↓" : "↑"}</span>;
  }

  const dayPnl = useMemo(() => {
    return enriched.reduce((sum, h) => sum + (h.change ?? 0) * h.qty, 0);
  }, [enriched]);

  return (
    <div className="main-content">
      <div className="page-header">
        <div>
          <h1 className="page-title">Portfolio Tracker</h1>
          <div className="page-subtitle">NSE · {holdings.length} holdings · Prices update every 30s</div>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)} id="add-holding-btn">
          + Add Holding
        </button>
      </div>

      {/* Stats */}
      <div className="portfolio-stats">
        <div className="stat-card">
          <div className="stat-label">Total Invested</div>
          <div className="stat-value">{formatINR(totalInvested)}</div>
          <div className="stat-sub" style={{ color: "var(--text-muted)" }}>{holdings.length} positions</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Current Value</div>
          <div className="stat-value">{formatINR(totalCurrent)}</div>
          <div className="stat-sub" style={{ color: "var(--text-muted)" }}>Mark-to-market</div>
        </div>
        <div className="stat-card" style={{ borderColor: totalPnl >= 0 ? "rgba(0,212,160,0.2)" : "rgba(255,77,109,0.2)" }}>
          <div className="stat-label">Total P&L</div>
          <div className="stat-value" style={{ color: totalPnl >= 0 ? "var(--gain)" : "var(--loss)" }}>
            {totalPnl >= 0 ? "+" : ""}{formatINR(totalPnl)}
          </div>
          <div className="stat-sub" style={{ color: totalPnl >= 0 ? "var(--gain)" : "var(--loss)" }}>
            {totalPnlPercent >= 0 ? "+" : ""}{totalPnlPercent.toFixed(2)}%
          </div>
        </div>
        <div className="stat-card" style={{ borderColor: dayPnl >= 0 ? "rgba(0,212,160,0.15)" : "rgba(255,77,109,0.15)" }}>
          <div className="stat-label">Today's P&L</div>
          <div className="stat-value" style={{ color: dayPnl >= 0 ? "var(--gain)" : "var(--loss)" }}>
            {dayPnl >= 0 ? "+" : ""}{formatINR(dayPnl)}
          </div>
          <div className="stat-sub" style={{ color: "var(--text-muted)" }}>Intraday change</div>
        </div>
      </div>

      {holdings.length === 0 ? (
        <div className="card" style={{ marginTop: 24 }}>
          <div className="empty-state">
            <div className="icon">💼</div>
            <h3>Your portfolio is empty</h3>
            <p>Add your NSE stock holdings to track performance</p>
            <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => setShowModal(true)} id="empty-add-btn">
              + Add Your First Holding
            </button>
          </div>
        </div>
      ) : (
        <div className="portfolio-layout">
          {/* Holdings Table */}
          <div>
            <div className="table-wrapper">
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Stock</th>
                      <th onClick={() => handleSort("qty")} id="sort-qty" style={{ textAlign: "right" }}>Qty <SortIndicator k="qty" /></th>
                      <th onClick={() => handleSort("avgPrice")} id="sort-avg" style={{ textAlign: "right" }}>Avg Price <SortIndicator k="avgPrice" /></th>
                      <th onClick={() => handleSort("currentPrice")} id="sort-current" style={{ textAlign: "right" }}>Current <SortIndicator k="currentPrice" /></th>
                      <th onClick={() => handleSort("invested")} id="sort-invested" style={{ textAlign: "right" }}>Invested <SortIndicator k="invested" /></th>
                      <th onClick={() => handleSort("pnl")} id="sort-pnl" style={{ textAlign: "right" }}>P&L <SortIndicator k="pnl" /></th>
                      <th onClick={() => handleSort("pnlPercent")} id="sort-pnlpct" style={{ textAlign: "right" }}>P&L % <SortIndicator k="pnlPercent" /></th>
                      <th style={{ textAlign: "right" }}>Day %</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map(h => {
                      const pnlCls = h.pnl >= 0 ? "gain" : "loss";
                      const dayCls = h.changePercent >= 0 ? "gain" : "loss";
                      const sym = h.symbol.replace(".NS", "");
                      return (
                        <tr key={h.id} id={`holding-${h.id}`}>
                          <td>
                            <div className="stock-name-cell">
                              <span className="stock-symbol">{sym}</span>
                              <span className="stock-fullname">{h.sector}</span>
                            </div>
                          </td>
                          <td style={{ textAlign: "right", fontFamily: "JetBrains Mono, monospace" }}>{h.qty}</td>
                          <td style={{ textAlign: "right" }}>
                            <span className="price-cell">₹{h.avgPrice.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <span className="price-cell">₹{h.currentPrice.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </td>
                          <td style={{ textAlign: "right", fontSize: "0.82rem", color: "var(--text-secondary)", fontFamily: "JetBrains Mono, monospace" }}>
                            {formatINR(h.invested)}
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <span className={`change-cell ${pnlCls}`}>
                              {h.pnl >= 0 ? "+" : ""}{formatINR(h.pnl)}
                            </span>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <span className={`change-pill ${pnlCls}`} style={{ fontSize: "0.75rem" }}>
                              {h.pnlPercent >= 0 ? "+" : ""}{h.pnlPercent.toFixed(2)}%
                            </span>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <span className={`change-cell ${dayCls}`} style={{ fontSize: "0.78rem" }}>
                              {h.changePercent >= 0 ? "+" : ""}{h.changePercent?.toFixed(2) ?? "0.00"}%
                            </span>
                          </td>
                          <td>
                            <button
                              className="btn btn-danger btn-sm btn-icon"
                              onClick={() => removeHolding(h.id)}
                              title="Remove holding"
                              id={`remove-${h.id}`}
                            >
                              🗑
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Pie Chart */}
          <div className="card">
            <div className="section-title" style={{ marginBottom: 16, fontSize: "0.9rem" }}>Allocation by Sector</div>
            <PieChart holdings={sorted} />
          </div>
        </div>
      )}

      {showModal && (
        <AddHoldingModal onClose={() => setShowModal(false)} onAdd={addHolding} />
      )}
    </div>
  );
}
