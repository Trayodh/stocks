import { useEffect, useRef, useId } from "react";

// Load tv.js only once globally
let tvLoaded = false;
let tvLoadCallbacks = [];

function loadTVScript() {
  if (tvLoaded && window.TradingView) return Promise.resolve();
  return new Promise((resolve) => {
    tvLoadCallbacks.push(resolve);
    if (tvLoadCallbacks.length > 1) return; // already loading
    const s = document.createElement("script");
    s.src = "https://s3.tradingview.com/tv.js";
    s.async = true;
    s.onload = () => {
      tvLoaded = true;
      tvLoadCallbacks.forEach(cb => cb());
      tvLoadCallbacks = [];
    };
    s.onerror = () => {
      tvLoadCallbacks.forEach(cb => cb());
      tvLoadCallbacks = [];
    };
    document.head.appendChild(s);
  });
}

export function toNSESymbol(sym) {
  return `NSE:${sym.replace(".NS", "").replace(".BO", "").toUpperCase()}`;
}

// ─── Full Advanced Chart ──────────────────────────────────────
export function TradingViewChart({ symbol, height = 520, interval = "D", studies = true }) {
  const uid = useId().replace(/:/g, "");
  const containerId = `tv_adv_${uid}`;
  const widgetRef = useRef(null);
  const mountedRef = useRef(true);
  const nseSymbol = toNSESymbol(symbol);

  useEffect(() => {
    mountedRef.current = true;
    loadTVScript().then(() => {
      if (!mountedRef.current || !window.TradingView) return;
      try {
        widgetRef.current = new window.TradingView.widget({
          container_id: containerId,
          autosize: true,
          height,
          symbol: nseSymbol,
          interval,
          timezone: "Asia/Kolkata",
          theme: "dark",
          style: "1",
          locale: "en",
          enable_publishing: false,
          hide_top_toolbar: false,
          hide_legend: false,
          save_image: false,
          allow_symbol_change: false,
          backgroundColor: "rgba(8,13,26,1)",
          gridColor: "rgba(255,255,255,0.04)",
          ...(studies ? { studies: ["RSI@tv-basicstudies", "MACD@tv-basicstudies", "Supertrend@tv-basicstudies"] } : {}),
        });
      } catch (e) {
        console.warn("[TradingView] Widget init error:", e.message);
      }
    });
    return () => {
      mountedRef.current = false;
      try { widgetRef.current?.remove?.(); } catch {}
    };
  }, [nseSymbol, interval]);

  return (
    <div id={containerId} style={{ width: "100%", height }} />
  );
}

// ─── Mini Symbol Overview (lightweight embed) ─────────────────
export function TradingViewMiniChart({ symbol, height = 240, dateRange = "12M" }) {
  const uid = useId().replace(/:/g, "");
  const containerId = `tv_mini_${uid}`;
  const mountedRef = useRef(true);
  const nseSymbol = toNSESymbol(symbol);

  useEffect(() => {
    mountedRef.current = true;
    const container = document.getElementById(containerId);
    if (!container) return;

    // Use the embed-widget script approach
    const existingWidget = container.querySelector(".tradingview-widget-container__widget");
    if (existingWidget) existingWidget.innerHTML = "";

    const script = document.createElement("script");
    script.type = "text/javascript";
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-mini-symbol-overview.js";
    script.async = true;
    script.innerHTML = JSON.stringify({
      symbol: nseSymbol,
      width: "100%",
      height,
      locale: "en",
      dateRange,
      colorTheme: "dark",
      isTransparent: true,
      autosize: false,
      largeChartUrl: "",
    });

    const wrapper = document.createElement("div");
    wrapper.className = "tradingview-widget-container__widget";
    container.innerHTML = "";
    container.appendChild(wrapper);
    container.appendChild(script);

    return () => {
      mountedRef.current = false;
      if (container) container.innerHTML = "";
    };
  }, [nseSymbol]);

  return (
    <div
      id={containerId}
      className="tradingview-widget-container"
      style={{ width: "100%", height, overflow: "hidden", borderRadius: "var(--r-md)" }}
    />
  );
}

// ─── Symbol Info Bar (price + change) ────────────────────────
export function TradingViewSymbolInfo({ symbol }) {
  const uid = useId().replace(/:/g, "");
  const containerId = `tv_info_${uid}`;
  const nseSymbol = toNSESymbol(symbol);

  useEffect(() => {
    const container = document.getElementById(containerId);
    if (!container) return;

    const script = document.createElement("script");
    script.type = "text/javascript";
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-symbol-info.js";
    script.async = true;
    script.innerHTML = JSON.stringify({
      symbol: nseSymbol,
      width: "100%",
      locale: "en",
      colorTheme: "dark",
      isTransparent: true,
    });

    const wrapper = document.createElement("div");
    wrapper.className = "tradingview-widget-container__widget";
    container.innerHTML = "";
    container.appendChild(wrapper);
    container.appendChild(script);

    return () => { if (container) container.innerHTML = ""; };
  }, [nseSymbol]);

  return (
    <div
      id={containerId}
      className="tradingview-widget-container"
      style={{ width: "100%", overflow: "hidden" }}
    />
  );
}
