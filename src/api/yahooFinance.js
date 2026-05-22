// Yahoo Finance API — routes through local Vite proxy (/yf-api)
// to avoid CORS and external proxy slowness.
const YF_LOCAL = '/yf-api'   // Vite dev server proxy (fastest)
const YF_BASE  = 'https://query1.finance.yahoo.com'
const YF_BASE2 = 'https://query2.finance.yahoo.com'

// Session cache — avoid duplicate network calls
const _cache = new Map()

async function fetchWithTimeout(url, timeoutMs = 6000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: controller.signal })
    clearTimeout(timer)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } catch (e) {
    clearTimeout(timer)
    throw e
  }
}

async function fetchWithFallback(path, validator = d => d?.chart?.result?.[0] || d?.quoteResponse?.result) {
  if (_cache.has(path)) return _cache.get(path)

  // Try local proxy first (fastest — no CORS, no external round-trip)
  const urls = [
    `${YF_LOCAL}${path}`,            // localhost Vite proxy
    `${YF_BASE}${path}`,             // direct (may fail due to CORS)
    `${YF_BASE2}${path}`,            // direct fallback
    `https://corsproxy.io/?url=${encodeURIComponent(YF_BASE + path)}`, // last resort
  ]

  for (const url of urls) {
    try {
      const data = await fetchWithTimeout(url, 6000)
      if (validator(data)) { _cache.set(path, data); return data }
    } catch { /* try next */ }
  }
  return null
}

// ─── Batch Quote Fetch (1 request for up to 50 symbols) ───────
// Uses Yahoo Finance v7/finance/quote which supports comma-separated symbols
export async function fetchBatchQuotes(symbols) {
  const results = {};
  const CHUNK = 40; // max symbols per request

  for (let i = 0; i < symbols.length; i += CHUNK) {
    const chunk  = symbols.slice(i, i + CHUNK);
    const joined = chunk.join(",");
    const path   = `/v7/finance/quote?symbols=${encodeURIComponent(joined)}&fields=regularMarketPrice,regularMarketChange,regularMarketChangePercent,regularMarketVolume,regularMarketDayHigh,regularMarketDayLow,regularMarketOpen,previousClose,marketCap`;

    const urls = [
      `${YF_BASE}${path}`,
      `${YF_BASE2}${path}`,
      `https://corsproxy.io/?url=${encodeURIComponent(YF_BASE + path)}`,
    ];

    let fetched = false;
    for (const url of urls) {
      try {
        const data = await fetchWithTimeout(url, 8000);
        const quotes = data?.quoteResponse?.result ?? [];
        quotes.forEach(q => {
          results[q.symbol] = {
            symbol:        q.symbol,
            price:         q.regularMarketPrice         ?? null,
            change:        q.regularMarketChange        ?? null,
            changePercent: q.regularMarketChangePercent ?? null,
            volume:        q.regularMarketVolume        ?? 0,
            high:          q.regularMarketDayHigh       ?? q.regularMarketPrice,
            low:           q.regularMarketDayLow        ?? q.regularMarketPrice,
            open:          q.regularMarketOpen          ?? q.regularMarketPrice,
            prevClose:     q.regularMarketPreviousClose ?? q.previousClose,
            marketCap:     q.marketCap                  ?? null,
          };
        });
        fetched = true;
        break;
      } catch { /* try next proxy */ }
    }
    if (!fetched) {
      // fallback: individual fetches for this chunk
      await Promise.allSettled(chunk.map(async sym => {
        const q = await fetchQuote(sym);
        if (q) results[sym] = q;
      }));
    }
  }
  return results;
}

// ─── Quote (1d) ───────────────────────────────────────────────
export async function fetchQuote(symbol) {
  const path = `/v8/finance/chart/${symbol}?interval=1d&range=1d`;
  try {
    const data = await fetchWithFallback(path);
    const result = data?.chart?.result?.[0];
    if (!result) return null;

    const meta = result.meta;
    const price = meta.regularMarketPrice ?? meta.previousClose;
    const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? price;
    const change = price - prevClose;
    const changePercent = prevClose ? (change / prevClose) * 100 : 0;

    return {
      symbol,
      price:         parseFloat(price.toFixed(2)),
      change:        parseFloat(change.toFixed(2)),
      changePercent: parseFloat(changePercent.toFixed(2)),
      volume:        meta.regularMarketVolume ?? 0,
      high:          meta.regularMarketDayHigh ?? price,
      low:           meta.regularMarketDayLow ?? price,
      open:          meta.regularMarketOpen ?? price,
      prevClose:     parseFloat(prevClose.toFixed(2)),
      marketCap:     meta.marketCap ?? null,
      currency:      meta.currency ?? "INR",
      timestamps:    result.timestamp ?? [],
      closes:        result.indicators?.quote?.[0]?.close ?? [],
    };
  } catch {
    return null;
  }
}

export async function fetchMultipleQuotes(symbols) {
  const results = {};
  const settled = await Promise.allSettled(symbols.map(s => fetchQuote(s)));
  settled.forEach((r, i) => {
    if (r.status === "fulfilled" && r.value) results[symbols[i]] = r.value;
  });
  return results;
}

export async function fetchIndices() {
  const symbols = ["^NSEI", "^BSESN", "^NSEBANK"];
  const results = await Promise.allSettled(symbols.map(fetchQuote));
  return results.map((r, i) => ({
    symbol: symbols[i],
    ...(r.status === "fulfilled" ? r.value : { price: null, change: null, changePercent: null }),
  }));
}

// ─── Historical OHLCV ─────────────────────────────────────────
// Fetches 6-month daily bars. Reuses cached data if already fetched.
export async function fetchHistoricalPrices(symbol, range = "6mo") {
  const path = `/v8/finance/chart/${symbol}?interval=1d&range=${range}`;
  try {
    const data = await fetchWithFallback(path);
    const result = data?.chart?.result?.[0];
    if (!result) return null;

    const timestamps = result.timestamp ?? [];
    const q          = result.indicators?.quote?.[0] ?? {};

    const valid = timestamps.map((t, i) => ({
      t,
      c: q.close?.[i],
      o: q.open?.[i],
      h: q.high?.[i],
      l: q.low?.[i],
      v: q.volume?.[i],
    })).filter(d => d.c != null && d.h != null && d.l != null);

    if (valid.length < 20) return null;

    return {
      dates:      valid.map(d => new Date(d.t * 1000).toISOString().slice(0, 10)),
      timestamps: valid.map(d => d.t),
      closes:     valid.map(d => d.c),
      opens:      valid.map(d => d.o),
      highs:      valid.map(d => d.h),
      lows:       valid.map(d => d.l),
      volumes:    valid.map(d => d.v),
    };
  } catch {
    return null;
  }
}

// ─── Combo fetch (quote + history in ONE request) ──────────────
// Yahoo Finance returns 6-month data including today's quote.
// Use this in Analysis to cut round-trips in half.
export async function fetchQuoteAndHistory(symbol) {
  const path = `/v8/finance/chart/${symbol}?interval=1d&range=6mo`;
  try {
    const data = await fetchWithFallback(path);
    const result = data?.chart?.result?.[0];
    if (!result) return { quote: null, ohlcv: null };

    const meta       = result.meta;
    const price      = meta.regularMarketPrice ?? meta.previousClose;
    const prevClose  = meta.chartPreviousClose ?? meta.previousClose ?? price;
    const change     = price - prevClose;
    const changePercent = prevClose ? (change / prevClose) * 100 : 0;
    const timestamps = result.timestamp ?? [];
    const q          = result.indicators?.quote?.[0] ?? {};

    const quote = {
      symbol,
      price:         parseFloat(price.toFixed(2)),
      change:        parseFloat(change.toFixed(2)),
      changePercent: parseFloat(changePercent.toFixed(2)),
      volume:        meta.regularMarketVolume ?? 0,
      high:          meta.regularMarketDayHigh ?? price,
      low:           meta.regularMarketDayLow ?? price,
      open:          meta.regularMarketOpen ?? price,
      prevClose:     parseFloat(prevClose.toFixed(2)),
      marketCap:     meta.marketCap ?? null,
      currency:      meta.currency ?? "INR",
      closes:        q.close ?? [],
    };

    const valid = timestamps.map((t, i) => ({
      t, c: q.close?.[i], o: q.open?.[i], h: q.high?.[i], l: q.low?.[i], v: q.volume?.[i],
    })).filter(d => d.c != null && d.h != null && d.l != null);

    const ohlcv = valid.length >= 20 ? {
      dates:      valid.map(d => new Date(d.t * 1000).toISOString().slice(0, 10)),
      timestamps: valid.map(d => d.t),
      closes:     valid.map(d => d.c),
      opens:      valid.map(d => d.o),
      highs:      valid.map(d => d.h),
      lows:       valid.map(d => d.l),
      volumes:    valid.map(d => d.v),
    } : null;

    return { quote, ohlcv };
  } catch {
    return { quote: null, ohlcv: null };
  }
}

export function generateMockSparkline(basePrice, points = 12) {
  const data = [];
  let price = basePrice;
  for (let i = 0; i < points; i++) {
    price = price * (1 + (Math.random() - 0.495) * 0.015);
    data.push(parseFloat(price.toFixed(2)));
  }
  return data;
}

export function formatINR(value) {
  if (value == null) return "—";
  if (value >= 1e7) return `₹${(value / 1e7).toFixed(2)}Cr`;
  if (value >= 1e5) return `₹${(value / 1e5).toFixed(2)}L`;
  return `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatVolume(vol) {
  if (!vol) return "—";
  if (vol >= 1e7) return `${(vol / 1e7).toFixed(2)}Cr`;
  if (vol >= 1e5) return `${(vol / 1e5).toFixed(2)}L`;
  if (vol >= 1e3) return `${(vol / 1e3).toFixed(1)}K`;
  return vol.toString();
}
