"use client";

export interface Point {
  label: string;
  value: number;
}

/** Column chart that scales to its container (SVG viewBox). */
export function ColumnChart({ data, format }: { data: Point[]; format: (n: number) => string }) {
  const W = 640;
  const H = 190;
  const pad = { l: 8, r: 8, t: 14, b: 22 };
  const max = Math.max(...data.map((d) => d.value), 1);
  const slot = (W - pad.l - pad.r) / Math.max(data.length, 1);
  const barW = Math.max(Math.min(slot * 0.7, 34), 2);
  const labelEvery = Math.ceil(data.length / 8);

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Chart">
      {[0, 0.5, 1].map((t) => (
        <line key={t} className="grid-line" x1={pad.l} x2={W - pad.r} y1={pad.t + (H - pad.t - pad.b) * (1 - t)} y2={pad.t + (H - pad.t - pad.b) * (1 - t)} />
      ))}
      <text x={pad.l} y={pad.t - 4}>{format(max)}</text>
      {data.map((d, i) => {
        const h = ((H - pad.t - pad.b) * d.value) / max;
        const x = pad.l + slot * i + (slot - barW) / 2;
        return (
          <g key={d.label}>
            <rect className="bar" x={x} y={H - pad.b - h} width={barW} height={Math.max(h, d.value > 0 ? 2 : 0)} rx={3}>
              <title>{d.label}: {format(d.value)}</title>
            </rect>
            {i % labelEvery === 0 && <text x={x + barW / 2} y={H - 6} textAnchor="middle">{d.label}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export interface BarRow {
  label: string;
  value: number;
  sub?: string;
  tone?: "danger" | "warn" | "ok";
}

/** Ranked horizontal bars: label, value and a proportional bar. */
export function HBars({ rows, format }: { rows: BarRow[]; format: (n: number) => string }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="hbars">
      {rows.map((r) => (
        <div className="hbar" key={r.label}>
          <div className="top"><span>{r.label}{r.sub && <span className="muted"> {r.sub}</span>}</span><strong>{format(r.value)}</strong></div>
          <div className="track"><div className={`fill ${r.tone ?? ""}`} style={{ width: `${Math.max((r.value / max) * 100, r.value > 0 ? 2 : 0)}%` }} /></div>
        </div>
      ))}
    </div>
  );
}
