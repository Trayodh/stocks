// ─── Price Prediction Engine ─────────────────────────────────
// Uses linear regression + historical volatility to project
// prices forward with expanding confidence bands.
// No external deps — pure JS math.

// ── Linear Regression ────────────────────────────────────────
function linearRegression(y) {
  const n = y.length;
  let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i; sumY += y[i];
    sumXY += i * y[i]; sumXX += i * i;
  }
  const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

// ── Support & Resistance ─────────────────────────────────────
export function computeKeyLevels(highs, lows, closes) {
  const n = closes.length;
  if (n < 10) return { support: null, resistance: null, pivotLevels: [] };

  const recent = closes.slice(-20);
  const recentHighs = highs.slice(-20);
  const recentLows = lows.slice(-20);

  const support    = Math.min(...recentLows);
  const resistance = Math.max(...recentHighs);

  // Classic pivot points from last 5 days
  const pivotLevels = [];
  for (let i = n - 5; i < n - 1; i++) {
    if (highs[i] > highs[i - 1] && highs[i] > highs[i + 1]) {
      pivotLevels.push({ type: "resistance", price: highs[i] });
    }
    if (lows[i] < lows[i - 1] && lows[i] < lows[i + 1]) {
      pivotLevels.push({ type: "support", price: lows[i] });
    }
  }

  return {
    support: parseFloat(support.toFixed(2)),
    resistance: parseFloat(resistance.toFixed(2)),
    pivotLevels: pivotLevels.slice(-4),
  };
}

// ── Main Projection ───────────────────────────────────────────
export function projectPrices(ohlcv, forwardDays = 30) {
  const { closes, highs, lows } = ohlcv;
  const n = closes.length;
  if (n < 20) return null;

  const lookback = Math.min(30, n);
  const slice = closes.slice(-lookback);

  // Fit trend line
  const { slope, intercept } = linearRegression(slice);

  // Residuals → standard error of regression
  const residuals = slice.map((c, i) => c - (intercept + slope * i));
  const meanResid = residuals.reduce((s, r) => s + r, 0) / residuals.length;
  const stdDev = Math.sqrt(
    residuals.reduce((s, r) => s + Math.pow(r - meanResid, 2), 0) / residuals.length
  );

  // Log returns → daily volatility (Parkinson estimator is more accurate)
  const logReturns = [];
  for (let i = 1; i < slice.length; i++) {
    if (slice[i] > 0 && slice[i - 1] > 0) {
      logReturns.push(Math.log(slice[i] / slice[i - 1]));
    }
  }
  const meanReturn  = logReturns.reduce((s, r) => s + r, 0) / logReturns.length;
  const dailyVol    = Math.sqrt(
    logReturns.reduce((s, r) => s + Math.pow(r - meanReturn, 2), 0) / logReturns.length
  );
  const annualizedVol = dailyVol * Math.sqrt(252);

  const lastPrice = slice[slice.length - 1];

  // Project forward N days
  const projected = [];
  for (let d = 1; d <= forwardDays; d++) {
    const x     = lookback - 1 + d;
    const base  = intercept + slope * x;

    // Confidence band widens over time (√t)
    const sigma = stdDev * Math.sqrt(d / 10);

    projected.push({

      day:    d,
      base:   parseFloat(Math.max(base, 1).toFixed(2)),
      upper1: parseFloat(Math.max(base + sigma, 1).toFixed(2)),
      lower1: parseFloat(Math.max(base - sigma, 1).toFixed(2)),
      upper2: parseFloat(Math.max(base + 2 * sigma, 1).toFixed(2)),
      lower2: parseFloat(Math.max(base - 2 * sigma, 1).toFixed(2)),
    });
  }

  const target30 = projected[forwardDays - 1];

  // Scenario prices using log-normal distribution (use full forward period)
  const drift     = meanReturn * forwardDays;
  const vol_t     = dailyVol * Math.sqrt(forwardDays);
  const bullPrice = parseFloat((lastPrice * Math.exp(drift + 1.5 * vol_t)).toFixed(2));
  const basePrice = target30?.base ?? lastPrice;
  const bearPrice = parseFloat((lastPrice * Math.exp(drift - 1.5 * vol_t)).toFixed(2));


  // Trend classification
  const dailyTrendPct = (slope / lastPrice) * 100;
  let trend = "sideways";
  if (dailyTrendPct > 0.05) trend = "uptrend";
  else if (dailyTrendPct < -0.05) trend = "downtrend";

  // Expected range 30 days
  const expectedHigh = parseFloat((lastPrice * Math.exp(drift + vol_t)).toFixed(2));
  const expectedLow  = parseFloat((lastPrice * Math.exp(drift - vol_t)).toFixed(2));

  // Directional probability (simple drift estimate)
  // P(price > current) using drift / vol
  const zScore = drift / (vol_t || 0.001);
  const bullProb = Math.min(95, Math.max(5, Math.round(50 + zScore * 15)));

  const keyLevels = computeKeyLevels(highs, lows, closes);

  return {
    historicalSlice: slice,
    projected,
    lastPrice,
    trend,
    dailyTrendPct:   parseFloat(dailyTrendPct.toFixed(4)),
    dailyVol:        parseFloat((dailyVol * 100).toFixed(2)),
    annualizedVol:   parseFloat((annualizedVol * 100).toFixed(1)),
    scenarios: {
      bull: bullPrice,
      base: parseFloat(basePrice.toFixed(2)),
      bear: bearPrice,
    },
    expectedHigh,
    expectedLow,
    bullProb,
    bearProb: 100 - bullProb,
    keyLevels,
    forwardDays,
  };
}

// ── Readable summary text ─────────────────────────────────────
export function predictionSummary(pred) {
  if (!pred) return "";
  const { trend, bullProb, scenarios, annualizedVol, expectedHigh, expectedLow, lastPrice } = pred;
  const trendStr = trend === "uptrend" ? "in an uptrend" : trend === "downtrend" ? "in a downtrend" : "trading sideways";
  const upside   = (((scenarios.bull - lastPrice) / lastPrice) * 100).toFixed(1);
  const downside = (((scenarios.bear - lastPrice) / lastPrice) * 100).toFixed(1);
  return `Price is ${trendStr} with ${annualizedVol}% annualised volatility. 30-day bull target ₹${scenarios.bull.toLocaleString("en-IN")} (+${upside}%), bear case ₹${scenarios.bear.toLocaleString("en-IN")} (${downside}%). ${bullProb}% probability of upward move based on trend.`;
}
