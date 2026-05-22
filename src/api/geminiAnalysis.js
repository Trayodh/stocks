const GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent";

function buildPrompt(stocks) {
  const portfolioTotal = stocks.reduce((s, st) => s + (st.currentValue ?? 0), 0);
  const sectorBreakdown = {};
  stocks.forEach(st => {
    sectorBreakdown[st.sector] = (sectorBreakdown[st.sector] || 0) + (st.currentValue ?? 0);
  });

  const holdingsList = stocks.map(st => {
    const tech = st.technicals ?? {};
    const fund = st.fundamentals ?? {};
    return `
### ${st.symbol.replace(".NS", "")} — ${st.name}
- Sector: ${st.sector || "N/A"} | Market Cap: ${fund.marketCap || "N/A"}
- Holdings: ${st.qty} shares @ avg ₹${st.avgPrice} | Current: ₹${st.currentPrice?.toFixed(2) ?? "N/A"}
- P&L: ${st.pnlPercent?.toFixed(2) ?? "N/A"}% (₹${st.pnl?.toFixed(0) ?? "N/A"}) | Days held: ${st.daysHeld ?? "N/A"}
- Current Value: ₹${st.currentValue?.toFixed(0) ?? "N/A"} (${portfolioTotal > 0 ? ((st.currentValue / portfolioTotal) * 100).toFixed(1) : 0}% of portfolio)

**Technicals:**
- RSI(14): ${tech.rsi?.toFixed(1) ?? "N/A"} | MACD: ${tech.macd?.macdLine?.toFixed(2) ?? "N/A"} | MACD Signal: ${tech.macd?.signalLine?.toFixed(2) ?? "N/A"}
- SMA20: ₹${tech.sma20?.toFixed(0) ?? "N/A"} | SMA50: ₹${tech.sma50?.toFixed(0) ?? "N/A"} | SMA200: ₹${tech.sma200?.toFixed(0) ?? "N/A"}
- Bollinger %B: ${tech.bollinger?.pct != null ? (tech.bollinger.pct * 100).toFixed(0) + "%" : "N/A"} | ATR: ₹${tech.atr?.toFixed(1) ?? "N/A"}
- Supertrend: ${tech.supertrend?.isBullish != null ? (tech.supertrend.isBullish ? "BULLISH ₹" + tech.supertrend.value : "BEARISH ₹" + tech.supertrend.value) : "N/A"}${tech.supertrend?.changedRecently ? " (FRESH CROSSOVER)" : ""}
- 30d Price Change: ${tech.priceChange30d ?? "N/A"}% | Trend signal: ${st.ruleSignal ?? "N/A"}

**Fundamentals:**
- P/E: ${fund.pe ?? "N/A"} | EPS: ₹${fund.eps ?? "N/A"} | Div Yield: ${fund.dividendYield ?? "N/A"}%
- 52W High: ₹${fund.high52w?.toLocaleString("en-IN") ?? "N/A"} | 52W Low: ₹${fund.low52w?.toLocaleString("en-IN") ?? "N/A"}
`;
  }).join("\n---\n");

  const sectorList = Object.entries(sectorBreakdown)
    .map(([s, v]) => `${s}: ${portfolioTotal > 0 ? ((v / portfolioTotal) * 100).toFixed(1) : 0}%`)
    .join(", ");

  return `You are an expert Indian stock market analyst (NSE/BSE). Analyze the following portfolio and provide actionable, specific advice tailored to the Indian market context.

## PORTFOLIO OVERVIEW
- Total Stocks: ${stocks.length}
- Total Value: ₹${portfolioTotal.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
- Sector Breakdown: ${sectorList}

## INDIVIDUAL STOCK ANALYSIS
${holdingsList}

## YOUR TASK
Return a JSON response (no markdown, no explanation outside JSON) with this exact structure:
{
  "portfolio_summary": {
    "risk_rating": "LOW|MODERATE|HIGH|VERY_HIGH",
    "diversification_score": 1-10,
    "overall_outlook": "BULLISH|NEUTRAL|BEARISH",
    "key_strengths": ["string", "string"],
    "key_risks": ["string", "string"],
    "top_actions": [
      { "action": "string (imperative)", "reason": "string (1-2 sentences)" }
    ],
    "suggested_additions": [
      { "symbol": "NSE_SYMBOL", "reason": "string (1 sentence)" }
    ],
    "summary_paragraph": "3-4 sentence overall portfolio assessment"
  },
  "stock_analysis": {
    "SYMBOL": {
      "signal": "STRONG_BUY|BUY|HOLD|SELL|STRONG_SELL",
      "confidence": "HIGH|MEDIUM|LOW",
      "target_price": number_or_null,
      "stop_loss": number_or_null,
      "reasoning": "2-3 sentence specific analysis",
      "key_catalyst": "string",
      "key_risk": "string",
      "outlook_1m": "1-2 sentence 1-month price outlook with direction and key drivers",
      "outlook_3m": "1-2 sentence 3-month outlook considering fundamentals and sector trends",
      "predicted_range": "₹LOW – ₹HIGH (30-day expected range based on technicals and volatility)"
    }
  }
}

Be specific to the Indian market context — mention SEBI regulations, FII/DII flows, Budget impacts, or sector-specific Indian dynamics where relevant. Suggested additions should only be from major NSE-listed stocks.`;
}

export async function analyzePortfolioWithGemini(stocks, apiKey) {
  if (!apiKey?.trim()) {
    return { error: "no_key", data: null };
  }

  const prompt = buildPrompt(stocks);

  try {
    const res = await fetch(`${GEMINI_API_URL}?key=${apiKey.trim()}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.4,
          topP: 0.9,
          maxOutputTokens: 4096,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(60000),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      if (res.status === 400) return { error: "invalid_key", data: null };
      if (res.status === 429) return { error: "rate_limit", data: null };
      return { error: err?.error?.message ?? "api_error", data: null };
    }

    const json = await res.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";

    // Parse JSON from response
    const parsed = extractJSON(text);
    if (!parsed) return { error: "parse_error", data: null };

    return { error: null, data: parsed };
  } catch (e) {
    if (e.name === "AbortError" || e.name === "TimeoutError") return { error: "timeout", data: null };
    return { error: e.message, data: null };
  }
}

function extractJSON(text) {
  try {
    // Direct parse
    return JSON.parse(text);
  } catch {
    // Try to extract JSON block
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      try { return JSON.parse(match[0]); } catch { return null; }
    }
    return null;
  }
}

// ─── Error messages for display ─────────────────────────────
export const GEMINI_ERROR_MESSAGES = {
  no_key: "No API key provided. Showing rule-based analysis only.",
  invalid_key: "Invalid Gemini API key. Check your key at aistudio.google.com.",
  rate_limit: "Gemini API rate limit hit. Try again in a minute.",
  timeout: "Gemini request timed out. Showing rule-based analysis.",
  parse_error: "Couldn't parse AI response. Showing rule-based analysis.",
  api_error: "Gemini API error. Showing rule-based analysis.",
};
