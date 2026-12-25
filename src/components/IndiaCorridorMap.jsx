import React, { useMemo, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import indiaTopo from '../data/india-states.topo.json';
import { DELHI_HUB, CARRIERS, formatINR, resolveCityCoords } from '../data/carriers';

const W = 400;
const H = 430;

// Precompute official 36-state GeoJSON, outer boundary mesh, and Mercator projection once at module load.
const statesGeo = feature(indiaTopo, indiaTopo.objects.states);
const innerBordersGeo = mesh(indiaTopo, indiaTopo.objects.states, (a, b) => a !== b);
const outerBorderGeo = mesh(indiaTopo, indiaTopo.objects.states, (a, b) => a === b);

const projection = geoMercator().fitExtent(
  [
    [14, 14],
    [W - 14, H - 14],
  ],
  statesGeo
);
const pathGen = geoPath(projection);

const STATE_PATHS = statesGeo.features.map((f) => ({
  name: f.properties.name,
  d: pathGen(f) || '',
}));
const INNER_BORDERS_D = pathGen(innerBordersGeo) || '';
const OUTER_BORDER_D = pathGen(outerBorderGeo) || '';

function projectPoint(lat, lon) {
  const pt = projection([lon, lat]);
  return pt ? { x: pt[0], y: pt[1] } : null;
}

export default function IndiaCorridorMap({ shipments, onSelectShipment, selectedId }) {
  const [hoveredCity, setHoveredCity] = useState(null);
  const [hoveredState, setHoveredState] = useState(null);

  const hubPt = useMemo(() => projectPoint(DELHI_HUB.lat, DELHI_HUB.lon), []);

  const lanes = useMemo(() => {
    if (!hubPt) return [];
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

    return Array.from(map.values())
      .map((lane) => {
        const end = projectPoint(lane.coords.lat, lane.coords.lon);
        if (!end) return null;

        const midX = (hubPt.x + end.x) / 2;
        const midY = (hubPt.y + end.y) / 2;
        const dx = end.x - hubPt.x;
        const dy = end.y - hubPt.y;
        const dist = Math.hypot(dx, dy) || 1;
        const bend = Math.min(30, dist * 0.2);
        const ctrlX = midX - (dy / dist) * bend * 0.65;
        const ctrlY = midY + (dx / dist) * bend * 0.35 - 6;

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
      })
      .filter(Boolean);
  }, [shipments, hubPt]);

  return (
    <div className="bg-surface border border-line rounded-2xl p-4 sm:p-5 shadow-card flex flex-col">
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-line">
        <div>
          <h3 className="text-[15px] font-semibold tracking-tight text-ink leading-tight">
            India Corridor Map
          </h3>
          <p className="text-[11.5px] text-ink-3 mt-0.5 whitespace-nowrap">
            {hoveredState ? hoveredState : `${lanes.length} active lanes · click pin`}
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

      <div className="relative mt-2 flex-1 flex items-center justify-center min-h-[290px]">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full max-w-[355px] h-auto select-none"
          role="img"
          aria-label="Accurate map of India showing active shipping corridors from Delhi NCR Hub"
        >
          {/* Individual Indian states & UTs (incl. Jammu & Kashmir, Ladakh) */}
          <g>
            {STATE_PATHS.map((st) => (
              <path
                key={st.name}
                d={st.d}
                fill={hoveredState === st.name ? 'var(--map-land-hover)' : 'var(--map-land)'}
                stroke="none"
                style={{ transition: 'fill 0.14s ease' }}
                onMouseEnter={() => setHoveredState(st.name)}
                onMouseLeave={() => setHoveredState(null)}
              />
            ))}
          </g>

          {/* Subtle internal state borders */}
          <path
            d={INNER_BORDERS_D}
            fill="none"
            stroke="var(--map-state-line)"
            strokeWidth="0.6"
            strokeLinejoin="round"
            pointerEvents="none"
          />

          {/* Crisp outer national boundary */}
          <path
            d={OUTER_BORDER_D}
            fill="none"
            stroke="var(--map-border)"
            strokeWidth="1.05"
            strokeLinejoin="round"
            pointerEvents="none"
          />

          {/* Animated transit arcs */}
          <g pointerEvents="none">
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
                    opacity={hoveredCity && !isHovered ? 0.14 : isHovered || isSelected ? 0.92 : 0.42}
                    style={{ transition: 'opacity 0.18s ease, stroke-width 0.18s ease' }}
                  />
                  <path
                    d={lane.path}
                    fill="none"
                    stroke={lane.carrier.colorVar}
                    strokeWidth={isHovered || isSelected ? 2.2 : 1.3}
                    className="arc-flow"
                    opacity={hoveredCity && !isHovered ? 0.08 : isHovered || isSelected ? 1 : 0.78}
                  />
                </g>
              );
            })}
          </g>

          {/* City destination pins */}
          {lanes.map((lane) => {
            const isHovered = hoveredCity?.key === lane.key;
            const isSelected = lane.items.some((i) => i.id === selectedId);
            const r = Math.min(7, 3.6 + lane.items.length * 0.55);

            return (
              <g
                key={`${lane.key}-pin`}
                className="cursor-pointer"
                onMouseEnter={() => {
                  setHoveredCity(lane);
                  setHoveredState(null);
                }}
                onMouseLeave={() => setHoveredCity(null)}
                onClick={() => onSelectShipment(lane.items[0])}
              >
                <circle cx={lane.end.x} cy={lane.end.y} r="11" fill="transparent" />
                {lane.hasLate && (
                  <circle
                    cx={lane.end.x}
                    cy={lane.end.y}
                    r={r + 3}
                    fill="none"
                    stroke="var(--danger)"
                    strokeWidth="1.25"
                    opacity="0.75"
                  />
                )}
                <circle
                  cx={lane.end.x}
                  cy={lane.end.y}
                  r={isHovered || isSelected ? r + 1.5 : r}
                  fill={lane.carrier.colorVar}
                  stroke="var(--surface)"
                  strokeWidth="1.8"
                  style={{ transition: 'r 0.16s ease' }}
                />
              </g>
            );
          })}

          {/* Delhi NCR Origin Hub */}
          {hubPt && (
            <g pointerEvents="none">
              <circle cx={hubPt.x} cy={hubPt.y} r="6.5" fill="var(--port)" opacity="0.35" className="hub-ring" />
              <circle cx={hubPt.x} cy={hubPt.y} r="5.5" fill="var(--port)" stroke="var(--surface)" strokeWidth="2.2" />
              <text
                x={hubPt.x + 10}
                y={hubPt.y - 2}
                fontSize="9.5"
                fontWeight="700"
                fill="var(--ink)"
                className="font-mono"
              >
                DEL
              </text>
            </g>
          )}
        </svg>

        {/* Floating Tooltip */}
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

      <div className="mt-2 pt-2.5 border-t border-line flex items-center justify-between text-[11px] text-ink-3 font-mono">
        <span>36 States &amp; UTs (Mercator)</span>
        <span>Hub: 28.61°N, 77.21°E</span>
      </div>
    </div>
  );
}
