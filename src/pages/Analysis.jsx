import { useState, useCallback, useRef, useEffect } from "react";
import CSVUploader from "../components/CSVUploader";
import AnalysisCard from "../components/AnalysisCard";
import PortfolioInsightPanel from "../components/PortfolioInsightPanel";
import { NewsWidget } from "./News";
import { fetchBatchQuotes, fetchHistoricalPrices } from "../api/yahooFinance";
import { computeAllIndicators, interpretSignals } from "../api/technicalIndicators";
import { analyzePortfolioWithGemini, GEMINI_ERROR_MESSAGES } from "../api/geminiAnalysis";
import { projectPrices } from "../api/pricePredictor";
import { getHoldings, saveAnalysisRun, getAnalysisHistory } from "../api/portfolioDb";
import { useAuth } from "../context/AuthContext";
import { NSE_STOCKS } from "../data/stocks";

const STAGE = { UPLOAD: "upload", PROCESSING: "processing", RESULTS: "results" };

function StepIndicator({ stage }) {
  const steps = [
    { key: STAGE.UPLOAD, label: "Upload CSV", icon: "📂" },
    { key: STAGE.PROCESSING, label: "Analysis", icon: "⚙️" },
    { key: STAGE.RESULTS, label: "Results", icon: "✅" },
  ];
  const idx = steps.findIndex(s => s.key === stage);
  return (
    <div className="step-indicator">
      {steps.map((s, i) => (
        <div key={s.key} className="step-item">
          <div className={`step-circle${i < idx ? " done" : i === idx ? " active" : ""}`}>
            {i < idx ? "✓" : s.icon}
          </div>
          <span className={`step-label${i === idx ? " active" : ""}`}>{s.label}</span>
          {i < steps.length - 1 && <div className={`step-line${i < idx ? " done" : ""}`} />}
        </div>
      ))}
    </div>
  );
}

function ProgressBar({ progress, label, subLabel }) {
  return (
    <div className="progress-wrapper">
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
        <span style={{ fontSize: "0.85rem", color: "var(--text-primary)", fontWeight: 600 }}>{label}</span>
        <span style={{ fontSize: "0.82rem", color: "var(--primary)", fontFamily: "JetBrains Mono, monospace" }}>{Math.round(progress)}%</span>
      </div>
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${progress}%` }} />
      </div>
      {subLabel && <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 6 }}>{subLabel}</div>}
    </div>
  );
}

export default function Analysis() {
  const { user, profile, updateProfile } = useAuth();
  const [stage, setStage] = useState(STAGE.UPLOAD);
  const [apiKey, setApiKey] = useState(() => localStorage.getItem("nsm_gemini_key") ?? "");
  const [showKey, setShowKey] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [progressSub, setProgressSub] = useState("");
  const [results, setResults] = useState([]);
  const [aiPortfolio, setAiPortfolio] = useState(null);
  const [aiError, setAiError] = useState(null);
  const [filterSignal, setFilterSignal] = useState("ALL");
  const [skipAI, setSkipAI] = useState(() => !localStorage.getItem("nsm_gemini_key"));
  const [dbHoldings, setDbHoldings] = useState([]);
  const [history, setHistory] = useState([]);
  const [histLoading, setHistLoading] = useState(false);
  const abortRef = useRef(false);

  // Load Gemini key from profile
  useEffect(() => {
    if (profile?.gemini_key && !apiKey) {
      setApiKey(profile.gemini_key);
    }
  }, [profile]);

  // Load holdings from Supabase
  useEffect(() => {
    if (!user) return;
    getHoldings(user.id).then(({ data }) => setDbHoldings(data ?? []));
    loadHistory();
  }, [user]);

  async function loadHistory() {
    if (!user) return;
    setHistLoading(true);
    const { data } = await getAnalysisHistory(user.id, 8);
    setHistory(data ?? []);
    setHistLoading(false);
  }

  async function saveKey(k) {
    setApiKey(k);
    if (k.trim()) {
      localStorage.setItem("nsm_gemini_key", k.trim());
      await updateProfile({ gemini_key: k.trim() });
    } else {
      localStorage.removeItem("nsm_gemini_key");
      await updateProfile({ gemini_key: null });
    }
  }

  const runAnalysis = useCallback(async (rows) => {
    abortRef.current = false;
    setStage(STAGE.PROCESSING);
    setProgress(0);
    setResults([]);
    setAiPortfolio(null);
    setAiError(null);

    const total   = rows.length;
    const symbols = rows.map(r => r.symbol);

    // ── PHASE 1: Batch fetch ALL quotes in 1-2 requests (~3-5s) ──
    setProgressLabel(`Fetching prices for ${total} stocks…`);
    setProgressSub("Batch quote request — almost instant");
    setProgress(5);

    const quotesMap = await fetchBatchQuotes(symbols);
    setProgress(30);

    // Build initial cards with just price/P&L data (no technicals yet)
    const initialResults = rows.map(row => {
      const sym         = row.symbol;
      const shortSym    = sym.replace(".NS", "");
      const staticStock = NSE_STOCKS.find(s => s.symbol === sym) ?? {};
      const quote       = quotesMap[sym] ?? null;
      const currentPrice  = quote?.price ?? row.avgPrice;
      const change        = quote?.change ?? null;
      const changePercent = quote?.changePercent ?? null;
      const pnl           = (currentPrice - row.avgPrice) * row.qty;
      const pnlPercent    = ((currentPrice - row.avgPrice) / row.avgPrice) * 100;
      const currentValue  = currentPrice * row.qty;
      const daysHeld      = row.date
        ? Math.floor((Date.now() - new Date(row.date).getTime()) / 86400000)
        : null;
      return {
        symbol: sym, name: staticStock.name ?? shortSym,
        sector: staticStock.sector ?? "Unknown",
        qty: row.qty, avgPrice: row.avgPrice,
        currentPrice, change, changePercent,
        pnl, pnlPercent, currentValue, daysHeld,
        fundamentals: staticStock,
        technicals: null, prediction: null, ohlcv: null,
        ruleSignal: "HOLD", ruleReasons: [], sparkline: [],
        loadingIndicators: true,
      };
    });

    // Show cards immediately — user can already see P&L
    setResults(initialResults);
    setProgress(40);
    setStage(STAGE.RESULTS); // ← go to results NOW, indicators load in background

    // ── PHASE 2: Load OHLCV + technicals in background ───────────
    const CONCURRENCY = 5;
    const updatedResults = [...initialResults];

    async function enrichStock(i) {
      if (abortRef.current) return;
      const row         = rows[i];
      const sym         = row.symbol;
      const staticStock = NSE_STOCKS.find(s => s.symbol === sym) ?? {};
      const currentPrice = updatedResults[i].currentPrice;

      const ohlcv      = await fetchHistoricalPrices(sym, "3mo");
      const technicals = ohlcv ? computeAllIndicators(ohlcv) : null;
      const prediction = ohlcv ? projectPrices(ohlcv, 30)   : null;
      const sparkline  = ohlcv?.closes?.slice(-20) ?? [];

      let ruleSignal = "HOLD", ruleReasons = [];
      if (technicals) {
        const interp = interpretSignals({ ...technicals, stock: staticStock, currentPrice });
        ruleSignal   = interp.signal;
        ruleReasons  = interp.reasons;
      }

      updatedResults[i] = {
        ...updatedResults[i],
        technicals, prediction, ohlcv, sparkline,
        ruleSignal, ruleReasons,
        loadingIndicators: false,
      };

      // Live update — replace just this stock in the results array
      setResults(prev => prev.map((s, idx) => idx === i ? updatedResults[i] : s));
    }

    // Run enrichment with concurrency limit
    for (let b = 0; b < rows.length; b += CONCURRENCY) {
      if (abortRef.current) break;
      const batch = Array.from({ length: Math.min(CONCURRENCY, rows.length - b) }, (_, j) => b + j);
      await Promise.all(batch.map(i => enrichStock(i)));
    }

    const finalStockResults = updatedResults;

    // ── AI Analysis (optional) ────────────────────────────────────
    const willRunAI = !skipAI && apiKey.trim();
    if (!abortRef.current && willRunAI) {
      setAiError(null);
      const { error, data } = await analyzePortfolioWithGemini(finalStockResults, apiKey);
      if (error) {
        setAiError(GEMINI_ERROR_MESSAGES[error] ?? error);
      } else if (data) {
        setAiPortfolio(data.portfolio_summary);
        const aiStocks = data.stock_analysis ?? {};
        setResults(prev => prev.map(s => {
          const sym    = s.symbol.replace(".NS", "");
          const aiData = aiStocks[sym] ?? aiStocks[s.symbol] ?? null;
          return { ...s, aiData };
        }));
      }
    }

    // Save to DB
    if (user) await saveAnalysisRun(user.id, finalStockResults).then(() => loadHistory());

  }, [apiKey, skipAI, user]);


  const SIGNALS = ["ALL", "STRONG_BUY", "BUY", "HOLD", "SELL", "STRONG_SELL"];
  const SIGNAL_LABELS = { ALL: "All", STRONG_BUY: "🚀 Strong Buy", BUY: "📈 Buy", HOLD: "⚖️ Hold", SELL: "📉 Sell", STRONG_SELL: "🔴 Strong Sell" };

  const filteredResults = filterSignal === "ALL"
    ? results
    : results.filter(r => (r.aiData?.signal ?? r.ruleSignal) === filterSignal);

  return (
    <div className="main-content">
      <div className="page-header">
        <div>
          <h1 className="page-title">Portfolio Analysis</h1>
          <div className="page-subtitle">
            Upload your CSV · Get technical & AI-powered fundamental insights
          </div>
        </div>
        {stage === STAGE.RESULTS && (
          <button className="btn btn-ghost btn-sm" onClick={() => { setStage(STAGE.UPLOAD); setResults([]); }} id="start-over-btn">
            ↩ Start Over
          </button>
        )}
      </div>

      <StepIndicator stage={stage} />

      {/* ── STAGE 1: UPLOAD ── */}
      {stage === STAGE.UPLOAD && (
        <div>
          <div className="api-key-section">
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: "0.9rem", marginBottom: 4, display: "flex", alignItems: "center", gap: 8 }}>
                  🤖 Gemini AI Analysis
                  {skipAI
                    ? <span style={{ fontSize: "0.68rem", padding: "2px 8px", background: "rgba(245,158,11,0.12)", color: "var(--amber)", borderRadius: 20, fontWeight: 700 }}>⚡ Fast Mode — AI Off</span>
                    : <span style={{ fontSize: "0.68rem", padding: "2px 8px", background: "rgba(0,212,160,0.1)", color: "var(--gain)", borderRadius: 20, fontWeight: 600 }}>Optional</span>
                  }
                </div>
                <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", maxWidth: 460 }}>
                  {skipAI
                    ? "Technical analysis only (RSI, MACD, Supertrend, Bollinger). Fastest mode — results in ~20s."
                    : <><span>With a Gemini key you also get AI target prices and reasoning. </span><a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent)" }}>Get free key →</a></>
                  }
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <button
                  id="skip-ai-toggle"
                  onClick={() => setSkipAI(s => !s)}
                  style={{
                    padding: "7px 14px", fontSize: "0.8rem", fontWeight: 700,
                    borderRadius: "var(--r-sm)", cursor: "pointer",
                    background: skipAI ? "rgba(245,158,11,0.12)" : "var(--bg-elevated)",
                    border: `1px solid ${skipAI ? "rgba(245,158,11,0.4)" : "var(--border)"}`,
                    color: skipAI ? "var(--amber)" : "var(--text-muted)",
                    transition: "all 0.2s",
                  }}
                >
                  {skipAI ? "⚡ Skip AI (fast)" : "🤖 Use AI"}
                </button>
                {!skipAI && (
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <div style={{ position: "relative" }}>
                      <input
                        id="gemini-api-key"
                        type={showKey ? "text" : "password"}
                        className="form-input"
                        placeholder="AIzaSy…"
                        value={apiKey}
                        onChange={e => saveKey(e.target.value)}
                        style={{ width: 220, paddingRight: 36 }}
                      />
                      <button
                        style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", fontSize: "0.85rem" }}
                        onClick={() => setShowKey(s => !s)}
                        tabIndex={-1}
                      >
                        {showKey ? "🙈" : "👁"}
                      </button>
                    </div>
                    {apiKey && <div style={{ fontSize: "0.75rem", color: "var(--gain)", whiteSpace: "nowrap" }}>✓ Saved</div>}
                  </div>
                )}
              </div>
            </div>
          </div>

          <CSVUploader onParsed={runAnalysis} />

          {/* Analyse from saved portfolio */}
          {dbHoldings.length > 0 && (
            <div className="card" style={{ marginTop: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>☁️ Analyse Saved Portfolio</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  {dbHoldings.length} holdings saved · No CSV needed
                </div>
              </div>
              <button
                id="analyse-saved-btn"
                className="btn btn-primary"
                onClick={() => {
                  const rows = dbHoldings.map(h => ({
                    symbol: h.symbol,
                    qty: h.qty,
                    avgPrice: h.avg_price,
                    date: h.buy_date,
                  }))
                  runAnalysis(rows)
                }}
              >
                Run Analysis →
              </button>
            </div>
          )}

          {/* Analysis history */}
          {history.length > 0 && (
            <div className="card" style={{ marginTop: 16 }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: 12 }}>🕒 Recent Analysis Runs</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {history.map(run => {
                  const sigs = run.signal_summary ?? {}
                  const date = new Date(run.run_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                  return (
                    <div key={run.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', background: 'var(--bg-elevated)', borderRadius: 'var(--r-sm)', gap: 12, flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>{date} IST</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                          {run.holding_count} stocks · ₹{run.portfolio_value?.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {Object.entries(sigs).map(([sig, cnt]) => (
                          <span key={sig} style={{ fontSize: '0.65rem', padding: '2px 8px', borderRadius: 10, background: 'var(--bg-surface)', border: '1px solid var(--border)', fontWeight: 600 }}>
                            {sig.replace('_', ' ')} ×{cnt}
                          </span>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── STAGE 2: PROCESSING ── */}
      {stage === STAGE.PROCESSING && (
        <div className="card" style={{ maxWidth: 600, margin: "40px auto", textAlign: "center" }}>
          <div style={{ fontSize: "3rem", marginBottom: 16 }}>⚙️</div>
          <h2 style={{ fontFamily: "Outfit, sans-serif", fontSize: "1.3rem", marginBottom: 24 }}>
            Analysing Your Portfolio…
          </h2>
          <ProgressBar progress={progress} label={progressLabel} subLabel={progressSub} />
          <div style={{ marginTop: 24, fontSize: "0.8rem", color: "var(--text-muted)" }}>
            Fetching price history, computing RSI/MACD/SMA, then querying Gemini AI.
            <br />This may take 30–60 seconds depending on portfolio size.
          </div>
          <button
            className="btn btn-ghost btn-sm"
            style={{ marginTop: 20 }}
            onClick={() => { abortRef.current = true; setStage(STAGE.UPLOAD); }}
            id="cancel-analysis-btn"
          >
            ✕ Cancel
          </button>
        </div>
      )}

      {/* ── STAGE 3: RESULTS ── */}
      {stage === STAGE.RESULTS && (
        <div>
          {/* AI Portfolio Panel */}
          {aiPortfolio && <PortfolioInsightPanel aiPortfolio={aiPortfolio} stocks={results} />}

          {/* Sector News Widget */}
          {results.length > 0 && (() => {
            const sectors = [...new Set(results.map(r => r.sector).filter(Boolean))]
            return (
              <div className="card" style={{ marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: 2 }}>📰 Sector News</div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                      Live headlines for your portfolio sectors · Updates every 3 min
                    </div>
                  </div>
                  <a href="/news" style={{ fontSize: '0.75rem', color: 'var(--accent)', textDecoration: 'none' }}>View all news →</a>
                </div>
                <NewsWidget sectors={sectors} maxItems={6} />
              </div>
            )
          })()}

          {/* AI Error notice */}
          {aiError && (
            <div className="alert alert-warning" style={{ marginBottom: 20 }}>
              🤖 {aiError} — Showing rule-based technical signals below.
            </div>
          )}

          {/* Signal Filter Chips */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
            <span style={{ fontSize: "0.78rem", color: "var(--text-muted)", fontWeight: 600 }}>Filter:</span>
            {SIGNALS.map(s => (
              <button
                key={s}
                className={`chip${filterSignal === s ? " active" : ""}`}
                onClick={() => setFilterSignal(s)}
                id={`filter-${s.toLowerCase()}`}
              >
                {SIGNAL_LABELS[s]}
              </button>
            ))}
            <span style={{ marginLeft: "auto", fontSize: "0.78rem", color: "var(--text-muted)" }}>
              {filteredResults.length} of {results.length} stocks
            </span>
          </div>

          {/* Analysis Cards */}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {filteredResults.length === 0 ? (
              <div className="card">
                <div className="empty-state">
                  <div className="icon">🔍</div>
                  <h3>No stocks match this filter</h3>
                </div>
              </div>
            ) : (
              filteredResults.map(stock => (
                <AnalysisCard
                  key={stock.symbol}
                  stock={stock}
                  aiData={stock.aiData ?? null}
                />
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
