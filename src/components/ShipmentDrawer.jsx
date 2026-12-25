import React, { useEffect } from 'react';
import { X, MapPin, Lock, Trash2, ArrowRight, RotateCcw } from 'lucide-react';
import { CARRIERS, formatINR } from '../data/carriers';
import SensitivityChart from './SensitivityChart';

export default function ShipmentDrawer({
  item,
  penaltyPerHour,
  weatherCondition,
  onSelectPenalty,
  onClose,
  onOverrideCarrier,
  onDelete,
}) {
  useEffect(() => {
    if (!item) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  const maxTotal = Math.max(1, ...item.options.map((o) => o.totalExpense));
  const destShort = item.cityNameOnly || item.city.split(',')[0];

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/35 dark:bg-black/60 backdrop-blur-[3px] flex justify-end anim-fade"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Details for ${item.id}`}
    >
      <aside
        className="bg-surface border-l border-line shadow-drawer max-w-[490px] w-full h-full flex flex-col overflow-hidden anim-drawer"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-line flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-port">{item.id}</span>
              <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${item.statusBadge.className}`}>
                {item.statusBadge.label}
              </span>
              {item.isManualOverride && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-warn-soft text-warn text-[10.5px] font-mono">
                  <Lock className="w-2.5 h-2.5" /> Locked
                </span>
              )}
            </div>
            <h3 className="text-[20px] font-semibold tracking-tight text-ink mt-1.5 leading-tight">
              {destShort} Dispatch Breakdown
            </h3>
            <p className="text-xs text-ink-3 mt-0.5">{item.city}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-lg border border-line bg-paper text-ink-2 hover:text-ink transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Corridor Card */}
          <div className="bg-paper border border-line rounded-xl p-4">
            <div className="flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider text-ink-3 mb-2.5">
              <span>Transit corridor</span>
              <span>{item.distanceKm} km · {item.targetHours}h SLA</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-sm font-semibold text-ink">
              <span className="inline-flex items-center gap-1.5">
                <i className="w-2.5 h-2.5 rounded-full bg-port" />
                Delhi NCR
              </span>
              <div className="flex-1 border-t border-dashed border-line-strong relative flex items-center justify-end">
                <ArrowRight className="w-3.5 h-3.5 text-port bg-paper pl-0.5 -mr-0.5" />
              </div>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-air" />
                {destShort}
              </span>
            </div>
          </div>

          {/* Decision Rationale */}
          <div className="bg-port-soft/75 border border-port/20 rounded-xl p-4 space-y-1.5">
            <div className="text-[10.5px] font-mono font-semibold uppercase tracking-wider text-port">
              Assignment rationale
            </div>
            <p className="text-[13px] text-ink leading-relaxed">
              {item.plainExplanation}
            </p>
          </div>

          {/* Manual Carrier Override */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-ink-3">
                Manual carrier override
              </span>
              {item.isManualOverride && (
                <button
                  type="button"
                  onClick={() => onOverrideCarrier(item.id, null)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-port hover:underline"
                >
                  <RotateCcw className="w-3 h-3" /> Reset to Auto
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {CARRIERS.map((c) => {
                const selected = item.assignedCarrier.id === c.id;
                const Icon = c.icon;
                const opt = item.options.find((o) => o.carrierId === c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onOverrideCarrier(item.id, c.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      selected
                        ? 'bg-surface border-port shadow-sm ring-1 ring-port/30'
                        : 'bg-paper border-line text-ink-2 hover:border-line-strong hover:text-ink'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Icon className="w-3.5 h-3.5" style={{ color: c.colorVar }} />
                      {item.idealCarrierId === c.id && (
                        <span className="font-mono text-[9px] uppercase text-port">Best</span>
                      )}
                    </div>
                    <div className="text-[11.5px] font-semibold text-ink mt-1.5 leading-tight">
                      {c.shortName.split(' ')[0]}
                    </div>
                    <div className="font-mono text-[10.5px] text-ink-3 mt-0.5">
                      {formatINR(opt.totalExpense)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stacked Cost Comparison */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-ink-3">
              <span>Freight vs. breach risk</span>
              <span className="flex items-center gap-2 normal-case tracking-normal">
                <span className="inline-flex items-center gap-1">
                  <i className="w-2 h-2 rounded-sm bg-express inline-block" /> Fee
                </span>
                <span className="inline-flex items-center gap-1">
                  <i className="w-2 h-2 rounded-sm bg-danger inline-block" /> Risk
                </span>
              </span>
            </div>

            <div className="bg-paper border border-line rounded-xl p-4 space-y-3.5">
              {item.options.map((opt) => {
                const isSelected = opt.carrierId === item.assignedCarrier.id;
                const feePct = (opt.shippingCost / maxTotal) * 100;
                const penPct = (opt.penaltyRisk / maxTotal) * 100;

                return (
                  <div key={opt.carrierId} className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className={`font-medium ${isSelected ? 'text-ink font-semibold' : 'text-ink-2'}`}>
                        {opt.carrierShort}
                        {isSelected && <span className="ml-1.5 font-mono text-[10px] text-port">● Active</span>}
                      </span>
                      <span className="font-mono font-semibold text-ink">
                        {formatINR(opt.totalExpense)}
                        <span className="text-[10.5px] text-ink-3 font-normal ml-1.5">
                          ({opt.deliveryTimeHours.toFixed(1)}h)
                        </span>
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-subtle overflow-hidden flex">
                      <div
                        className="h-full bg-express transition-all duration-500"
                        style={{ width: `${feePct}%` }}
                      />
                      <div
                        className="h-full bg-danger transition-all duration-500"
                        style={{ width: `${penPct}%` }}
                      />
                    </div>
                    <div className="flex justify-between font-mono text-[10px] text-ink-3">
                      <span>Freight {formatINR(opt.shippingCost)}</span>
                      <span>
                        Risk {formatINR(opt.penaltyRisk)} ({Math.round(opt.delayRisk * 100)}%)
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Penalty Sensitivity & Breakeven Chart */}
          <div className="space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-ink-3">
              Penalty breakeven curve
            </div>
            <SensitivityChart
              distanceKm={item.distanceKm}
              billableWeightKg={item.billableWeightKg}
              targetHours={item.targetHours}
              weatherCondition={weatherCondition}
              currentPenalty={penaltyPerHour}
              onSelectPenalty={onSelectPenalty}
            />
          </div>

          {/* Spec Grid */}
          <dl className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="bg-paper border border-line rounded-xl p-3">
              <dt className="text-[10.5px] text-ink-3 uppercase font-mono">Billable wt.</dt>
              <dd className="font-mono font-semibold text-ink mt-0.5 text-sm">
                {item.billableWeightKg} kg
              </dd>
              <dd className="text-[10.5px] text-ink-3 mt-0.5">
                Dead {item.weightKg}kg{item.volumetricWeightKg ? ` · Vol ${item.volumetricWeightKg}kg` : ''}
              </dd>
            </div>
            <div className="bg-paper border border-line rounded-xl p-3">
              <dt className="text-[10.5px] text-ink-3 uppercase font-mono">Order value</dt>
              <dd className="font-mono font-semibold text-ink mt-0.5 text-sm">
                {formatINR(item.orderValue)}
              </dd>
              {item.lengthCm && (
                <dd className="text-[10.5px] text-ink-3 mt-0.5 font-mono">
                  {item.lengthCm}×{item.widthCm}×{item.heightCm} cm
                </dd>
              )}
            </div>
          </dl>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-line bg-subtle/50 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onDelete(item.id)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-danger hover:bg-danger-soft transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remove waybill
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-ink text-paper text-xs font-semibold hover:opacity-90 transition-opacity"
          >
            Done
          </button>
        </div>
      </aside>
    </div>
  );
}
