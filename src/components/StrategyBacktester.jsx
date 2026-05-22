import { useState, useMemo } from 'react'
import { backtestSupertrend } from '../api/backtester'

// ─── Helpers ─────────────────────────────────────────────────
function fmt(n, d = 2) { return n == null ? '—' : n.toFixed(d) }
function fmtINR(n)      { return n == null ? '—' : `₹${Math.round(n).toLocaleString('en-IN')}` }
function fmtPct(n)      { return n == null ? '—' : `${n >= 0 ? '+' : ''}${fmt(n)}%` }

function MetricCard({ label, value, sub, color, icon }) {
  return (
    <div style={{
      background: 'var(--bg-elevated)', border: '1px solid var(--border)',
      borderRadius: 'var(--r-md)', padding: '14px 16px', flex: '1 1 140px',
      borderTop: `3px solid ${color}`,
    }}>
      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600,
        textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6 }}>
        {icon} {label}
      </div>
      <div style={{ fontSize: '1.25rem', fontWeight: 800, color, fontFamily: 'var(--font-mono)',
        letterSpacing: '-0.02em', lineHeight: 1 }}>
        {value}
      </div>
      {sub && <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 4 }}>{sub}</div>}
    </div>
  )
}

// ─── Equity Curve SVG ─────────────────────────────────────────
function EquityCurve({ curve, initialEquity }) {
  if (!curve || curve.length < 2) return null
  const values = curve.map(p => p.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = max - min || 1
  const W = 600, H = 120, PAD = 8

  const pts = values.map((v, i) => {
    const x = PAD + (i / (values.length - 1)) * (W - PAD * 2)
    const y = PAD + (1 - (v - min) / range) * (H - PAD * 2)
    return `${x},${y}`
  }).join(' ')

  const baseline = PAD + (1 - (initialEquity - min) / range) * (H - PAD * 2)
  const isProfit = values[values.length - 1] >= initialEquity
  const lineColor = isProfit ? 'var(--gain)' : 'var(--loss)'

  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: 6, fontWeight: 600 }}>
        📈 Equity Curve · Start {fmtINR(initialEquity)} → End {fmtINR(values[values.length - 1])}
      </div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', overflow: 'visible' }}>
        {/* Baseline */}
        <line x1={PAD} y1={baseline} x2={W - PAD} y2={baseline}
          stroke="var(--border-strong)" strokeDasharray="4 3" strokeWidth="1" />
        {/* Area fill */}
        <polygon
          points={`${PAD},${H - PAD} ${pts} ${W - PAD},${H - PAD}`}
          fill={isProfit ? 'rgba(0,212,160,0.08)' : 'rgba(255,77,109,0.08)'}
        />
        {/* Line */}
        <polyline points={pts} fill="none" stroke={lineColor} strokeWidth="1.8"
          strokeLinejoin="round" strokeLinecap="round" />
        {/* Start/end dots */}
        <circle cx={PAD} cy={pts.split(' ')[0].split(',')[1]} r="3" fill={lineColor} />
        <circle cx={W - PAD} cy={pts.split(' ').slice(-1)[0].split(',')[1]} r="3" fill={lineColor} />
      </svg>
    </div>
  )
}

// ─── Trade Log ────────────────────────────────────────────────
function TradeLog({ trades }) {
  const [page, setPage] = useState(0)
  const PER_PAGE = 8
  const pages = Math.ceil(trades.length / PER_PAGE)
  const slice = trades.slice(page * PER_PAGE, (page + 1) * PER_PAGE)

  return (
    <div>
      <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 8, color: 'var(--text-secondary)' }}>
        Trade Log ({trades.length} trades)
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)' }}>
              {['#', 'Side', 'Entry Date', 'Exit Date', 'Entry ₹', 'Exit ₹', 'P&L', 'P&L %'].map(h => (
                <th key={h} style={{ padding: '6px 10px', textAlign: h === '#' || h === 'Side' ? 'left' : 'right',
                  color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.65rem',
                  textTransform: 'uppercase', letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slice.map(t => {
              const c = t.win ? 'var(--gain)' : 'var(--loss)'
              return (
                <tr key={t.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)',
                  background: t.isOpen ? 'rgba(245,158,11,0.04)' : 'transparent' }}>
                  <td style={{ padding: '7px 10px', color: 'var(--text-muted)' }}>{t.id}</td>
                  <td style={{ padding: '7px 10px' }}>
                    <span style={{ fontSize: '0.65rem', fontWeight: 800, padding: '2px 8px',
                      borderRadius: 12, background: t.side === 'long' ? 'rgba(0,212,160,0.12)' : 'rgba(255,77,109,0.12)',
                      color: t.side === 'long' ? 'var(--gain)' : 'var(--loss)' }}>
                      {t.side === 'long' ? '▲ LONG' : '▼ SHORT'}
                      {t.isOpen ? ' 🔵' : ''}
                    </span>
                  </td>
                  <td style={{ padding: '7px 10px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                    {t.entryDate?.slice(0, 10) ?? '—'}
                  </td>
                  <td style={{ padding: '7px 10px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                    {t.isOpen ? <span style={{ color: 'var(--amber)' }}>Open</span> : (t.exitDate?.slice(0, 10) ?? '—')}
                  </td>
                  <td style={{ padding: '7px 10px', textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                    ₹{fmt(t.entryPrice)}
                  </td>
                  <td style={{ padding: '7px 10px', textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                    ₹{fmt(t.exitPrice)}
                  </td>
                  <td style={{ padding: '7px 10px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: c, fontWeight: 600 }}>
                    {t.pnl >= 0 ? '+' : ''}{fmtINR(t.pnl)}
                  </td>
                  <td style={{ padding: '7px 10px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: c, fontWeight: 700 }}>
                    {fmtPct(t.pnlPct)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 10 }}>
          <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0}
            style={{ padding: '4px 10px', background: 'var(--bg-elevated)', border: '1px solid var(--border)',
              borderRadius: 6, color: 'var(--text-muted)', cursor: page === 0 ? 'not-allowed' : 'pointer', fontSize: '0.75rem' }}>
            ← Prev
          </button>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', padding: '4px 8px' }}>
            {page + 1} / {pages}
          </span>
          <button onClick={() => setPage(p => Math.min(pages - 1, p + 1))} disabled={page === pages - 1}
            style={{ padding: '4px 10px', background: 'var(--bg-elevated)', border: '1px solid var(--border)',
              borderRadius: 6, color: 'var(--text-muted)', cursor: page === pages - 1 ? 'not-allowed' : 'pointer', fontSize: '0.75rem' }}>
            Next →
          </button>
        </div>
      )}
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────
export default function StrategyBacktester({ ohlcv, symbol }) {
  const [atrPeriod,  setAtrPeriod]  = useState(10)
  const [factor,     setFactor]     = useState(3.0)
  const [equityPct,  setEquityPct]  = useState(15)
  const [allowShorts, setAllowShorts] = useState(true)
  const [ran,        setRan]        = useState(false)
  const [result,     setResult]     = useState(null)
  const [error,      setError]      = useState(null)

  function run() {
    if (!ohlcv) { setError('No OHLCV data available for this stock.'); return }
    setError(null)
    try {
      const res = backtestSupertrend(ohlcv, {
        atrPeriod,
        factor,
        equityPct: equityPct / 100,
        allowShorts,
        initialEquity: 100000,
      })
      if (!res) { setError('Not enough historical data to run backtest.'); return }
      setResult(res)
      setRan(true)
    } catch (e) {
      setError(`Backtest error: ${e.message}`)
    }
  }

  const { metrics, trades, equityCurve } = result ?? {}
  const returnColor = metrics?.totalReturn >= 0 ? 'var(--gain)' : 'var(--loss)'

  return (
    <div style={{
      background: 'var(--bg-surface)', border: '1px solid var(--border)',
      borderRadius: 'var(--r-lg)', padding: '18px 20px', marginTop: 16,
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
        gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <div style={{ fontSize: '0.95rem', fontWeight: 800, fontFamily: 'var(--font-display)',
              letterSpacing: '-0.01em' }}>
              ⚡ Supertrend Strategy Backtest
            </div>
            <span style={{ fontSize: '0.6rem', fontWeight: 700, padding: '2px 7px', borderRadius: 10,
              background: 'rgba(99,102,241,0.12)', color: 'var(--accent)', border: '1px solid rgba(99,102,241,0.2)' }}>
              Pine Script v5
            </span>
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
            Simulates: <code style={{ color: 'var(--accent)' }}>ta.supertrend(factor, atrPeriod)</code> ·
            Long on bullish crossover · Short on bearish crossover ·
            {equityPct}% equity per trade · 6-month data
          </div>
        </div>
        {ran && metrics && (
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.5rem', fontWeight: 900,
            color: returnColor, letterSpacing: '-0.03em' }}>
            {fmtPct(metrics.totalReturn)}
          </div>
        )}
      </div>

      {/* Parameters */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 14 }}>
        {[
          { label: 'ATR Length', value: atrPeriod, set: v => setAtrPeriod(Number(v)), min: 2, max: 50, step: 1 },
          { label: 'Factor',     value: factor,    set: v => setFactor(Number(v)),    min: 0.5, max: 10, step: 0.1 },
          { label: 'Equity %',   value: equityPct, set: v => setEquityPct(Number(v)), min: 1, max: 100, step: 1 },
        ].map(({ label, value, set, min, max, step }) => (
          <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontWeight: 600,
              textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</label>
            <input
              type="number" value={value} min={min} max={max} step={step}
              onChange={e => set(e.target.value)}
              style={{ width: 90, padding: '6px 10px', fontSize: '0.85rem', fontFamily: 'var(--font-mono)',
                background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                borderRadius: 'var(--r-sm)', color: 'var(--text-primary)', outline: 'none' }}
            />
          </div>
        ))}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <label style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontWeight: 600,
            textTransform: 'uppercase', letterSpacing: '0.06em' }}>Allow Shorts</label>
          <button
            onClick={() => setAllowShorts(s => !s)}
            style={{ padding: '7px 14px', fontSize: '0.8rem', fontWeight: 700, borderRadius: 'var(--r-sm)',
              background: allowShorts ? 'rgba(0,212,160,0.12)' : 'var(--bg-elevated)',
              border: `1px solid ${allowShorts ? 'rgba(0,212,160,0.3)' : 'var(--border)'}`,
              color: allowShorts ? 'var(--gain)' : 'var(--text-muted)', cursor: 'pointer' }}>
            {allowShorts ? '✓ Yes' : '✕ No'}
          </button>
        </div>
        <button
          onClick={run}
          style={{ padding: '8px 20px', fontWeight: 800, fontSize: '0.85rem', borderRadius: 'var(--r-sm)',
            background: 'linear-gradient(135deg, var(--primary), var(--accent))',
            color: '#fff', border: 'none', cursor: 'pointer', marginLeft: 'auto',
            boxShadow: '0 4px 12px rgba(0,212,160,0.25)', letterSpacing: '-0.01em' }}>
          ▶ Run Backtest
        </button>
      </div>

      {/* Error */}
      {error && (
        <div style={{ padding: '10px 14px', background: 'rgba(255,77,109,0.08)',
          border: '1px solid rgba(255,77,109,0.25)', borderRadius: 'var(--r-sm)',
          color: 'var(--loss)', fontSize: '0.8rem', marginBottom: 12 }}>
          ✕ {error}
        </div>
      )}

      {/* Results */}
      {ran && metrics && (
        <div>
          {/* Metric cards */}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
            <MetricCard label="Total Return"  value={fmtPct(metrics.totalReturn)}
              color={returnColor} icon="💰"
              sub={`${fmtINR(metrics.initialEquity)} → ${fmtINR(metrics.finalEquity)}`} />
            <MetricCard label="Win Rate"      value={`${fmt(metrics.winRate)}%`}
              color={metrics.winRate >= 50 ? 'var(--gain)' : 'var(--loss)'} icon="🎯"
              sub={`${metrics.wins}W / ${metrics.losses}L`} />
            <MetricCard label="Profit Factor" value={fmt(metrics.profitFactor)}
              color={metrics.profitFactor >= 1 ? 'var(--gain)' : 'var(--loss)'} icon="⚖️"
              sub={`≥1.5 is good`} />
            <MetricCard label="Max Drawdown"  value={`-${fmt(metrics.maxDrawdown)}%`}
              color={metrics.maxDrawdown > 20 ? 'var(--loss)' : 'var(--amber)'} icon="📉" />
            <MetricCard label="Total Trades"  value={metrics.totalTrades}
              color="var(--accent)" icon="🔄"
              sub={`${metrics.longTrades}L / ${metrics.shortTrades}S`} />
            <MetricCard label="Avg Win"       value={fmtPct(metrics.avgWin)}
              color="var(--gain)" icon="✓"
              sub={`Avg loss: ${fmtPct(metrics.avgLoss)}`} />
          </div>

          {/* Equity Curve */}
          <EquityCurve curve={equityCurve} initialEquity={metrics.initialEquity} />

          {/* Divider */}
          <div style={{ height: 1, background: 'var(--border)', margin: '14px 0' }} />

          {/* Trade log */}
          {trades.length > 0
            ? <TradeLog trades={trades} />
            : <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textAlign: 'center', padding: 16 }}>
                No trades generated — try adjusting the factor or ATR period.
              </div>
          }

          {/* Footer */}
          <div style={{ marginTop: 14, padding: '10px 12px', background: 'rgba(245,158,11,0.06)',
            border: '1px solid rgba(245,158,11,0.15)', borderRadius: 'var(--r-sm)',
            fontSize: '0.68rem', color: 'var(--amber)', lineHeight: 1.6 }}>
            ⚠ Backtest uses 6-month historical data only. Past performance does not guarantee future results.
            Slippage, STT, brokerage, and exchange fees are not included. Not financial advice.
          </div>
        </div>
      )}

      {/* Pre-run hint */}
      {!ran && !error && (
        <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
          Adjust parameters above, then click <strong style={{ color: 'var(--text-secondary)' }}>▶ Run Backtest</strong>
        </div>
      )}
    </div>
  )
}
