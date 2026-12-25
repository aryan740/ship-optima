import React, { useMemo, useState } from 'react';
import { DELHI_HUB, CARRIERS, formatINR, resolveCityCoords } from '../data/carriers';

// Clean projection tuned to India's geographic bounds.
const W = 380;
const H = 390;
const LON_MIN = 67.2;
const LON_MAX = 98.2;
const LAT_MIN = 6.8;
const LAT_MAX = 36.2;

function project(lat, lon) {
  const x = ((lon - LON_MIN) / (LON_MAX - LON_MIN)) * (W - 28) + 14;
  const y = ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * (H - 28) + 14;
  return { x, y };
}

// Simplified editorial silhouette of mainland India [lat, lon]
const INDIA_OUTLINE = [
  [35.2, 74.2], [34.2, 78.6], [32.3, 78.9], [30.8, 79.4], [29.4, 80.5],
  [28.2, 82.0], [27.5, 84.5], [27.0, 88.0], [28.0, 89.2], [28.2, 93.0],
  [29.1, 96.1], [27.5, 97.2], [25.9, 95.3], [23.8, 93.2], [22.1, 92.5],
  [24.2, 91.5], [25.1, 90.0], [24.2, 88.6], [22.1, 88.9], [21.5, 87.0],
  [19.8, 85.8], [18.3, 84.0], [16.5, 82.1], [15.5, 80.2], [13.0, 80.3],
  [10.8, 79.8], [9.2, 79.1], [8.1, 77.5], [9.6, 76.3], [12.0, 75.2],
  [14.9, 74.1], [17.0, 73.3], [19.1, 72.8], [21.0, 72.6], [21.7, 70.6],
  [22.5, 69.0], [23.5, 68.5], [24.2, 70.5], [25.9, 70.4], [27.7, 70.9],
  [29.4, 73.4], [31.5, 74.6], [33.2, 73.9],
];

const OUTLINE_PATH = INDIA_OUTLINE
  .map(([lat, lon], i) => {
    const { x, y } = project(lat, lon);
    return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
  })
  .join(' ') + ' Z';

export default function IndiaCorridorMap({ shipments, onSelectShipment, selectedId }) {
  const [hoveredCity, setHoveredCity] = useState(null);
  const hubPt = useMemo(() => project(DELHI_HUB.lat, DELHI_HUB.lon), []);

  // Group shipments by destination city so overlapping arcs collapse cleanly into weighted lanes.
  const lanes = useMemo(() => {
    const map = new Map();
    for (const s of shipments) {
      const coords = resolveCityCoords(s);
      if (!coords) continue;
      const key = (s.cityNameOnly || s.city).toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: s.cityNameOnly || s.city.split(',')[0],
          coords,
          items: [],
          totalExpense: 0,
        });
      }
      const lane = map.get(key);
      lane.items.push(s);
      lane.totalExpense += s.assignedCalc.totalExpense;
    }

    return Array.from(map.values()).map((lane) => {
      const end = project(lane.coords.lat, lane.coords.lon);
      const midX = (hubPt.x + end.x) / 2;
      const midY = (hubPt.y + end.y) / 2;
      const dx = end.x - hubPt.x;
      const dy = end.y - hubPt.y;
      const dist = Math.hypot(dx, dy) || 1;
      const bend = Math.min(34, dist * 0.22);
      const ctrlX = midX - (dy / dist) * bend * 0.65;
      const ctrlY = midY + (dx / dist) * bend * 0.35 - 10;

      // Dominant carrier drives arc color (air > express > eco tie-break highlights urgent lanes).
      const airCount = lane.items.filter((i) => i.assignedCarrier.id === 'air-priority').length;
      const expCount = lane.items.filter((i) => i.assignedCarrier.id === 'express-road').length;
      const dominantId = airCount > 0 ? 'air-priority' : expCount > 0 ? 'express-road' : 'surface-eco';
      const carrier = CARRIERS.find((c) => c.id === dominantId);
      const hasLate = lane.items.some((i) => i.assignedCalc.isLate);

      return {
        ...lane,
        end,
        path: `M${hubPt.x.toFixed(1)},${hubPt.y.toFixed(1)} Q${ctrlX.toFixed(1)},${ctrlY.toFixed(1)} ${end.x.toFixed(1)},${end.y.toFixed(1)}`,
        carrier,
        hasLate,
      };
    });
  }, [shipments, hubPt]);

  return (
    <div className="bg-surface border border-line rounded-2xl p-4 sm:p-5 shadow-card flex flex-col">
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-line">
        <div>
          <h3 className="font-serif text-[17px] font-medium tracking-tight text-ink leading-tight">
            Delhi Hub Corridors
          </h3>
          <p className="text-[11.5px] text-ink-3 mt-0.5">
            {lanes.length} active destinations · click a dot to inspect
          </p>
        </div>

        <div className="flex items-center gap-2.5 text-[10.5px] text-ink-2 pt-0.5">
          {CARRIERS.map((c) => (
            <span key={c.id} className="inline-flex items-center gap-1 whitespace-nowrap">
              <i className="w-2 h-2 rounded-full inline-block" style={{ background: c.colorVar }} />
              <span className="hidden sm:inline">{c.shortName.split(' ')[0]}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="relative mt-2 flex-1 flex items-center justify-center min-h-[270px]">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full max-w-[335px] h-auto select-none"
          role="img"
          aria-label="Map of active shipping corridors from Delhi NCR Hub across India"
        >
          {/* Subtle graticule lines */}
          {[95, 190, 285].map((y) => (
            <line
              key={y}
              x1="12"
              y1={y}
              x2={W - 12}
              y2={y}
              stroke="var(--line)"
              strokeWidth="0.6"
              strokeDasharray="2 4"
            />
          ))}

          {/* India landmass */}
          <path
            d={OUTLINE_PATH}
            fill="var(--surface-subtle)"
            stroke="var(--line-strong)"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />

          {/* Base curved arcs */}
          {lanes.map((lane) => {
            const isHovered = hoveredCity?.key === lane.key;
            const isSelected = lane.items.some((i) => i.id === selectedId);
            return (
              <g key={lane.key}>
                <path
                  d={lane.path}
                  fill="none"
                  stroke={lane.carrier.colorVar}
                  strokeWidth={isHovered || isSelected ? 2.4 : 1.15}
                  opacity={hoveredCity && !isHovered ? 0.16 : isHovered || isSelected ? 0.92 : 0.42}
                  style={{ transition: 'opacity 0.2s ease, stroke-width 0.2s ease' }}
                />
                <path
                  d={lane.path}
                  fill="none"
                  stroke={lane.carrier.colorVar}
                  strokeWidth={isHovered || isSelected ? 2.2 : 1.25}
                  className="arc-flow"
                  opacity={hoveredCity && !isHovered ? 0.08 : isHovered || isSelected ? 1 : 0.72}
                />
              </g>
            );
          })}

          {/* Destination nodes */}
          {lanes.map((lane) => {
            const isHovered = hoveredCity?.key === lane.key;
            const isSelected = lane.items.some((i) => i.id === selectedId);
            const r = Math.min(7.5, 3.6 + lane.items.length * 0.65);

            return (
              <g
                key={`${lane.key}-pt`}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredCity(lane)}
                onMouseLeave={() => setHoveredCity(null)}
                onClick={() => onSelectShipment(lane.items[0])}
              >
                <circle cx={lane.end.x} cy={lane.end.y} r="12" fill="transparent" />
                {lane.hasLate && (
                  <circle
                    cx={lane.end.x}
                    cy={lane.end.y}
                    r={r + 3}
                    fill="none"
                    stroke="var(--danger)"
                    strokeWidth="1.2"
                    opacity="0.7"
                  />
                )}
                <circle
                  cx={lane.end.x}
                  cy={lane.end.y}
                  r={isHovered || isSelected ? r + 1.6 : r}
                  fill={lane.carrier.colorVar}
                  stroke="var(--surface)"
                  strokeWidth="1.6"
                  style={{ transition: 'r 0.18s ease' }}
                />
              </g>
            );
          })}

          {/* Delhi NCR Origin Hub */}
          <g>
            <circle cx={hubPt.x} cy={hubPt.y} r="7" fill="var(--port)" opacity="0.35" className="hub-ring" />
            <circle cx={hubPt.x} cy={hubPt.y} r="6.2" fill="var(--port)" stroke="var(--surface)" strokeWidth="2.2" />
            <text
              x={hubPt.x + 11}
              y={hubPt.y + 3}
              fontSize="10"
              fontWeight="600"
              fill="var(--ink)"
              className="font-mono"
            >
              DEL
            </text>
          </g>
        </svg>

        {/* Interactive Floating Tooltip */}
        {hoveredCity && (
          <div className="absolute bottom-2 left-2 right-2 bg-surface/95 backdrop-blur border border-line-strong rounded-xl px-3.5 py-2.5 shadow-lift pointer-events-none anim-fade flex items-center justify-between gap-2 text-xs">
            <div>
              <div className="font-semibold text-ink flex items-center gap-1.5">
                <i className="w-2 h-2 rounded-full" style={{ background: hoveredCity.carrier.colorVar }} />
                <span>{hoveredCity.name}</span>
                <span className="font-mono text-[10.5px] text-ink-3">
                  · {hoveredCity.items[0].distanceKm} km
                </span>
              </div>
              <div className="text-[11px] text-ink-2 mt-0.5">
                {hoveredCity.items.length} shipment{hoveredCity.items.length === 1 ? '' : 's'} · {hoveredCity.carrier.shortName}
                {hoveredCity.hasLate && <span className="text-danger font-medium ml-1">· SLA breach</span>}
              </div>
            </div>
            <div className="text-right font-mono font-semibold text-ink">
              {formatINR(hoveredCity.totalExpense)}
            </div>
          </div>
        )}
      </div>

      <div className="mt-2 pt-2.5 border-t border-dashed border-line flex items-center justify-between text-[11px] text-ink-3 font-mono">
        <span>28.61°N, 77.21°E</span>
        <span>1.25× road factor</span>
      </div>
    </div>
  );
}
