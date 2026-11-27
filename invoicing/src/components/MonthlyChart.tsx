'use client';

import { useState } from 'react';

const MONTHS = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];
const fmt = (minor: number) => new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 }).format(minor / 100);

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * pow).find((m) => m >= v)!;
}

/** Single-series monthly column chart (CZK). One hue, thin rounded bars, hover and keyboard tooltip. */
export function MonthlyChart({ values, year, compact = false }: { values: number[]; year: number; compact?: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  const W = compact ? 360 : 720, H = compact ? 220 : 240, L = compact ? 54 : 56, R = compact ? 4 : 8, T = 18, B = 28;
  const axis = (v: number) => (compact && v >= 100000 ? `${fmt(v / 1000)} tis.` : fmt(v));
  const monthLabel = (i: number) => (compact ? String(i + 1) : MONTHS[i]);
  const max = niceMax(Math.max(...values) / 100) * 100;
  const plotW = W - L - R, plotH = H - T - B;
  const step = plotW / 12;
  const barW = Math.min(28, step - (compact ? 6 : 8));
  const y = (v: number) => T + plotH - (v / max) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const peak = values.indexOf(Math.max(...values));

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Fakturace po měsících v roce ${year}, v Kč`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--muted)">{axis(t)}</text>
          </g>
        ))}
        {values.map((v, i) => {
          const x = L + i * step + (step - barW) / 2;
          const h = Math.max(v > 0 ? 2 : 0, (v / max) * plotH);
          const top = T + plotH - h;
          const r = Math.min(4, h);
          return (
            <g key={i}>
              {v > 0 ? (
                <path
                  d={`M${x},${T + plotH} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${T + plotH} Z`}
                  fill="var(--chart)"
                  opacity={active === null || active === i ? 1 : 0.45}
                />
              ) : null}
              {v > 0 && i === peak && active === null ? (
                <text x={x + barW / 2} y={top - 5} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--ink)">{fmt(v)}</text>
              ) : null}
              <text x={x + barW / 2} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--muted)">{monthLabel(i)}</text>
              <rect
                x={L + i * step} y={T} width={step} height={plotH + B} fill="transparent" tabIndex={0}
                aria-label={`${MONTHS[i]} ${year}: ${fmt(v)} Kč`}
                onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(i)} onBlur={() => setActive(null)}
              />
            </g>
          );
        })}
      </svg>
      {active !== null ? (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-sm"
          style={{ left: `${((L + active * step + step / 2) / W) * 100}%` }}
        >
          <span className="text-muted">{MONTHS[active]} {year}</span>{' '}
          <span className="font-semibold">{fmt(values[active])} Kč</span>
        </div>
      ) : null}
    </div>
  );
}
