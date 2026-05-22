import { useMemo } from "react";
import { SECTOR_COLORS } from "../data/stocks";

export default function PieChart({ holdings }) {
  // Group by sector
  const sectors = useMemo(() => {
    const map = {};
    holdings.forEach(h => {
      const sector = h.sector || "Other";
      if (!map[sector]) map[sector] = 0;
      map[sector] += h.current || h.invested || 0;
    });
    const total = Object.values(map).reduce((a, b) => a + b, 0);
    return Object.entries(map)
      .map(([name, value]) => ({
        name,
        value,
        pct: total > 0 ? (value / total) * 100 : 0,
        color: SECTOR_COLORS[name] || "#64748b",
      }))
      .sort((a, b) => b.value - a.value);
  }, [holdings]);

  if (sectors.length === 0) return null;

  // SVG Donut
  const cx = 90, cy = 90, r = 70, innerR = 45;
  let cumAngle = -90;
  const slices = sectors.map(s => {
    const angle = (s.pct / 100) * 360;
    const startAngle = cumAngle;
    cumAngle += angle;
    const endAngle = cumAngle;
    const startRad = (startAngle * Math.PI) / 180;
    const endRad = (endAngle * Math.PI) / 180;
    const largeArc = angle > 180 ? 1 : 0;
    const x1 = cx + r * Math.cos(startRad);
    const y1 = cy + r * Math.sin(startRad);
    const x2 = cx + r * Math.cos(endRad);
    const y2 = cy + r * Math.sin(endRad);
    const ix1 = cx + innerR * Math.cos(startRad);
    const iy1 = cy + innerR * Math.sin(startRad);
    const ix2 = cx + innerR * Math.cos(endRad);
    const iy2 = cy + innerR * Math.sin(endRad);
    const d = `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} L ${ix2} ${iy2} A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix1} ${iy1} Z`;
    return { ...s, d };
  });

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "center" }}>
        <svg width="180" height="180" viewBox="0 0 180 180">
          {slices.map((s, i) => (
            <path
              key={i}
              d={s.d}
              fill={s.color}
              stroke="var(--bg-card)"
              strokeWidth="2"
              opacity="0.9"
            >
              <title>{s.name}: {s.pct.toFixed(1)}%</title>
            </path>
          ))}
          <text x={cx} y={cy - 8} textAnchor="middle" fontSize="11" fill="var(--text-muted)" fontFamily="Inter">Holdings</text>
          <text x={cx} y={cy + 12} textAnchor="middle" fontSize="20" fill="var(--text-primary)" fontFamily="JetBrains Mono" fontWeight="600">
            {sectors.length}
          </text>
          <text x={cx} y={cy + 28} textAnchor="middle" fontSize="11" fill="var(--text-muted)" fontFamily="Inter">sectors</text>
        </svg>
      </div>

      <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
        {sectors.map((s, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 10, height: 10, borderRadius: 3, background: s.color, flexShrink: 0 }} />
            <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)", flex: 1 }}>{s.name}</span>
            <span style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-primary)", fontFamily: "JetBrains Mono, monospace" }}>
              {s.pct.toFixed(1)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
