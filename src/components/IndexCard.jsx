import { INDICES } from "../data/stocks";

function IndexCard({ index, data }) {
  const cls = !data?.changePercent ? "neutral" : data.changePercent > 0 ? "gain" : "loss";
  const arrow = !data?.changePercent ? "" : data.changePercent > 0 ? "▲" : "▼";
  const changeStr = data?.changePercent != null
    ? `${data.changePercent > 0 ? "+" : ""}${data.changePercent.toFixed(2)}%`
    : "—";
  const changeAbsStr = data?.change != null
    ? `${data.change > 0 ? "+" : ""}${data.change.toFixed(2)}`
    : "—";

  return (
    <div className={`index-card ${cls}`}>
      <div className="index-card-label">{index.shortName}</div>
      <div className="index-card-name">{index.name}</div>
      <div className="index-card-price">
        {data?.price != null
          ? data.price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
          : (
            <div className="skeleton skeleton-title" style={{ width: "160px", borderRadius: 6 }} />
          )
        }
      </div>
      <div className="index-card-change">
        <span className={`change-pill ${cls}`}>
          {arrow} {changeStr}
        </span>
        <span style={{ color: "var(--text-muted)", fontSize: "0.82rem", fontFamily: "JetBrains Mono, monospace" }}>
          {changeAbsStr !== "—" ? changeAbsStr : ""}
        </span>
      </div>
    </div>
  );
}

export default function IndexCards({ indices }) {
  const indexMap = {};
  (indices || []).forEach(d => { indexMap[d.symbol] = d; });

  return (
    <div className="index-grid">
      {INDICES.map(idx => (
        <IndexCard key={idx.symbol} index={idx} data={indexMap[idx.symbol]} />
      ))}
    </div>
  );
}
