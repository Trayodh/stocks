// NSE India API Client
// All requests go through the Vite dev proxy at /nse-api/*
// which handles session cookies and CORS server-side.

const BASE = '/nse-api'

async function nseGet(path) {
  try {
    const res = await fetch(`${BASE}${path}`, {
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    return data
  } catch (e) {
    console.warn(`[NSE] ${path} failed:`, e.message)
    return null
  }
}

// ─── Market Status ────────────────────────────────────────────
export async function fetchNSEMarketStatus() {
  const data = await nseGet('/marketStatus')
  if (!data?.marketState) return null
  const market = data.marketState.find(m => m.market === 'Capital Market') ?? data.marketState[0]
  return {
    isOpen: market?.marketStatus === 'Open',
    status: market?.marketStatus ?? 'Unknown',
    tradeDate: market?.tradeDate,
  }
}

// ─── All Indices ──────────────────────────────────────────────
export async function fetchNSEIndices() {
  const data = await nseGet('/allIndices')
  if (!data?.data) return null

  const indexMap = {
    'NIFTY 50':   '^NSEI',
    'NIFTY BANK': '^NSEBANK',
    'SENSEX':     '^BSESN',
  }

  return data.data
    .filter(d => indexMap[d.index])
    .map(d => ({
      symbol: indexMap[d.index],
      name: d.index,
      price: parseFloat(d.last?.toFixed(2)),
      change: parseFloat(d.variation?.toFixed(2)),
      changePercent: parseFloat(d.percentChange?.toFixed(2)),
      open: d.open,
      high: d.high,
      low: d.low,
      prevClose: d.previousClose,
      advances: d.advances,
      declines: d.declines,
      unchanged: d.unchanged,
    }))
}

// ─── NIFTY 50 Stock List with Live Prices ────────────────────
export async function fetchNIFTY50Quotes() {
  const data = await nseGet('/equity-stockIndices?index=NIFTY%2050')
  if (!data?.data) return null

  return data.data
    .filter(d => d.symbol !== 'NIFTY 50')
    .map(d => ({
      symbol: `${d.symbol}.NS`,
      name: d.meta?.companyName ?? d.symbol,
      price: parseFloat((d.lastPrice ?? 0).toFixed(2)),
      change: parseFloat((d.change ?? 0).toFixed(2)),
      changePercent: parseFloat((d.pChange ?? 0).toFixed(2)),
      open: d.open,
      high: d.dayHigh,
      low: d.dayLow,
      prevClose: d.previousClose,
      volume: d.totalTradedVolume,
      high52w: d.yearHigh,
      low52w: d.yearLow,
      pe: d.pe ?? null,
      pb: d.pb ?? null,
      marketCap: d.totalBuyQuantity ?? null,
      sector: d.meta?.industry ?? null,
    }))
}

// ─── Individual Stock Quote ───────────────────────────────────
export async function fetchNSEQuote(symbol) {
  // symbol should be plain NSE symbol e.g. "RELIANCE" (no .NS)
  const clean = symbol.replace('.NS', '').replace('.BO', '')
  const data = await nseGet(`/quote-equity?symbol=${encodeURIComponent(clean)}`)
  if (!data?.priceInfo) return null

  const p = data.priceInfo
  const m = data.metadata ?? {}
  const industry = data.industryInfo ?? {}

  return {
    symbol: `${clean}.NS`,
    name: m.companyName ?? clean,
    price: parseFloat((p.lastPrice ?? 0).toFixed(2)),
    change: parseFloat((p.change ?? 0).toFixed(2)),
    changePercent: parseFloat((p.pChange ?? 0).toFixed(2)),
    open: p.open,
    high: p.intraDayHighLow?.max,
    low: p.intraDayHighLow?.min,
    prevClose: p.previousClose,
    high52w: p.weekHighLow?.max,
    low52w: p.weekHighLow?.min,
    pe: data.metadata?.pdSymbolPe ?? null,
    pb: null,
    industry: industry.sector ?? null,
    volume: data.securityWiseDP?.quantityTraded ?? null,
    deliveryPct: data.securityWiseDP?.deliveryToTradedQuantity ?? null,
    vwap: p.vwap ?? null,
    upperCircuit: p.upperCP ?? null,
    lowerCircuit: p.lowerCP ?? null,
  }
}

// ─── Top Gainers / Losers ─────────────────────────────────────
export async function fetchNSEMovers(type = 'gainers') {
  // type: 'gainers' | 'losers'
  const data = await nseGet(`/live-analysis-variations?index=${type}`)
  if (!data?.NIFTY?.data) return []

  return data.NIFTY.data.slice(0, 10).map(d => ({
    symbol: `${d.symbol}.NS`,
    name: d.symbolDesc ?? d.symbol,
    price: parseFloat((d.ltp ?? 0).toFixed(2)),
    change: parseFloat((d.netPrice ?? 0).toFixed(2)),
    changePercent: parseFloat((d.perChange ?? 0).toFixed(2)),
    volume: d.tradedVolume ?? null,
  }))
}

// ─── Batch quotes for screener ────────────────────────────────
export async function fetchNSEBatchQuotes(symbols) {
  const results = {}
  // NSE doesn't have a true batch endpoint — use NIFTY indices data
  // First try to get data from index endpoint (covers most stocks)
  const nifty50 = await fetchNIFTY50Quotes()
  if (nifty50) {
    nifty50.forEach(q => { results[q.symbol] = q })
  }

  // For remaining symbols not in NIFTY 50, fetch individually (throttled)
  const missing = symbols.filter(s => !results[s])
  for (let i = 0; i < Math.min(missing.length, 10); i++) {
    const quote = await fetchNSEQuote(missing[i])
    if (quote) results[quote.symbol] = quote
    if (i < missing.length - 1) await new Promise(r => setTimeout(r, 400))
  }

  return results
}

// ─── Historical prices (NSE doesn't provide this free) ────────
// Falls back to Yahoo Finance for historical OHLCV data
export { fetchHistoricalPrices } from './yahooFinance.js'

// ─── Format helpers ───────────────────────────────────────────
export function formatINRNSE(value) {
  if (value == null) return '—'
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)}L`
  return `${sign}₹${abs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
