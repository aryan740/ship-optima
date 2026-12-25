import React from 'react';
import { Sliders, Check, Layers } from 'lucide-react';
import { CARRIERS, SCENARIO_PRESETS } from '../data/carriers';

const STRATEGIES = [
  {
    id: 'balanced',
    label: 'Balanced',
    desc: 'Freight + risk penalty',
  },
  {
    id: 'strict_sla',
    label: 'Strict SLA',
    desc: 'Protect arrival time',
  },
  {
    id: 'lowest_cost',
    label: 'Min Fee',
    desc: 'Cheapest freight only',
  },
];

export default function ControlRail({
  strategy,
  penaltyPerHour,
  weatherCondition,
  capacityCounts,
  onStrategyChange,
  onPenaltyChange,
  onWeatherChange,
  onApplyPreset,
}) {
  const activePreset = SCENARIO_PRESETS.find(
    (p) =>
      p.strategy === strategy &&
      p.penaltyPerHour === penaltyPerHour &&
      Math.abs(p.weatherCondition - weatherCondition) < 0.01
  );

  return (
    <div className="space-y-4">
      {/* Operational Controls */}
      <div className="bg-surface border border-line rounded-2xl p-5 shadow-card space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-line">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-port" />
            <h2 className="font-serif text-[17px] font-medium tracking-tight text-ink">
              Dispatch Controls
            </h2>
          </div>
          {activePreset && (
            <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-port-soft text-port">
              {activePreset.label}
            </span>
          )}
        </div>

        {/* One-Click Scenario Presets */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">
            Scenario presets
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {SCENARIO_PRESETS.map((preset) => {
              const isActive = activePreset?.id === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset)}
                  className={`px-3 py-2 rounded-xl border text-left transition-all duration-200 ${
                    isActive
                      ? 'bg-port-soft border-port/40 text-port'
                      : 'bg-paper/60 border-line text-ink-2 hover:border-line-strong hover:text-ink'
                  }`}
                >
                  <div className="text-[12px] font-semibold leading-tight flex items-center justify-between gap-1">
                    <span>{preset.label}</span>
                    {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </div>
                  <div className="text-[10.5px] opacity-75 mt-0.5 font-mono">
                    {preset.note}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Strategy Selector */}
        <div className="space-y-2 pt-3 border-t border-dashed border-line">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">
            Allocation rule
          </div>
          <div className="grid grid-cols-3 gap-1.5 bg-subtle p-1 rounded-xl border border-line">
            {STRATEGIES.map((s) => {
              const active = strategy === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onStrategyChange(s.id)}
                  className={`px-2 py-2 rounded-lg text-center transition-all duration-200 ${
                    active
                      ? 'bg-surface text-ink shadow-sm font-semibold'
                      : 'text-ink-2 hover:text-ink'
                  }`}
                  title={s.desc}
                >
                  <span className="text-[11.5px] block leading-tight">{s.label}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-ink-3">
            {STRATEGIES.find((s) => s.id === strategy)?.desc}
          </p>
        </div>

        {/* Penalty Slider */}
        <div className="space-y-2 pt-3 border-t border-dashed border-line">
          <div className="flex items-baseline justify-between text-xs">
            <label htmlFor="penalty-slider" className="font-semibold uppercase tracking-wider text-[11px] text-ink-3">
              SLA breach penalty
            </label>
            <span className="font-mono font-semibold text-danger">₹{penaltyPerHour}/hr</span>
          </div>
          <input
            id="penalty-slider"
            type="range"
            min="150"
            max="2000"
            step="50"
            value={penaltyPerHour}
            style={{ '--slider-accent': 'var(--danger)' }}
            onChange={(e) => onPenaltyChange(Number(e.target.value))}
            className="so-slider"
          />
          <div className="flex justify-between text-[10px] font-mono text-ink-3">
            <span>₹150 standard</span>
            <span>₹2,000 strict</span>
          </div>
        </div>

        {/* Weather / Traffic Slider */}
        <div className="space-y-2 pt-3 border-t border-dashed border-line">
          <div className="flex items-baseline justify-between text-xs">
            <label htmlFor="weather-slider" className="font-semibold uppercase tracking-wider text-[11px] text-ink-3">
              Weather &amp; traffic risk
            </label>
            <span className="font-mono font-semibold text-air">{weatherCondition.toFixed(1)}×</span>
          </div>
          <input
            id="weather-slider"
            type="range"
            min="1.0"
            max="2.5"
            step="0.1"
            value={weatherCondition}
            style={{ '--slider-accent': 'var(--air)' }}
            onChange={(e) => onWeatherChange(Number(e.target.value))}
            className="so-slider"
          />
          <div className="flex justify-between text-[10px] font-mono text-ink-3">
            <span>1.0× clear</span>
            <span>2.5× severe monsoon</span>
          </div>
        </div>
      </div>

      {/* Fleet Capacity */}
      <div className="bg-surface border border-line rounded-2xl p-5 shadow-card space-y-3.5">
        <div className="flex items-center justify-between pb-2.5 border-b border-line">
          <h3 className="text-[11.5px] font-semibold uppercase tracking-wider text-ink-2 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-port" />
            <span>Fleet slot allocation</span>
          </h3>
          <span className="font-mono text-[10px] text-ink-3">Live load</span>
        </div>

        <div className="space-y-3">
          {CARRIERS.map((c) => {
            const used = capacityCounts[c.id] || 0;
            const pct = Math.min(100, Math.round((used / c.maxCapacity) * 100));
            const isFull = used >= c.maxCapacity;
            return (
              <div key={c.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">{c.shortName}</span>
                  <span className={`font-mono text-[11.5px] ${isFull ? 'text-danger font-semibold' : 'text-ink-2'}`}>
                    {used}/{c.maxCapacity} slots
                    {isFull && ' · FULL'}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-subtle overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${isFull ? 'bg-danger' : c.barClass}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
