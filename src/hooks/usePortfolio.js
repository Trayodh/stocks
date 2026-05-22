import { useState, useEffect, useCallback } from "react";

const STORAGE_KEY = "nsm_portfolio_v1";

export function usePortfolio() {
  const [holdings, setHoldings] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Persist to localStorage whenever holdings change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(holdings));
    } catch (e) {
      console.warn("Failed to save portfolio:", e);
    }
  }, [holdings]);

  const addHolding = useCallback((holding) => {
    const id = Date.now().toString();
    setHoldings(prev => [...prev, { ...holding, id }]);
  }, []);

  const updateHolding = useCallback((id, updates) => {
    setHoldings(prev => prev.map(h => h.id === id ? { ...h, ...updates } : h));
  }, []);

  const removeHolding = useCallback((id) => {
    setHoldings(prev => prev.filter(h => h.id !== id));
  }, []);

  const getPortfolioStats = useCallback((stockQuotes) => {
    let totalInvested = 0;
    let totalCurrent = 0;

    const enriched = holdings.map(h => {
      const quote = stockQuotes[h.symbol];
      const currentPrice = quote?.price ?? h.avgPrice;
      const invested = h.qty * h.avgPrice;
      const current = h.qty * currentPrice;
      const pnl = current - invested;
      const pnlPercent = invested > 0 ? ((pnl / invested) * 100) : 0;

      totalInvested += invested;
      totalCurrent += current;

      return {
        ...h,
        currentPrice,
        change: quote?.change ?? 0,
        changePercent: quote?.changePercent ?? 0,
        invested,
        current,
        pnl,
        pnlPercent,
      };
    });

    const totalPnl = totalCurrent - totalInvested;
    const totalPnlPercent = totalInvested > 0 ? ((totalPnl / totalInvested) * 100) : 0;

    return { enriched, totalInvested, totalCurrent, totalPnl, totalPnlPercent };
  }, [holdings]);

  return { holdings, addHolding, updateHolding, removeHolding, getPortfolioStats };
}
