import React, { useMemo } from 'react';
import { CARRIERS, formatINR } from '../data/carriers';
import { computeSensitivityCurve } from '../engine/optimizer';

const W = 400;
const H = 166;
const PAD_L = 46;
const PAD_R = 14;
const PAD_T = 16;
const PAD_B = 26;
const MIN_P = 150;
const MAX_P = 2000;

export default function SensitivityChart({
  distanceKm,
  billableWeightKg,
  targetHours,
  weatherCondition,
  currentPenalty,
  onSelectPenalty,
}) {
  const { points, crossovers } = useMemo(
    () =>
      computeSensitivityCurve({
        distanceKm,
        billableWeightKg,
        targetHours,
        weatherCondition,
        minPenalty: MIN_P,
        maxPenalty: MAX_P,
        step: 50,
      }),
    [distanceKm, billableWeightKg, targetHours, weatherCondition]
  );

  const maxCost = useMemo(() => {
    let max = 1000;
    for (const pt of points) {
      for (const val of Object.values(pt.costs)) {
        if (val > max) max = val;
      }
    }
    return max * 1.08;
  }, [points]);

  const xOf = (p) => PAD_L + ((p - MIN_P) / (MAX_P - MIN_P)) * (W - PAD_L - PAD_R);
  const yOf = (c) => H - PAD_B - (c / maxCost) * (H - PAD_T - PAD_B);

  const handleClick = (e) => {
    if (!onSelectPenalty) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * W;
    const ratio = Math.min(1, Math.max(0, (svgX - PAD_L) / (W - PAD_L - PAD_R)));
    const snapped = Math.round((MIN_P + ratio * (MAX_P - MIN_P)) / 50) * 50;
    onSelectPenalty(Math.min(MAX_P, Math.max(MIN_P, snapped)));
  };

  const curX = xOf(currentPenalty);

  return (
    <div className="bg-paper border border-line rounded-xl p-3.5 space-y-2">
      <div className="flex items-center justify-between text-[10.5px] font-mono text-ink-3">
        <span>Click chart to test penalty (₹/hr)</span>
        <span className="text-port font-semibold">Now: ₹{currentPenalty}/hr</span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto cursor-crosshair select-none"
        onClick={handleClick}
        role="img"
        aria-label="Penalty sensitivity and carrier breakeven crossover chart"
      >
        {/* Horizontal grid lines */}
        {[0, 0.5, 1].map((frac) => {
          const val = maxCost * frac;
          const y = yOf(val);
          return (
            <g key={frac}>
              <line
                x1={PAD_L}
                y1={y}
                x2={W - PAD_R}
                y2={y}
                stroke="var(--line)"
                strokeWidth="0.7"
                strokeDasharray={frac === 0 ? undefined : '2 3'}
              />
              <text
                x={PAD_L - 6}
                y={y + 3}
                textAnchor="end"
                fontSize="9"
                fill="var(--ink-3)"
                className="font-mono"
              >
                {val >= 1000 ? `₹${(val / 1000).toFixed(0)}k` : `₹${Math.round(val)}`}
              </text>
            </g>
          );
        })}

        {/* Current penalty vertical marker */}
        <line
          x1={curX}
          y1={PAD_T - 2}
          x2={curX}
          y2={H - PAD_B}
          stroke="var(--port)"
          strokeWidth="1.2"
          strokeDasharray="3 3"
          opacity="0.7"
        />

        {/* Carrier cost lines */}
        {CARRIERS.map((c) => {
          const d = points
            .map((pt, i) => `${i === 0 ? 'M' : 'L'}${xOf(pt.penalty).toFixed(1)},${yOf(pt.costs[c.id]).toFixed(1)}`)
            .join(' ');
          return (
            <path
              key={c.id}
              d={d}
              fill="none"
              stroke={c.colorVar}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          );
        })}

        {/* Breakeven crossover markers */}
        {crossovers.map((xo) => {
          const cx = xOf(xo.penalty);
          const cy = yOf(xo.totalExpense);
          const tx = Math.min(W - 44, Math.max(PAD_L + 22, cx));
          const ty = Math.max(18, cy + 16);
          return (
            <g key={xo.penalty}>
              <circle
                cx={cx}
                cy={cy}
                r="4"
                fill="var(--surface)"
                stroke="var(--ink)"
                strokeWidth="1.6"
              />
              <rect
                x={tx - 19}
                y={ty - 8}
                width="38"
                height="13"
                rx="4"
                fill="var(--surface)"
                stroke="var(--line-strong)"
                strokeWidth="0.7"
              />
              <text
                x={tx}
                y={ty + 1.5}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="600"
                fill="var(--ink)"
                className="font-mono"
              >
                ₹{xo.penalty}
              </text>
            </g>
          );
        })}

        {/* X axis ticks */}
        {[150, 750, 1400, 2000].map((tick) => (
          <text
            key={tick}
            x={xOf(tick)}
            y={H - 7}
            textAnchor={tick === 150 ? 'start' : tick === 2000 ? 'end' : 'middle'}
            fontSize="9"
            fill="var(--ink-3)"
            className="font-mono"
          >
            ₹{tick}
          </text>
        ))}
      </svg>

      {/* Legend + crossover summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-dashed border-line text-[10.5px]">
        <div className="flex items-center gap-3 text-ink-2">
          {CARRIERS.map((c) => (
            <span key={c.id} className="inline-flex items-center gap-1">
              <i className="w-2.5 h-[2px] rounded-full inline-block" style={{ background: c.colorVar }} />
              {c.shortName.split(' ')[0]}
            </span>
          ))}
        </div>
        <span className="font-mono text-ink-3">
          {crossovers.length > 0
            ? `Switch: ${crossovers.map((xo) => `${xo.toCarrierShort.split(' ')[0]} @ ₹${xo.penalty}`).join(', ')}`
            : `No switch (${formatINR(points[0]?.costs[points[0]?.winnerId] || 0)}+) `}
        </span>
      </div>
    </div>
  );
}
