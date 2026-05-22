import { useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { upsertHoldings } from "../api/portfolioDb";

// ─── Known broker header patterns ───────────────────────────
const SYMBOL_KEYS   = ["symbol", "ticker", "scrip", "stock", "instrument", "tradingsymbol", "isin", "scripname", "name", "company", "scripcode", "security", "nse", "bse", "sharesymbol", "equitysymbol"];
const QTY_KEYS      = ["quantity", "qty", "shares", "units", "holdingqty", "noofshares", "netqty", "totalqty", "balance", "availableqty", "currentqty"];
const PRICE_KEYS    = ["avgprice", "averageprice", "buyprice", "purchaseprice", "price", "cost", "avgcost", "averagecost", "costprice", "buyavg", "avgbuyprice", "investedprice", "rate"];
const DATE_KEYS     = ["purchasedate", "date", "buydate", "dateofpurchase", "tradedate", "orderdate", "acquisitiondate"];
const NAME_KEYS     = ["companyname", "fullname", "instrumentname", "stockname", "description"];

// ─── Utility ─────────────────────────────────────────────────
function normalizeHeader(h) {
  return h.toLowerCase().replace(/[\s_\-()\/\\]/g, "").replace(/[^a-z0-9]/g, "");
}

function cleanNumber(val) {
  if (val == null) return NaN;
  // Remove currency symbols, commas, spaces: ₹1,234.56 → 1234.56
  return parseFloat(String(val).replace(/[₹$,\s]/g, ""));
}

function looksLikeSymbol(val) {
  if (!val) return false;
  const v = String(val).trim().toUpperCase();
  // NSE/BSE symbols: 2-20 alphanumeric chars, may have &
  return /^[A-Z0-9&]{2,20}(\.NS|\.BO)?$/.test(v);
}

function looksLikeQty(val) {
  const n = cleanNumber(val);
  return !isNaN(n) && n > 0 && n < 1e7 && Number.isInteger(n);
}

function looksLikePrice(val) {
  const n = cleanNumber(val);
  return !isNaN(n) && n > 0.5 && n < 1e7;
}

function looksLikeDate(val) {
  if (!val) return false;
  return /\d{1,4}[-\/]\d{1,2}[-\/]\d{2,4}/.test(String(val));
}

// Detect delimiter: comma, semicolon, tab, pipe
function detectDelimiter(text) {
  const sample = text.split("\n").slice(0, 5).join("\n");
  const counts = {
    ",": (sample.match(/,/g) || []).length,
    ";": (sample.match(/;/g) || []).length,
    "\t": (sample.match(/\t/g) || []).length,
    "|": (sample.match(/\|/g) || []).length,
  };
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
}

// Split a CSV line respecting quoted fields
function splitLine(line, delim) {
  const result = [];
  let cur = "", inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' || ch === "'") { inQuote = !inQuote; continue; }
    if (!inQuote && ch === delim) { result.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  result.push(cur.trim());
  return result;
}

// ─── Main Parser ─────────────────────────────────────────────
export function parseCSVAny(text) {
  const lines = text.trim().split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) throw new Error("CSV must have at least 2 rows (header + data).");

  const delim = detectDelimiter(text);
  const rawRows = lines.map(l => splitLine(l, delim));
  const colCount = Math.max(...rawRows.map(r => r.length));

  // Check if first line is a header (has mostly non-numeric values)
  const firstRow = rawRows[0];
  const numericCount = firstRow.filter(v => !isNaN(cleanNumber(v)) && v.trim() !== "").length;
  const hasHeader = numericCount < firstRow.length / 2;

  let headers, dataRows;
  if (hasHeader) {
    headers = rawRows[0].map(normalizeHeader);
    dataRows = rawRows.slice(1);
  } else {
    // No header — generate placeholder names
    headers = rawRows[0].map((_, i) => `col${i}`);
    dataRows = rawRows; // all rows are data
  }

  // ── Step 1: Header-name matching ──
  const mapping = { symbol: -1, qty: -1, price: -1, date: -1, name: -1 };

  headers.forEach((h, i) => {
    if (mapping.symbol === -1 && SYMBOL_KEYS.some(k => h.includes(k) || k.includes(h) && h.length > 2)) mapping.symbol = i;
    if (mapping.qty    === -1 && QTY_KEYS.some(k => h.includes(k) || k.includes(h) && h.length > 2))    mapping.qty = i;
    if (mapping.price  === -1 && PRICE_KEYS.some(k => h.includes(k) || k.includes(h) && h.length > 2))  mapping.price = i;
    if (mapping.date   === -1 && DATE_KEYS.some(k => h.includes(k) || k.includes(h) && h.length > 2))   mapping.date = i;
    if (mapping.name   === -1 && NAME_KEYS.some(k => h.includes(k) || k.includes(h) && h.length > 2))   mapping.name = i;
  });

  // ── Step 2: Content-based detection for unresolved columns ──
  const sampleRows = dataRows.slice(0, Math.min(10, dataRows.length));
  const colScores = Array.from({ length: colCount }, () => ({ symbol: 0, qty: 0, price: 0, date: 0 }));

  sampleRows.forEach(row => {
    row.forEach((val, i) => {
      if (looksLikeSymbol(val)) colScores[i].symbol++;
      if (looksLikeQty(val))    colScores[i].qty++;
      if (looksLikePrice(val))  colScores[i].price++;
      if (looksLikeDate(val))   colScores[i].date++;
    });
  });

  const n = sampleRows.length || 1;
  const bestCol = (key) => {
    let best = -1, bestScore = 0.3; // threshold
    colScores.forEach((s, i) => {
      const score = s[key] / n;
      if (score > bestScore) { bestScore = score; best = i; }
    });
    return best;
  };

  if (mapping.symbol === -1) mapping.symbol = bestCol("symbol");
  if (mapping.qty    === -1) mapping.qty    = bestCol("qty");
  if (mapping.price  === -1) mapping.price  = bestCol("price");
  if (mapping.date   === -1) mapping.date   = bestCol("date");

  // Qty and Price can't be the same column
  if (mapping.qty !== -1 && mapping.qty === mapping.price) {
    // Re-resolve: pick the higher-scoring price col that differs from qty
    let bestPrice = -1, bestScore = 0;
    colScores.forEach((s, i) => {
      if (i !== mapping.qty && s.price / n > bestScore) {
        bestScore = s.price / n;
        bestPrice = i;
      }
    });
    mapping.price = bestPrice;
  }

  return { mapping, headers, dataRows, hasHeader, delim, colCount, rawRows: rawRows.slice(0, hasHeader ? 4 : 3) };
}

export function buildRows(mapping, dataRows) {
  const rows = [], errors = [];

  dataRows.forEach((cols, idx) => {
    if (cols.every(c => !c)) return;

    let symbol = mapping.symbol !== -1 ? (cols[mapping.symbol] ?? "") : "";
    symbol = symbol.toUpperCase().replace(/[^A-Z0-9&.]/g, "");
    if (symbol && !symbol.endsWith(".NS") && !symbol.endsWith(".BO")) symbol += ".NS";

    const qty       = mapping.qty   !== -1 ? Math.round(cleanNumber(cols[mapping.qty]))   : NaN;
    const avgPrice  = mapping.price !== -1 ? cleanNumber(cols[mapping.price])              : NaN;
    const date      = mapping.date  !== -1 ? (cols[mapping.date] ?? "").trim()            : "";
    const name      = mapping.name  !== -1 ? (cols[mapping.name] ?? "").trim()            : "";

    if (!symbol.replace(".NS", "")) { errors.push(`Row ${idx + 2}: empty or invalid symbol`); return; }
    if (isNaN(qty) || qty <= 0)     { errors.push(`Row ${idx + 2}: invalid quantity "${cols[mapping.qty]}"`); return; }
    if (isNaN(avgPrice) || avgPrice <= 0) { errors.push(`Row ${idx + 2}: invalid price "${cols[mapping.price]}"`); return; }

    rows.push({ symbol, qty, avgPrice, date: date || null, name: name || null });
  });

  return { rows, errors };
}

// ─── Column Mapper UI ─────────────────────────────────────────
function ColumnMapper({ headers, rawRows, onConfirm, onCancel }) {
  const [map, setMap] = useState({ symbol: -1, qty: -1, price: -1, date: -1 });

  const fields = [
    { key: "symbol", label: "Stock Symbol *", color: "var(--primary)" },
    { key: "qty",    label: "Quantity *",      color: "var(--accent)" },
    { key: "price",  label: "Avg Buy Price *", color: "var(--amber)" },
    { key: "date",   label: "Purchase Date",   color: "var(--text-muted)" },
  ];

  const ready = map.symbol !== -1 && map.qty !== -1 && map.price !== -1;

  return (
    <div className="card" style={{ marginTop: 20 }}>
      <div style={{ marginBottom: 16 }}>
        <div className="section-title" style={{ marginBottom: 4 }}>🗂 Map Your Columns</div>
        <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
          We couldn't auto-detect your CSV format. Please tell us which column is which.
        </div>
      </div>

      {/* Sample preview */}
      <div style={{ overflowX: "auto", marginBottom: 20 }}>
        <table className="data-table" style={{ fontSize: "0.78rem" }}>
          <thead>
            <tr>
              {headers.map((h, i) => (
                <th key={i} style={{ background: "var(--bg-elevated)", minWidth: 80 }}>
                  {h || `Col ${i + 1}`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rawRows.slice(1, 4).map((row, ri) => (
              <tr key={ri}>
                {row.map((cell, ci) => (
                  <td key={ci} style={{ color: "var(--text-secondary)" }}>{cell || "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mapping selects */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 14, marginBottom: 20 }}>
        {fields.map(f => (
          <div key={f.key}>
            <label className="form-label" style={{ color: f.color }}>{f.label}</label>
            <select
              id={`map-${f.key}`}
              className="form-select"
              value={map[f.key]}
              onChange={e => setMap(m => ({ ...m, [f.key]: parseInt(e.target.value) }))}
            >
              <option value={-1}>— Select column —</option>
              {headers.map((h, i) => (
                <option key={i} value={i}>
                  Col {i + 1}{h ? `: ${h}` : ""}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button className="btn btn-ghost" onClick={onCancel} id="mapper-cancel-btn">Cancel</button>
        <button
          className="btn btn-primary"
          disabled={!ready}
          onClick={() => onConfirm(map)}
          id="mapper-confirm-btn"
          style={{ opacity: ready ? 1 : 0.5 }}
        >
          ✓ Confirm & Preview
        </button>
      </div>
    </div>
  );
}

// ─── Confidence check ─────────────────────────────────────────
function mappingConfidence(mapping) {
  // High confidence if symbol, qty and price all resolved
  return mapping.symbol !== -1 && mapping.qty !== -1 && mapping.price !== -1;
}

// ─── Main Component ───────────────────────────────────────────
const SAMPLE_CSV = `Symbol,Quantity,AvgPrice,PurchaseDate
RELIANCE,10,2400.00,2024-01-15
TCS,5,3500.00,2024-03-10
HDFCBANK,20,1550.50,2023-11-20
INFY,15,1450.00,2024-02-01`;

export default function CSVUploader({ onParsed }) {
  const [dragOver, setDragOver]     = useState(false);
  const [parseError, setParseError] = useState("");
  const [parseResult, setParseResult] = useState(null);
  const [showMapper, setShowMapper] = useState(false);
  const [preview, setPreview]       = useState(null);
  const [rowErrors, setRowErrors]   = useState([]);
  const [saving, setSaving]         = useState(false);
  const [savedCount, setSavedCount] = useState(null);
  const fileRef = useRef();
  const { user } = useAuth();

  function handleFile(file) {
    if (!file) return;
    setParseError(""); setPreview(null); setParseResult(null); setShowMapper(false);

    const reader = new FileReader();
    reader.onload = e => {
      try {
        const result = parseCSVAny(e.target.result);
        setParseResult(result);

        if (mappingConfidence(result.mapping)) {
          // Auto-detected — build rows directly
          applyMapping(result, result.mapping);
        } else {
          // Ask user to map columns
          setShowMapper(true);
        }
      } catch (err) {
        setParseError(err.message);
      }
    };
    reader.readAsText(file);
  }

  function applyMapping(result, mapping) {
    const { rows, errors } = buildRows(mapping, result.dataRows);
    setRowErrors(errors);
    setPreview(rows);
    setShowMapper(false);
  }

  function downloadSample() {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "sample_portfolio.csv";
    a.click();
  }

  return (
    <div>
      {/* Drop Zone */}
      <div
        className={`csv-dropzone${dragOver ? " dragover" : ""}`}
        onDragOver={e => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={e => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files[0]); }}
        onClick={() => fileRef.current?.click()}
        id="csv-dropzone"
      >
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/plain"
          style={{ display: "none" }}
          onChange={e => handleFile(e.target.files[0])}
          id="csv-file-input"
        />
        <div className="dropzone-icon">📂</div>
        <div className="dropzone-title">Drop your portfolio CSV here</div>
        <div className="dropzone-sub">
          Any format · comma, semicolon or tab delimited · .csv / .txt / .tsv
        </div>
      </div>

      {/* Supported formats note */}
      <div className="csv-format-guide">
        <div className="format-guide-header">
          <span>📋 Supported Formats</span>
          <button className="btn btn-ghost btn-sm" onClick={downloadSample} id="download-sample-btn">
            ⬇ Sample CSV
          </button>
        </div>
        <div className="format-notes" style={{ marginBottom: 10 }}>
          <span>✓ Any column order or names</span>
          <span>✓ Zerodha, Groww, Upstox, Angel, any broker</span>
          <span>✓ Numbers like <code>₹1,234.56</code> or <code>1234.56</code></span>
          <span>✓ Comma / Semicolon / Tab delimiters</span>
          <span>✓ With or without header row</span>
        </div>
        <code className="csv-preview-code">
          Symbol,Quantity,AvgPrice,PurchaseDate &nbsp;← flexible headers<br/>
          RELIANCE,10,2400.00,2024-01-15<br/>
          TCS,5,3500.00,2024-03-10
        </code>
      </div>

      {/* Parse error */}
      {parseError && <div className="alert alert-error">⚠ {parseError}</div>}

      {/* Auto-detect success banner */}
      {parseResult && !showMapper && preview && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, fontSize: "0.8rem", color: "var(--gain)" }}>
          <span>✓</span>
          <span>
            Auto-detected: <strong>Symbol</strong> → Col {parseResult.mapping.symbol + 1} &nbsp;·&nbsp;
            <strong>Qty</strong> → Col {parseResult.mapping.qty + 1} &nbsp;·&nbsp;
            <strong>Price</strong> → Col {parseResult.mapping.price + 1}
            {parseResult.mapping.date !== -1 && ` · Date → Col ${parseResult.mapping.date + 1}`}
          </span>
          <button
            className="btn btn-ghost btn-sm"
            style={{ marginLeft: "auto" }}
            onClick={() => setShowMapper(true)}
            id="change-mapping-btn"
          >
            ✏ Change
          </button>
        </div>
      )}

      {/* Column Mapper UI */}
      {showMapper && parseResult && (
        <ColumnMapper
          headers={parseResult.hasHeader ? parseResult.headers : parseResult.rawRows[0].map((_, i) => `Col ${i + 1}`)}
          rawRows={parseResult.rawRows}
          onConfirm={m => applyMapping(parseResult, m)}
          onCancel={() => { setShowMapper(false); setParseResult(null); }}
        />
      )}

      {/* Row Errors */}
      {rowErrors.length > 0 && (
        <div className="alert alert-warning">
          <strong>⚠ {rowErrors.length} row(s) skipped:</strong>
          <ul style={{ marginTop: 6, paddingLeft: 18 }}>
            {rowErrors.map((e, i) => <li key={i} style={{ fontSize: "0.78rem" }}>{e}</li>)}
          </ul>
        </div>
      )}

      {/* Preview Table */}
      {preview && preview.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <div className="section-title">
              <span className="dot" />
              {preview.length} holdings detected
              {savedCount != null && (
                <span style={{ marginLeft: 10, fontSize: '0.7rem', color: 'var(--gain)', fontWeight: 600 }}>✓ {savedCount} saved to cloud</span>
              )}
            </div>
            <button
              className="btn btn-primary"
              disabled={saving}
              onClick={async () => {
                // Save to Supabase if logged in
                if (user) {
                  setSaving(true);
                  const { data } = await upsertHoldings(user.id, preview);
                  setSavedCount(data?.length ?? preview.length);
                  setSaving(false);
                }
                onParsed(preview);
              }}
              id="run-analysis-btn"
            >
              {saving ? '⏳ Saving…' : '🚀 Run Analysis'}
            </button>
          </div>

          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Symbol</th>
                  <th style={{ textAlign: "right" }}>Qty</th>
                  <th style={{ textAlign: "right" }}>Avg Price</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((row, i) => (
                  <tr key={i}>
                    <td style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>{i + 1}</td>
                    <td><span className="stock-symbol">{row.symbol.replace(".NS", "")}</span></td>
                    <td style={{ textAlign: "right", fontFamily: "JetBrains Mono, monospace" }}>{row.qty}</td>
                    <td style={{ textAlign: "right", fontFamily: "JetBrains Mono, monospace" }}>
                      ₹{row.avgPrice.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td style={{ color: "var(--text-muted)", fontSize: "0.78rem" }}>{row.date ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
