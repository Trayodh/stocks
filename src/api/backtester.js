// ─── Supertrend Strategy Backtester ──────────────────────────
// Mirrors this Pine Script exactly:
//
//   strategy("Supertrend Strategy", overlay=true,
//            default_qty_type=strategy.percent_of_equity,
//            default_qty_value=15)
//   atrPeriod = input(10, "ATR Length")
//   factor    = input.float(3.0, "Factor", step=0.01)
//   [_, direction] = ta.supertrend(factor, atrPeriod)
//   if ta.change(direction) < 0  → strategy.entry("Long",  strategy.long)
//   if ta.change(direction) > 0  → strategy.entry("Short", strategy.short)
//
// direction in Pine: -1 = bearish (price below ST), +1 = bullish (price above ST)
// Our computeSupertrend: direction[i] = 1 (bullish) | -1 (bearish) — SAME convention.
//
// ta.change(direction) < 0  → direction went from +1 → -1 = bearish flip  → Short entry
// ta.change(direction) > 0  → direction went from -1 → +1 = bullish flip  → Long entry
//
// NOTE: Pine's direction is the inverse of what we might expect:
//   direction === 1  means BULLISH  (lower band active)
//   direction === -1 means BEARISH  (upper band active)
// ta.change(direction) < 0 → 1→-1  → bearish crossover → LONG  ← counter-intuitive but correct per Pine docs
// ta.change(direction) > 0 → -1→1  → bullish crossover → SHORT ← counter-intuitive but correct per Pine docs
//
// Wait — let me re-read: in TradingView Pine docs, supertrend direction:
//   -1 = uptrend (bullish), 1 = downtrend (bearish).
// So ta.change(direction) < 0 means direction went from 1→-1 = switched to uptrend = LONG ✓
//    ta.change(direction) > 0 means direction went from -1→1 = switched to downtrend = SHORT ✓
//
// Our computeSupertrend uses the SAME convention as Pine: 1=bullish, -1=bearish.
// Wait, let me check our code:
//   direction[i] = 1  when price > lowerBand (bullish) — that's uptrend
//   direction[i] = -1 when price < upperBand (bearish) — that's downtrend
// But Pine's convention in ta.supertrend: -1=uptrend, 1=downtrend (opposite!).
//
// So to match Pine exactly:
//   Pine direction = -1 (uptrend) = our direction = 1 (bullish)  → same event
//   ta.change(Pine_dir) < 0: Pine went from 1→-1 = our went from -1→1 = LONG signal
//   ta.change(Pine_dir) > 0: Pine went from -1→1 = our went from 1→-1 = SHORT signal
//
// In our code:
//   LONG  when our direction changes from -1 → +1 (prevDir==−1 && curDir==+1)
//   SHORT when our direction changes from +1 → −1 (prevDir==+1 && curDir==−1)

import { computeSupertrend } from './technicalIndicators'

/**
 * @param {object} ohlcv - { dates, opens, highs, lows, closes, volumes }
 * @param {object} opts  - { atrPeriod, factor, equityPct, initialEquity, allowShorts }
 * @returns {object}     - { trades, metrics, equityCurve }
 */
export function backtestSupertrend(ohlcv, {
  atrPeriod   = 10,
  factor      = 3.0,
  equityPct   = 0.15,   // 15% of equity per trade — matches default_qty_value=15
  initialEquity = 100000,
  allowShorts = true,
} = {}) {
  const { highs, lows, closes, dates } = ohlcv
  const n = closes.length
  if (n < atrPeriod + 5) return null

  // Compute full supertrend series
  const st = computeSupertrend(highs, lows, closes, atrPeriod, factor)
  const directions = st.series.map(s => s?.direction ?? null)

  // ── Walk through bars ─────────────────────────────────────────
  let equity       = initialEquity
  const trades     = []
  const equityCurve = [{ date: dates[0], value: equity }]

  let position = null // { side: 'long'|'short', entryPrice, entryDate, entryIndex, shares }

  for (let i = 1; i < n; i++) {
    const prevDir = directions[i - 1]
    const curDir  = directions[i]
    if (prevDir == null || curDir == null) {
      equityCurve.push({ date: dates[i], value: equity })
      continue
    }

    const dirChange = curDir - prevDir   // matches ta.change(direction)

    // ── Close existing position on crossover ───────────────────
    if (position) {
      const shouldClose =
        (position.side === 'long'  && dirChange < 0) ||  // long→close when short signal
        (position.side === 'short' && dirChange > 0)      // short→close when long signal

      if (shouldClose) {
        const exitPrice = closes[i]
        const rawPnl = position.side === 'long'
          ? (exitPrice - position.entryPrice) * position.shares
          : (position.entryPrice - exitPrice) * position.shares

        const pnlPct = position.side === 'long'
          ? (exitPrice - position.entryPrice) / position.entryPrice * 100
          : (position.entryPrice - exitPrice) / position.entryPrice * 100

        equity += rawPnl

        trades.push({
          id:         trades.length + 1,
          side:       position.side,
          entryDate:  position.entryDate,
          exitDate:   dates[i],
          entryPrice: position.entryPrice,
          exitPrice,
          shares:     position.shares,
          pnl:        rawPnl,
          pnlPct,
          win:        rawPnl > 0,
          equityAfter: equity,
        })
        position = null
      }
    }

    // ── Open new position on crossover ─────────────────────────
    // LONG when direction changes > 0 (our direction went -1→+1 = uptrend start)
    if (!position && dirChange > 0) {
      const entryPrice = closes[i]
      const invest     = equity * equityPct
      const shares     = invest / entryPrice
      position = { side: 'long', entryPrice, entryDate: dates[i], entryIndex: i, shares }
    }
    // SHORT when direction changes < 0 (our direction went +1→-1 = downtrend start)
    else if (!position && dirChange < 0 && allowShorts) {
      const entryPrice = closes[i]
      const invest     = equity * equityPct
      const shares     = invest / entryPrice
      position = { side: 'short', entryPrice, entryDate: dates[i], entryIndex: i, shares }
    }

    // ── Mark-to-market equity for curve (open position unrealised) ──
    let mtmEquity = equity
    if (position) {
      const cur = closes[i]
      const unrealised = position.side === 'long'
        ? (cur - position.entryPrice) * position.shares
        : (position.entryPrice - cur) * position.shares
      mtmEquity = equity + unrealised
    }
    equityCurve.push({ date: dates[i], value: mtmEquity })
  }

  // ── Close any open position at last bar ───────────────────────
  if (position) {
    const exitPrice = closes[n - 1]
    const rawPnl = position.side === 'long'
      ? (exitPrice - position.entryPrice) * position.shares
      : (position.entryPrice - exitPrice) * position.shares
    const pnlPct = position.side === 'long'
      ? (exitPrice - position.entryPrice) / position.entryPrice * 100
      : (position.entryPrice - exitPrice) / position.entryPrice * 100
    equity += rawPnl
    trades.push({
      id:         trades.length + 1,
      side:       position.side,
      entryDate:  position.entryDate,
      exitDate:   dates[n - 1] + ' (open)',
      entryPrice: position.entryPrice,
      exitPrice,
      shares:     position.shares,
      pnl:        rawPnl,
      pnlPct,
      win:        rawPnl > 0,
      equityAfter: equity,
      isOpen:     true,
    })
  }

  // ── Compute Metrics ───────────────────────────────────────────
  const metrics = computeMetrics(trades, initialEquity, equity, equityCurve)

  return { trades, metrics, equityCurve, directions, stSeries: st.series }
}

function computeMetrics(trades, initialEquity, finalEquity, equityCurve) {
  const closed   = trades.filter(t => !t.isOpen)
  const wins     = closed.filter(t => t.win)
  const losses   = closed.filter(t => !t.win)

  const grossProfit = wins.reduce((s, t) => s + t.pnl, 0)
  const grossLoss   = Math.abs(losses.reduce((s, t) => s + t.pnl, 0))
  const profitFactor = grossLoss === 0 ? Infinity : grossProfit / grossLoss

  const totalReturn  = ((finalEquity - initialEquity) / initialEquity) * 100

  // Max drawdown (peak-to-trough on equity curve)
  let peak = initialEquity, maxDD = 0
  for (const point of equityCurve) {
    if (point.value > peak) peak = point.value
    const dd = (peak - point.value) / peak * 100
    if (dd > maxDD) maxDD = dd
  }

  // Average trade
  const avgWin  = wins.length  > 0 ? wins.reduce((s, t) => s + t.pnlPct, 0)   / wins.length  : 0
  const avgLoss = losses.length > 0 ? losses.reduce((s, t) => s + t.pnlPct, 0) / losses.length : 0

  return {
    totalTrades:  trades.length,
    closedTrades: closed.length,
    wins:         wins.length,
    losses:       losses.length,
    winRate:      closed.length > 0 ? (wins.length / closed.length) * 100 : 0,
    profitFactor: isFinite(profitFactor) ? profitFactor : 99,
    totalReturn,
    maxDrawdown:  maxDD,
    grossProfit,
    grossLoss,
    avgWin,
    avgLoss,
    finalEquity,
    initialEquity,
    longTrades:   trades.filter(t => t.side === 'long').length,
    shortTrades:  trades.filter(t => t.side === 'short').length,
  }
}
