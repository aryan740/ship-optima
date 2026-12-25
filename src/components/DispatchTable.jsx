import React, { useEffect, useRef, useState } from 'react';
import { Search, Clock, ChevronRight, ArrowUpDown, ArrowUp, ArrowDown, RotateCcw, Lock } from 'lucide-react';
import { formatINR } from '../data/carriers';

const FILTERS = [
  { id: 'ALL', label: 'All' },
  { id: 'LATE', label: 'Late' },
  { id: 'AIR', label: 'Air' },
  { id: 'REROUTED', label: 'Rerouted' },
  { id: 'OVERRIDE', label: 'Locked' },
];

export default function DispatchTable({
  allShipments,
  shipments,
  searchQuery,
  riskFilter,
  sortBy,
  sortDir,
  onSearchChange,
  onFilterChange,
  onSortChange,
  onSelect,
  onReset,
}) {
  const tabsRef = useRef(null);
  const [pill, setPill] = useState({ width: 0, x: 0 });

  const counts = {
    ALL: allShipments.length,
    LATE: allShipments.filter((s) => s.assignedCalc.isLate).length,
    AIR: allShipments.filter((s) => s.assignedCarrier.id === 'air-priority').length,
    REROUTED: allShipments.filter((s) => s.isRerouted).length,
    OVERRIDE: allShipments.filter((s) => s.isManualOverride).length,
  };

  useEffect(() => {
    const syncPill = () => {
      if (!tabsRef.current) return;
      const active = tabsRef.current.querySelector(`[data-filter="${riskFilter}"]`);
      if (active) {
        setPill({ width: active.offsetWidth, x: active.offsetLeft - 3 });
      }
    };
    syncPill();
    window.addEventListener('resize', syncPill);
    return () => window.removeEventListener('resize', syncPill);
  }, [riskFilter, allShipments.length]);

  const sortHeader = (key, label, align = 'left') => {
    const active = sortBy === key;
    const Icon = !active ? ArrowUpDown : sortDir === 'asc' ? ArrowUp : ArrowDown;
    return (
      <th className={`py-3 px-4 ${align === 'right' ? 'text-right' : 'text-left'}`}>
        <button
          type="button"
          onClick={() => onSortChange(key)}
          className={`inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wider transition-colors ${
            active ? 'text-port' : 'text-ink-3 hover:text-ink'
          }`}
        >
          <span>{label}</span>
          <Icon className={`w-3 h-3 ${active ? 'opacity-100' : 'opacity-40'}`} />
        </button>
      </th>
    );
  };

  return (
    <div className="bg-surface border border-line rounded-2xl shadow-card overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 border-b border-line flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          ref={tabsRef}
          className="relative inline-flex items-center bg-subtle border border-line p-[3px] rounded-xl gap-0.5 overflow-x-auto max-w-full"
          role="tablist"
          aria-label="Filter dispatch manifest"
        >
          <div
            className="absolute top-[3px] bottom-[3px] left-[3px] rounded-lg bg-surface shadow-sm transition-all duration-300 pointer-events-none"
            style={{ width: `${pill.width}px`, transform: `translateX(${pill.x}px)` }}
          />
          {FILTERS.map((f) => {
            const active = riskFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                data-filter={f.id}
                role="tab"
                aria-selected={active}
                onClick={() => onFilterChange(f.id)}
                className={`relative z-10 px-2.5 py-1.5 rounded-lg text-[12px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
                  active ? 'text-ink font-semibold' : 'text-ink-2 hover:text-ink'
                }`}
              >
                <span>{f.label}</span>
                <span className={`font-mono text-[10px] ${active ? 'text-port' : 'text-ink-3'}`}>
                  {counts[f.id]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 lg:w-56">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
            <input
              type="search"
              placeholder="Search waybill or city…"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-paper border border-line rounded-lg text-xs text-ink placeholder-ink-3 focus:outline-none focus:border-port transition-colors"
            />
          </div>
          <button
            type="button"
            onClick={onReset}
            title="Reset sample manifest"
            className="p-1.5 rounded-lg border border-line bg-paper text-ink-2 hover:text-ink hover:border-line-strong transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[720px]">
          <thead>
            <tr className="bg-subtle/70 border-b border-line">
              {sortHeader('id', 'Waybill')}
              {sortHeader('distanceKm', 'Corridor')}
              {sortHeader('targetHours', 'SLA')}
              <th className="py-3 px-4 text-[10.5px] font-semibold uppercase tracking-wider text-ink-3">
                Carrier
              </th>
              <th className="py-3 px-4 text-[10.5px] font-semibold uppercase tracking-wider text-ink-3">
                Status
              </th>
              {sortHeader('totalExpense', 'Total cost', 'right')}
              <th className="py-3 px-3 w-10" />
            </tr>
          </thead>

          <tbody className="divide-y divide-line text-[12.5px]">
            {shipments.length === 0 ? (
              <tr>
                <td colSpan="7" className="py-12 text-center text-ink-3 text-sm space-y-2">
                  <div>No shipments match this filter.</div>
                  <button
                    type="button"
                    onClick={() => {
                      onSearchChange('');
                      onFilterChange('ALL');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-line bg-paper text-port hover:bg-port-soft text-xs font-medium transition-colors"
                  >
                    Clear filters
                  </button>
                </td>
              </tr>
            ) : (
              shipments.map((order) => {
                const CarrierIcon = order.assignedCarrier.icon;
                const calc = order.assignedCalc;
                return (
                  <tr
                    key={order.id}
                    onClick={() => onSelect(order)}
                    className="group cursor-pointer hover:bg-subtle/45 transition-colors"
                  >
                    <td className="py-3 px-4 relative">
                      <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-port opacity-0 group-hover:opacity-100 transition-opacity" />
                      <div className="font-mono font-semibold text-ink group-hover:text-port transition-colors flex items-center gap-1.5">
                        <span>{order.id}</span>
                        {order.isManualOverride && (
                          <Lock className="w-3 h-3 text-warn" title="Manual override" />
                        )}
                      </div>
                      <div className="text-[11px] text-ink-3 truncate max-w-[165px]">
                        {order.city}
                      </div>
                    </td>

                    <td className="py-3 px-4 font-mono text-ink-2">
                      <div className="text-ink">{order.distanceKm} km</div>
                      <div className="text-[10.5px] text-ink-3">
                        {order.billableWeightKg} kg
                        {order.volumetricWeightKg > order.weightKg ? ' (vol)' : ''}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-subtle border border-line font-mono text-[11px] text-ink-2">
                        <Clock className="w-3 h-3 text-ink-3" />
                        {order.targetHours}h
                      </span>
                    </td>

                    <td className="py-3 px-4">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11.5px] font-medium ${order.assignedCarrier.badgeClass}`}>
                        <CarrierIcon className="w-3.5 h-3.5" />
                        {order.assignedCarrier.shortName}
                      </span>
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex flex-col items-start gap-1">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${order.statusBadge.className}`}>
                          {order.statusBadge.label}
                        </span>
                        {order.isRerouted && !order.isManualOverride && (
                          <span className="text-[10px] font-mono text-warn">
                            Cap. reroute
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right font-mono">
                      <div className="font-semibold text-ink">{formatINR(calc.totalExpense)}</div>
                      <div className="text-[10.5px] text-ink-3">
                        Fee {formatINR(calc.shippingCost)}
                      </div>
                    </td>

                    <td className="py-3 px-3 text-center">
                      <ChevronRight className="w-4 h-4 text-ink-3 group-hover:text-port group-hover:translate-x-0.5 transition-all" />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="px-4 py-2.5 border-t border-line bg-subtle/40 flex items-center justify-between text-[11px] text-ink-3 font-mono">
        <span>Showing {shipments.length} of {allShipments.length} waybills</span>
        <span>Click any row for breakdown &amp; manual override</span>
      </div>
    </div>
  );
}
