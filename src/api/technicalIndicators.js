// ─── Technical Indicator Engine ─────────────────────────────
// Pure JS functions — no external dependencies

export function computeSMA(prices, period) {
  const result = [];
  for (let i = 0; i < prices.length; i++) {
    if (i < period - 1) { result.push(null); continue; }
    const slice = prices.slice(i - period + 1, i + 1);
    result.push(slice.reduce((a, b) => a + b, 0) / period);
  }
  return result;
}

export function computeEMA(prices, period) {
  const k = 2 / (period + 1);
  const result = [];
  let ema = null;
  for (let i = 0; i < prices.length; i++) {
    if (prices[i] == null) { result.push(null); continue; }
    if (ema === null) {
      // Seed with SMA of first `period` values
      if (i < period - 1) { result.push(null); continue; }
      const seed = prices.slice(0, period);
      ema = seed.reduce((a, b) => a + b, 0) / period;
    } else {
      ema = prices[i] * k + ema * (1 - k);
    }
    result.push(parseFloat(ema.toFixed(4)));
  }
  return result;
}

export function computeRSI(prices, period = 14) {
  if (prices.length < period + 1) return { rsi: null, values: [] };
  const gains = [], losses = [];
  for (let i = 1; i < prices.length; i++) {
    const diff = prices[i] - prices[i - 1];
    gains.push(diff > 0 ? diff : 0);
    losses.push(diff < 0 ? Math.abs(diff) : 0);
  }

  let avgGain = gains.slice(0, period).reduce((a, b) => a + b, 0) / period;
  let avgLoss = losses.slice(0, period).reduce((a, b) => a + b, 0) / period;
  const rsiValues = [];

  for (let i = period; i < gains.length; i++) {
    avgGain = (avgGain * (period - 1) + gains[i]) / period;
    avgLoss = (avgLoss * (period - 1) + losses[i]) / period;
    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    rsiValues.push(parseFloat((100 - 100 / (1 + rs)).toFixed(2)));
  }

  return {
    rsi: rsiValues[rsiValues.length - 1] ?? null,
    values: rsiValues,
  };
}

export function computeMACD(prices, fast = 12, slow = 26, signal = 9) {
  const emaFast = computeEMA(prices, fast);
  const emaSlow = computeEMA(prices, slow);

  const macdLine = prices.map((_, i) => {
    if (emaFast[i] == null || emaSlow[i] == null) return null;
    return parseFloat((emaFast[i] - emaSlow[i]).toFixed(4));
  });

  const validMacd = macdLine.filter(v => v != null);
  const signalLine = computeEMA(validMacd, signal);

  // Rebuild full-length signal with nulls
  const fullSignal = [];
  let sigIdx = 0;
  for (let i = 0; i < macdLine.length; i++) {
    if (macdLine[i] == null) { fullSignal.push(null); continue; }
    fullSignal.push(signalLine[sigIdx++] ?? null);
  }

  const histogram = macdLine.map((m, i) =>
    m != null && fullSignal[i] != null ? parseFloat((m - fullSignal[i]).toFixed(4)) : null
  );

  const lastIdx = macdLine.length - 1;
  return {
    macdLine: macdLine[lastIdx],
    signalLine: fullSignal[lastIdx],
    histogram: histogram[lastIdx],
    histogramSeries: histogram.filter(v => v != null).slice(-20),
    isBullish: histogram[lastIdx] != null && histogram[lastIdx] > 0,
    crossover: detectMACDCrossover(macdLine, fullSignal),
  };
}

function detectMACDCrossover(macd, signal) {
  const n = macd.length;
  for (let i = n - 1; i >= Math.max(n - 5, 1); i--) {
    if (macd[i] == null || signal[i] == null || macd[i-1] == null || signal[i-1] == null) continue;
    if (macd[i-1] < signal[i-1] && macd[i] >= signal[i]) return "bullish_crossover";
    if (macd[i-1] > signal[i-1] && macd[i] <= signal[i]) return "bearish_crossover";
  }
  return "none";
}

export function computeBollingerBands(prices, period = 20, stdDevMult = 2) {
  const sma = computeSMA(prices, period);
  const result = [];
  for (let i = 0; i < prices.length; i++) {
    if (sma[i] == null) { result.push({ upper: null, middle: null, lower: null, pct: null }); continue; }
    const slice = prices.slice(i - period + 1, i + 1);
    const mean = sma[i];
    const variance = slice.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / period;
    const std = Math.sqrt(variance);
    const upper = mean + stdDevMult * std;
    const lower = mean - stdDevMult * std;
    const pct = upper !== lower ? (prices[i] - lower) / (upper - lower) : 0.5;
    result.push({
      upper: parseFloat(upper.toFixed(2)),
      middle: parseFloat(mean.toFixed(2)),
      lower: parseFloat(lower.toFixed(2)),
      pct: parseFloat(pct.toFixed(4)),
    });
  }
  const last = result[result.length - 1];
  return { ...last, series: result.slice(-20) };
}

export function computeATR(highs, lows, closes, period = 14) {
  if (highs.length < 2) return null;
  const trs = [];
  for (let i = 1; i < highs.length; i++) {
    const hl = highs[i] - lows[i];
    const hc = Math.abs(highs[i] - closes[i - 1]);
    const lc = Math.abs(lows[i] - closes[i - 1]);
    trs.push(Math.max(hl, hc, lc));
  }
  if (trs.length < period) return trs[trs.length - 1] ?? null;
  const smaArr = computeSMA(trs, period);
  return parseFloat((smaArr[smaArr.length - 1] ?? trs[trs.length - 1]).toFixed(2));
}

// ATR as a full series (used by Supertrend)
export function computeATRSeries(highs, lows, closes, period = 10) {
  const trs = [null]; // index 0 has no previous close
  for (let i = 1; i < highs.length; i++) {
    const hl = highs[i] - lows[i];
    const hc = Math.abs(highs[i] - closes[i - 1]);
    const lc = Math.abs(lows[i] - closes[i - 1]);
    trs.push(Math.max(hl, hc, lc));
  }
  // RMA (Wilder's smoothing) — same as TradingView
  const atr = new Array(highs.length).fill(null);
  let sum = 0, count = 0;
  for (let i = 1; i <= period && i < trs.length; i++) {
    sum += trs[i]; count++;
  }
  if (count < period) return atr;
  atr[period] = sum / period;
  for (let i = period + 1; i < trs.length; i++) {
    atr[i] = (atr[i - 1] * (period - 1) + trs[i]) / period;
  }
  return atr;
}

// ─── Supertrend ───────────────────────────────────────────────
// Parameters match TradingView defaults: period=10, multiplier=3
export function computeSupertrend(highs, lows, closes, period = 10, multiplier = 3) {
  const n = closes.length;
  if (n < period + 2) return { direction: null, value: null, isBullish: null, changedRecently: false, series: [] };

  const atr = computeATRSeries(highs, lows, closes, period);

  const upperBand = new Array(n).fill(null);
  const lowerBand = new Array(n).fill(null);
  const supertrend = new Array(n).fill(null); // actual line value
  const direction  = new Array(n).fill(null); // 1=bullish, -1=bearish

  for (let i = period; i < n; i++) {
    if (atr[i] == null) continue;
    const hl2 = (highs[i] + lows[i]) / 2;
    const basicUpper = hl2 + multiplier * atr[i];
    const basicLower = hl2 - multiplier * atr[i];

    // Final Upper Band
    const prevUpper = upperBand[i - 1] ?? basicUpper;
    upperBand[i] = (basicUpper < prevUpper || closes[i - 1] > prevUpper)
      ? basicUpper : prevUpper;

    // Final Lower Band
    const prevLower = lowerBand[i - 1] ?? basicLower;
    lowerBand[i] = (basicLower > prevLower || closes[i - 1] < prevLower)
      ? basicLower : prevLower;

    // Direction
    const prevDir = direction[i - 1] ?? 1;
    if (prevDir === -1 && closes[i] > upperBand[i])      direction[i] = 1;  // flip bullish
    else if (prevDir === 1 && closes[i] < lowerBand[i]) direction[i] = -1; // flip bearish
    else                                                  direction[i] = prevDir;

    supertrend[i] = direction[i] === 1 ? lowerBand[i] : upperBand[i];
  }

  const lastDir = direction[n - 1];
  const lastVal = supertrend[n - 1];

  // Detect recent direction change (within last 3 candles)
  let changedRecently = false;
  for (let i = n - 1; i >= Math.max(n - 4, 1); i--) {
    if (direction[i] != null && direction[i - 1] != null && direction[i] !== direction[i - 1]) {
      changedRecently = true;
      break;
    }
  }

  // Build compact series for chart display (last 60 candles)
  const series = [];
  for (let i = Math.max(0, n - 60); i < n; i++) {
    if (supertrend[i] != null) {
      series.push({ value: parseFloat(supertrend[i].toFixed(2)), dir: direction[i] });
    }
  }

  return {
    direction: lastDir,        // 1 = bullish, -1 = bearish
    isBullish: lastDir === 1,
    value: lastVal != null ? parseFloat(lastVal.toFixed(2)) : null,
    changedRecently,
    period,
    multiplier,
    series,
  };
}

// ─── Signal Interpretation ───────────────────────────────────
export function interpretSignals({ rsi, macd, supertrend, sma20, sma50, sma200, bollinger, atr, currentPrice, stock }) {
  let score = 0; // -5 to +5 → maps to STRONG_SELL to STRONG_BUY
  const reasons = [];

  // Supertrend — highest weight (+2 / -2 + bonus for fresh flip)
  if (supertrend?.direction != null) {
    if (supertrend.isBullish) {
      score += supertrend.changedRecently ? 3 : 2;
      reasons.push(`Supertrend BULLISH${supertrend.changedRecently ? " ← fresh crossover!" : ""} (support ₹${supertrend.value})`);
    } else {
      score -= supertrend.changedRecently ? 3 : 2;
      reasons.push(`Supertrend BEARISH${supertrend.changedRecently ? " ← fresh crossover!" : ""} (resistance ₹${supertrend.value})`);
    }
  }

  // RSI
  if (rsi != null) {
    if (rsi < 30) { score += 2; reasons.push(`RSI ${rsi} — oversold (bullish)`); }
    else if (rsi < 45) { score += 1; reasons.push(`RSI ${rsi} — approaching oversold`); }
    else if (rsi > 70) { score -= 2; reasons.push(`RSI ${rsi} — overbought (bearish)`); }
    else if (rsi > 55) { score -= 1; reasons.push(`RSI ${rsi} — elevated`); }
    else reasons.push(`RSI ${rsi} — neutral zone`);
  }

  // MACD
  if (macd.crossover === "bullish_crossover") { score += 2; reasons.push("MACD bullish crossover (recent)"); }
  else if (macd.crossover === "bearish_crossover") { score -= 2; reasons.push("MACD bearish crossover (recent)"); }
  else if (macd.isBullish) { score += 1; reasons.push("MACD above signal line"); }
  else if (macd.macdLine != null) { score -= 1; reasons.push("MACD below signal line"); }

  // Moving Averages — Golden/Death Cross
  if (sma50 && sma200 && currentPrice) {
    if (sma50 > sma200) { score += 1; reasons.push("Golden cross: SMA50 > SMA200"); }
    else { score -= 1; reasons.push("Death cross: SMA50 < SMA200"); }
    if (currentPrice > sma200) reasons.push(`Price above 200-day MA (₹${sma200?.toFixed(0)})`);
    else { score -= 1; reasons.push(`Price below 200-day MA (₹${sma200?.toFixed(0)})`); }
    if (currentPrice > sma50) reasons.push(`Price above 50-day MA (₹${sma50?.toFixed(0)})`);
  }

  // Bollinger Bands
  if (bollinger?.pct != null) {
    if (bollinger.pct < 0.2) { score += 1; reasons.push("Near lower Bollinger Band — potential bounce"); }
    else if (bollinger.pct > 0.8) { score -= 1; reasons.push("Near upper Bollinger Band — potential reversal"); }
  }

  // Fundamental overlay
  if (stock?.pe) {
    if (stock.pe < 15) { score += 1; reasons.push(`Low P/E ${stock.pe} — fundamentally attractive`); }
    else if (stock.pe > 60) { score -= 1; reasons.push(`High P/E ${stock.pe} — valuation stretched`); }
  }
  if (stock?.dividendYield > 3) reasons.push(`Strong dividend yield ${stock.dividendYield}%`);

  // Clamp to range
  score = Math.max(-4, Math.min(4, score));

  const signalMap = {
    [-4]: "STRONG_SELL", [-3]: "STRONG_SELL", [-2]: "SELL",
    [-1]: "HOLD", [0]: "HOLD", [1]: "HOLD",
    [2]: "BUY", [3]: "BUY", [4]: "STRONG_BUY",
  };

  return {
    signal: signalMap[score] ?? "HOLD",
    score,
    reasons,
  };
}

export function computeAllIndicators(ohlcv) {
  if (!ohlcv || ohlcv.closes.length < 30) return null;

  const { closes, highs, lows } = ohlcv;
  const sma20Arr  = computeSMA(closes, 20);
  const sma50Arr  = computeSMA(closes, 50);
  const sma200Arr = computeSMA(closes, 200);
  const { rsi }   = computeRSI(closes, 14);
  const macd      = computeMACD(closes);
  const bollinger = computeBollingerBands(closes, 20);
  const atr       = computeATR(highs, lows, closes, 14);
  const supertrend = computeSupertrend(highs, lows, closes, 10, 3);

  return {
    rsi,
    macd,
    bollinger,
    atr,
    supertrend,
    sma20: sma20Arr[sma20Arr.length - 1],
    sma50: sma50Arr[sma50Arr.length - 1],
    sma200: sma200Arr[sma200Arr.length - 1],
    currentPrice: closes[closes.length - 1],
    priceChange30d: closes.length >= 30
      ? parseFloat((((closes[closes.length - 1] - closes[closes.length - 30]) / closes[closes.length - 30]) * 100).toFixed(2))
      : null,
  };
}
