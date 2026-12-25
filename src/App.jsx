import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  RefreshCw,
  Download,
  Sun,
  Moon,
  Monitor,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import {
  DELHI_HUB,
  formatINR,
  generateSampleShipments,
} from './data/carriers';
import { exportManifestCSV, optimizeManifest } from './engine/optimizer';
import AnimatedNumber from './components/AnimatedNumber';
import IndiaCorridorMap from './components/IndiaCorridorMap';
import ControlRail from './components/ControlRail';
import DispatchTable from './components/DispatchTable';
import ShipmentDrawer from './components/ShipmentDrawer';
import NewShipmentModal from './components/NewShipmentModal';

export default function App() {
  // Theme: 'light' | 'dark' | 'system'
  const [theme, setTheme] = useState(() => localStorage.getItem('shipoptima-theme') || 'light');

  useEffect(() => {
    localStorage.setItem('shipoptima-theme', theme);
    const root = document.documentElement;
    const apply = (dark) => root.classList.toggle('dark', dark);

    if (theme === 'dark') {
      apply(true);
    } else if (theme === 'light') {
      apply(false);
    } else {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      apply(mq.matches);
      const handler = (e) => apply(e.matches);
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
  }, [theme]);

  // Shipments with safe localStorage recovery
  const [shipments, setShipments] = useState(() => {
    try {
      const raw = localStorage.getItem('shipoptima-shipments');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fall through to sample generation
    }
    return generateSampleShipments(24, 101);
  });

  const [nextIndex, setNextIndex] = useState(() => {
    const saved = parseInt(localStorage.getItem('shipoptima-next-index') || '', 10);
    return Number.isFinite(saved) ? saved : 125;
  });

  useEffect(() => {
    try {
      localStorage.setItem('shipoptima-shipments', JSON.stringify(shipments));
      localStorage.setItem('shipoptima-next-index', String(nextIndex));
    } catch {
      // ignore storage quota failures
    }
  }, [shipments, nextIndex]);

  // Controls
  const [strategy, setStrategy] = useState(() => localStorage.getItem('shipoptima-strategy') || 'balanced');
  const [penaltyPerHour, setPenaltyPerHour] = useState(() => {
    const saved = Number(localStorage.getItem('shipoptima-penalty'));
    return Number.isFinite(saved) && saved >= 150 ? saved : 500;
  });
  const [weatherCondition, setWeatherCondition] = useState(() => {
    const saved = Number(localStorage.getItem('shipoptima-weather'));
    return Number.isFinite(saved) && saved >= 1 ? saved : 1.2;
  });

  useEffect(() => {
    localStorage.setItem('shipoptima-strategy', strategy);
    localStorage.setItem('shipoptima-penalty', String(penaltyPerHour));
    localStorage.setItem('shipoptima-weather', String(weatherCondition));
  }, [strategy, penaltyPerHour, weatherCondition]);

  // Table state
  const [searchQuery, setSearchQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('totalExpense');
  const [sortDir, setSortDir] = useState('desc');
  const [selectedId, setSelectedId] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Subtle optimizing pulse & toast
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [toast, setToast] = useState('');
  const [undoItem, setUndoItem] = useState(null);

  const pulseEngine = () => {
    setIsOptimizing(true);
    window.clearTimeout(pulseEngine._t);
    pulseEngine._t = window.setTimeout(() => setIsOptimizing(false), 260);
  };

  const notify = (msg, options = {}) => {
    setToast(msg);
    setUndoItem(options.undo || null);
    window.clearTimeout(notify._t);
    notify._t = window.setTimeout(() => {
      setToast('');
      setUndoItem(null);
    }, options.duration || 2800);
  };

  const manifest = useMemo(
    () => optimizeManifest(shipments, { strategy, penaltyPerHour, weatherCondition }),
    [shipments, strategy, penaltyPerHour, weatherCondition]
  );

  const visibleShipments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = manifest.processedShipments.filter((s) => {
      if (q && !s.id.toLowerCase().includes(q) && !s.city.toLowerCase().includes(q)) return false;
      if (riskFilter === 'LATE') return s.assignedCalc.isLate;
      if (riskFilter === 'AIR') return s.assignedCarrier.id === 'air-priority';
      if (riskFilter === 'REROUTED') return s.isRerouted;
      if (riskFilter === 'OVERRIDE') return s.isManualOverride;
      return true;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      if (sortBy === 'id') return a.id.localeCompare(b.id) * mult;
      if (sortBy === 'distanceKm') return (a.distanceKm - b.distanceKm) * mult;
      if (sortBy === 'targetHours') return (a.targetHours - b.targetHours) * mult;
      return (a.assignedCalc.totalExpense - b.assignedCalc.totalExpense) * mult;
    });
    return list;
  }, [manifest.processedShipments, searchQuery, riskFilter, sortBy, sortDir]);

  const selectedItem = useMemo(
    () => (selectedId ? manifest.processedShipments.find((s) => s.id === selectedId) || null : null),
    [selectedId, manifest.processedShipments]
  );

  const handleSort = (col) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'distanceKm' || col === 'totalExpense' ? 'desc' : 'asc');
    }
  };

  const handleApplyPreset = (preset) => {
    setStrategy(preset.strategy);
    setPenaltyPerHour(preset.penaltyPerHour);
    setWeatherCondition(preset.weatherCondition);
    pulseEngine();
    notify(`Applied scenario: ${preset.label}`);
  };

  const handleCreateShipment = (payload) => {
    const newId = `WB-${nextIndex}`;
    setShipments((prev) => [
      {
        ...payload,
        id: newId,
        isCustom: true,
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
      ...prev,
    ]);
    setNextIndex((i) => i + 1);
    setSelectedId(newId);
    pulseEngine();
    notify(`Scheduled ${newId} to ${payload.cityNameOnly}`);
  };

  const handleAddBatch = () => {
    const batch = generateSampleShipments(15, nextIndex);
    setShipments((prev) => [...prev, ...batch]);
    setNextIndex((i) => i + 15);
    pulseEngine();
    notify('Added 15 sample waybills from Delhi Hub');
  };

  const handleReset = () => {
    setShipments(generateSampleShipments(24, 101));
    setNextIndex(125);
    setSelectedId(null);
    pulseEngine();
    notify('Reset manifest to 24 fresh waybills');
  };

  const handleOverrideCarrier = (id, carrierId) => {
    setShipments((prev) =>
      prev.map((s) => (s.id === id ? { ...s, overrideCarrierId: carrierId } : s))
    );
    pulseEngine();
    notify(carrierId ? `Locked ${id} carrier override` : `Returned ${id} to auto routing`);
  };

  const handleDeleteShipment = (id) => {
    const idx = shipments.findIndex((s) => s.id === id);
    if (idx === -1) return;
    const removed = shipments[idx];
    setShipments((prev) => prev.filter((s) => s.id !== id));
    if (selectedId === id) setSelectedId(null);
    pulseEngine();
    notify(`Removed ${id}`, {
      duration: 5200,
      undo: { item: removed, index: idx },
    });
  };

  const handleUndoDelete = () => {
    if (!undoItem) return;
    const { item, index } = undoItem;
    setShipments((prev) => {
      if (prev.some((s) => s.id === item.id)) return prev;
      const copy = [...prev];
      copy.splice(Math.min(index, copy.length), 0, item);
      return copy;
    });
    setUndoItem(null);
    setToast(`Restored ${item.id}`);
    pulseEngine();
    window.clearTimeout(notify._t);
    notify._t = window.setTimeout(() => setToast(''), 2200);
  };

  const { kpis } = manifest;
  const themeButtons = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'Auto', icon: Monitor },
  ];

  return (
    <div className="min-h-screen pb-16">
      {/* Masthead */}
      <header className="sticky top-0 z-30 bg-surface/90 backdrop-blur-md border-b border-line">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-port text-white flex items-center justify-center shadow-sm">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 17L12 5l7 12" />
                <circle cx="12" cy="17.5" r="2.2" fill="#fb923c" stroke="none" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-[18px] font-bold tracking-tight leading-none text-ink">
                  ShipOptima
                </h1>
                {isOptimizing && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-port">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    updating
                  </span>
                )}
              </div>
              <p className="text-[11.5px] text-ink-3 mt-1 font-mono">
                {DELHI_HUB.name} Hub · {kpis.totalOrders} active waybills
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Theme toggle */}
            <div className="inline-flex items-center bg-subtle border border-line rounded-xl p-[3px]">
              {themeButtons.map((t) => {
                const Icon = t.icon;
                const active = theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTheme(t.id)}
                    title={`${t.label} theme`}
                    className={`px-2 py-1.5 rounded-lg inline-flex items-center gap-1 text-[11.5px] transition-all ${
                      active
                        ? 'bg-surface text-ink shadow-sm font-medium'
                        : 'text-ink-3 hover:text-ink'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleAddBatch}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-line bg-surface hover:border-line-strong text-ink-2 hover:text-ink text-xs font-medium transition-all"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">+15 sample</span>
            </button>

            <button
              type="button"
              onClick={() => {
                exportManifestCSV(manifest.processedShipments);
                notify(`Exported ${manifest.processedShipments.length} waybills to CSV`);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-line bg-surface hover:border-line-strong text-ink-2 hover:text-ink text-xs font-medium transition-all"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-port text-white hover:opacity-90 active:scale-[0.98] text-xs font-semibold shadow-sm transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>New shipment</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Editorial Hero KPI Band */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch anim-rise">
          <div className="lg:col-span-5 flex flex-col justify-end py-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.09em] text-port">
              Freight vs. SLA Risk Ledger
            </span>
            <h2 className="text-[clamp(24px,3vw,32px)] font-bold tracking-tight leading-[1.12] text-ink mt-2">
              Dispatch allocation tuned to real breach cost.
            </h2>
            <p className="text-[13.5px] text-ink-2 mt-2.5 max-w-[46ch] leading-relaxed">
              Weigh highway freight against contractual penalties of{' '}
              <span className="font-mono text-ink">₹{penaltyPerHour}/hr</span> under{' '}
              <span className="font-mono text-ink">{weatherCondition.toFixed(1)}×</span>{' '}
              corridor delay risk across India.
            </p>
          </div>

          <div className="lg:col-span-7 bg-surface border border-line rounded-2xl p-5 sm:p-6 shadow-card flex flex-col justify-between">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-5">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-ink-3">
                  Total spend
                </div>
                <div className="text-[24px] font-bold tracking-tight text-ink leading-tight mt-1.5">
                  <AnimatedNumber value={kpis.totalSpend} formatter={formatINR} />
                </div>
                <div className="text-[11px] text-ink-3 mt-1 font-mono line-through">
                  {formatINR(kpis.baselineSpend)}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-ink-3">
                  Saved vs. eco
                </div>
                <div className="text-[24px] font-bold tracking-tight text-eco leading-tight mt-1.5">
                  <AnimatedNumber value={kpis.moneySaved} formatter={formatINR} />
                </div>
                <div className="text-[11px] font-mono text-eco mt-1">
                  +{kpis.roiPercent}% net ROI
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-ink-3">
                  On-time rate
                </div>
                <div className="text-[24px] font-bold tracking-tight text-ink leading-tight mt-1.5">
                  <AnimatedNumber value={kpis.onTimeRate} formatter={(v) => `${Math.round(v)}%`} />
                </div>
                <div className="text-[11px] text-ink-3 mt-1 font-mono">
                  {kpis.lateAvoided} breaches saved
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-ink-3">
                  Billable load
                </div>
                <div className="text-[24px] font-bold tracking-tight text-ink leading-tight mt-1.5">
                  <AnimatedNumber value={kpis.totalWeight} formatter={(v) => `${Math.round(v)}`} />
                  <span className="text-sm font-medium text-ink-3 ml-0.5">kg</span>
                </div>
                <div className="text-[11px] text-ink-3 mt-1 font-mono">
                  {kpis.totalRerouted} rerouted · {kpis.overrideCount} locked
                </div>
              </div>
            </div>

            <div className="mt-5 pt-3.5 border-t border-dashed border-line flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-ink-3">
              <span>Optimal = min(Freight Fee + Delay Risk × Penalty)</span>
              <span>Billable = max(Dead, L×W×H / 5000)</span>
            </div>
          </div>
        </section>

        {/* Map + Control Rail + Manifest */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 space-y-4 anim-rise anim-d1">
            <IndiaCorridorMap
              shipments={manifest.processedShipments}
              selectedId={selectedId}
              onSelectShipment={(s) => setSelectedId(s.id)}
            />
            <ControlRail
              strategy={strategy}
              penaltyPerHour={penaltyPerHour}
              weatherCondition={weatherCondition}
              capacityCounts={manifest.capacityCounts}
              onStrategyChange={(v) => {
                setStrategy(v);
                pulseEngine();
              }}
              onPenaltyChange={(v) => {
                setPenaltyPerHour(v);
                pulseEngine();
              }}
              onWeatherChange={(v) => {
                setWeatherCondition(v);
                pulseEngine();
              }}
              onApplyPreset={handleApplyPreset}
            />
          </div>

          <div className="lg:col-span-8 anim-rise anim-d2">
            <DispatchTable
              allShipments={manifest.processedShipments}
              shipments={visibleShipments}
              searchQuery={searchQuery}
              riskFilter={riskFilter}
              sortBy={sortBy}
              sortDir={sortDir}
              onSearchChange={setSearchQuery}
              onFilterChange={setRiskFilter}
              onSortChange={handleSort}
              onSelect={(s) => setSelectedId(s.id)}
              onReset={handleReset}
            />
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 mt-10 pt-5 border-t border-line flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
        <span>ShipOptima · Dynamic carrier &amp; SLA dispatch workbench</span>
        <span className="font-mono">Delhi NCR Hub · OpenStreetMap Nominatim</span>
      </footer>

      {/* Toast */}
      {toast && (
        <div
          className="fixed bottom-6 left-1/2 z-50 bg-ink text-white dark:text-zinc-950 px-4 py-2.5 rounded-full shadow-lift text-xs font-medium inline-flex items-center gap-3 anim-toast"
          role="status"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-eco" />
            <span>{toast}</span>
          </span>
          {undoItem && (
            <button
              type="button"
              onClick={handleUndoDelete}
              className="px-2 py-0.5 rounded-full bg-white/15 dark:bg-black/15 hover:bg-white/25 dark:hover:bg-black/25 font-semibold text-white dark:text-zinc-950 transition-colors"
            >
              Undo
            </button>
          )}
        </div>
      )}

      {/* Breakdown & Override Drawer */}
      <ShipmentDrawer
        item={selectedItem}
        penaltyPerHour={penaltyPerHour}
        weatherCondition={weatherCondition}
        onSelectPenalty={(val) => {
          setPenaltyPerHour(val);
          pulseEngine();
        }}
        onClose={() => setSelectedId(null)}
        onOverrideCarrier={handleOverrideCarrier}
        onDelete={handleDeleteShipment}
      />

      {/* Custom Shipment Modal */}
      <NewShipmentModal
        isOpen={isModalOpen}
        strategy={strategy}
        penaltyPerHour={penaltyPerHour}
        weatherCondition={weatherCondition}
        onClose={() => setIsModalOpen(false)}
        onCreate={handleCreateShipment}
      />
    </div>
  );
}
