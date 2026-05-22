import { useState, useEffect, useCallback, useRef } from "react";
import { fetchNSEIndices, fetchNIFTY50Quotes, fetchNSEMovers, fetchNSEMarketStatus } from "../api/nseIndia";
import { fetchIndices, fetchMultipleQuotes, generateMockSparkline } from "../api/yahooFinance";
import { NSE_STOCKS } from "../data/stocks";

const REFRESH_INTERVAL = 30000; // 30s

export function useMarketData() {
  const [indices, setIndices]       = useState([]);
  const [stockQuotes, setStockQuotes] = useState({});
  const [topGainers, setTopGainers] = useState([]);
  const [topLosers, setTopLosers]   = useState([]);
  const [loading, setLoading]       = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [error, setError]           = useState(null);
  const [dataSource, setDataSource] = useState("Yahoo Finance");
  const timerRef = useRef(null);

  const loadData = useCallback(async () => {
    try {
      setError(null);

      // ── Try NSE India first ──────────────────────────────────
      let nseSuccess = false;

      // 1. Indices
      const nseIdx = await fetchNSEIndices();
      if (nseIdx && nseIdx.length > 0) {
        setIndices(nseIdx);
        nseSuccess = true;
      }

      // 2. NIFTY 50 live quotes (NSE)
      const nseQuotes = await fetchNIFTY50Quotes();
      if (nseQuotes && nseQuotes.length > 0) {
        // Merge with static fundamentals from our stock list
        const enriched = {};
        nseQuotes.forEach(q => {
          const staticStock = NSE_STOCKS.find(s => s.symbol === q.symbol) ?? {};
          enriched[q.symbol] = {
            ...staticStock,
            ...q,
            // Prefer NSE 52W data; fall back to static
            high52w: q.high52w ?? staticStock.high52w,
            low52w:  q.low52w  ?? staticStock.low52w,
            pe:      q.pe      ?? staticStock.pe,
            sparkline: generateMockSparkline(q.price ?? staticStock.high52w * 0.85),
          };
        });

        // For stocks not in NIFTY 50, add with mock prices
        NSE_STOCKS.forEach(stock => {
          if (!enriched[stock.symbol]) {
            const mockPrice = stock.high52w * (0.75 + Math.random() * 0.2);
            enriched[stock.symbol] = {
              ...stock,
              price: parseFloat(mockPrice.toFixed(2)),
              change: parseFloat((mockPrice * (Math.random() - 0.48) * 0.03).toFixed(2)),
              changePercent: parseFloat(((Math.random() - 0.48) * 3).toFixed(2)),
              volume: Math.floor(Math.random() * 2000000) + 50000,
              sparkline: generateMockSparkline(mockPrice),
            };
          }
        });

        setStockQuotes(enriched);
        nseSuccess = true;
      }

      // 3. Gainers / Losers from NSE
      const [nseGainers, nseLosers] = await Promise.all([
        fetchNSEMovers("gainers"),
        fetchNSEMovers("losers"),
      ]);

      if (nseGainers?.length > 0) {
        // Enrich with static data
        const enrichGainers = nseGainers.map(g => ({
          ...(NSE_STOCKS.find(s => s.symbol === g.symbol) ?? {}),
          ...g,
          sparkline: generateMockSparkline(g.price ?? 1000),
        }));
        setTopGainers(enrichGainers);
      }

      if (nseLosers?.length > 0) {
        const enrichLosers = nseLosers.map(l => ({
          ...(NSE_STOCKS.find(s => s.symbol === l.symbol) ?? {}),
          ...l,
          sparkline: generateMockSparkline(l.price ?? 1000),
        }));
        setTopLosers(enrichLosers);
      }

      if (nseSuccess) {
        setDataSource("NSE India");
        setLastUpdated(new Date());
        setLoading(false);
        return;
      }

      // ── Fallback: Yahoo Finance ──────────────────────────────
      console.log("[Market] NSE failed, falling back to Yahoo Finance");
      setDataSource("Yahoo Finance (fallback)");

      const [yahooIdx] = await Promise.all([fetchIndices()]);
      setIndices(yahooIdx);

      const symbols = NSE_STOCKS.slice(0, 30).map(s => s.symbol);
      const yahooQuotes = await fetchMultipleQuotes(symbols);

      const enriched = {};
      NSE_STOCKS.forEach(stock => {
        const q = yahooQuotes[stock.symbol];
        if (q) {
          enriched[stock.symbol] = {
            ...stock,
            ...q,
            sparkline: q.closes?.filter(Boolean).length > 3
              ? q.closes.filter(Boolean)
              : generateMockSparkline(q.price ?? stock.high52w * 0.85),
          };
        } else {
          const mockPrice = stock.high52w * (0.75 + Math.random() * 0.2);
          const mockChange = (Math.random() - 0.48) * 3;
          enriched[stock.symbol] = {
            ...stock,
            price: parseFloat(mockPrice.toFixed(2)),
            change: parseFloat((mockPrice * mockChange / 100).toFixed(2)),
            changePercent: parseFloat(mockChange.toFixed(2)),
            volume: Math.floor(Math.random() * 5000000) + 100000,
            sparkline: generateMockSparkline(mockPrice),
          };
        }
      });

      setStockQuotes(enriched);

      // Compute gainers/losers from Yahoo data
      const allStocks = Object.values(enriched);
      setTopGainers(
        allStocks.filter(s => s.changePercent > 0)
          .sort((a, b) => b.changePercent - a.changePercent).slice(0, 5)
      );
      setTopLosers(
        allStocks.filter(s => s.changePercent < 0)
          .sort((a, b) => a.changePercent - b.changePercent).slice(0, 5)
      );

      setLastUpdated(new Date());
      setLoading(false);

    } catch (err) {
      setError("Failed to load market data. Showing simulated prices.");
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    timerRef.current = setInterval(loadData, REFRESH_INTERVAL);
    return () => clearInterval(timerRef.current);
  }, [loadData]);

  return {
    indices,
    stockQuotes,
    topGainers,
    topLosers,
    loading,
    lastUpdated,
    error,
    dataSource,
    refresh: loadData,
  };
}
