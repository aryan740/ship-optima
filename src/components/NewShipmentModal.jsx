import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Search, Loader2, MapPin, CheckCircle2, AlertTriangle, Box } from 'lucide-react';
import { calculateRoadDistanceKm, formatINR } from '../data/carriers';
import { evaluateOptions, rankOptions } from '../engine/optimizer';
import { fetchDrivingDistanceKm } from '../engine/routing';

export default function NewShipmentModal({
  isOpen,
  strategy,
  penaltyPerHour,
  weatherCondition,
  onClose,
  onCreate,
}) {
  const [cityQuery, setCityQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [geocoded, setGeocoded] = useState(null);
  const [geoError, setGeoError] = useState('');

  const [weightKg, setWeightKg] = useState(10);
  const [hasDims, setHasDims] = useState(false);
  const [lengthCm, setLengthCm] = useState(40);
  const [widthCm, setWidthCm] = useState(30);
  const [heightCm, setHeightCm] = useState(30);
  const [targetHours, setTargetHours] = useState(24);
  const [orderValue, setOrderValue] = useState(4500);

  const timeoutRef = useRef(null);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    const onOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    const q = cityQuery.trim();
    if (!isOpen || q.length < 2) {
      setSuggestions([]);
      setIsDropdownOpen(false);
      setIsGeocoding(false);
      return;
    }
    if (geocoded && geocoded.shortName.toLowerCase() === q.toLowerCase()) return;

    setIsGeocoding(true);
    setGeoError('');
    if (timeoutRef.current) clearTimeout(timeoutRef.current);

    timeoutRef.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=5&q=${encodeURIComponent(q)}`
        );
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          setSuggestions(data);
          setIsDropdownOpen(true);
          setGeoError('');
        } else {
          setSuggestions([]);
          setIsDropdownOpen(true);
          setGeoError('No matching places found in India.');
        }
      } catch {
        setSuggestions([]);
        setIsDropdownOpen(false);
        setGeoError('Location lookup unavailable — check your connection.');
      } finally {
        setIsGeocoding(false);
      }
    }, 300);

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [cityQuery, geocoded, isOpen]);

  const volWeight = useMemo(() => {
    if (!hasDims) return null;
    return parseFloat(((Number(lengthCm) * Number(widthCm) * Number(heightCm)) / 5000).toFixed(1));
  }, [hasDims, lengthCm, widthCm, heightCm]);

  const billableWeightKg = useMemo(() => {
    if (!hasDims || !volWeight) return Number(weightKg);
    return Math.max(Number(weightKg), volWeight);
  }, [hasDims, weightKg, volWeight]);

  const quote = useMemo(() => {
    if (!geocoded) return null;
    const options = evaluateOptions({
      distanceKm: geocoded.calculatedKm,
      distanceSource: geocoded.distanceSource === 'osrm' ? 'osrm' : 'haversine',
      billableWeightKg,
      targetHours: Number(targetHours),
      penaltyPerHour,
      weatherCondition,
    });
    const best = rankOptions(options, strategy)[0];
    return { options, best };
  }, [geocoded, billableWeightKg, targetHours, penaltyPerHour, weatherCondition, strategy]);

  if (!isOpen) return null;

  const selectPlace = async (place) => {
    const lat = parseFloat(place.lat);
    const lon = parseFloat(place.lon);
    const shortName = place.name || place.display_name.split(',')[0];
    const estKm = calculateRoadDistanceKm(lat, lon);
    setCityQuery(shortName);
    setGeocoded({
      displayName: place.display_name,
      shortName,
      lat,
      lon,
      calculatedKm: estKm,
      distanceSource: 'estimating',
    });
    setSuggestions([]);
    setIsDropdownOpen(false);
    setGeoError('');

    const routed = await fetchDrivingDistanceKm(lat, lon);
    setGeocoded((prev) =>
      prev && prev.lat === lat && prev.lon === lon
        ? { ...prev, calculatedKm: routed.distanceKm, distanceSource: routed.source }
        : prev
    );
  };

  const handleSubmit = () => {
    if (!geocoded) return;
    onCreate({
      city: geocoded.displayName.split(',').slice(0, 2).join(','),
      cityNameOnly: geocoded.shortName,
      lat: geocoded.lat,
      lon: geocoded.lon,
      distanceKm: geocoded.calculatedKm,
      distanceSource: geocoded.distanceSource === 'osrm' ? 'osrm' : 'haversine',
      weightKg: Number(weightKg),
      lengthCm: hasDims ? Number(lengthCm) : null,
      widthCm: hasDims ? Number(widthCm) : null,
      heightCm: hasDims ? Number(heightCm) : null,
      volumetricWeightKg: volWeight,
      billableWeightKg,
      targetHours: Number(targetHours),
      orderValue: Number(orderValue) || 0,
      overrideCarrierId: null,
    });
    setCityQuery('');
    setGeocoded(null);
    setHasDims(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/40 dark:bg-black/65 backdrop-blur-[3px] flex items-center justify-center p-4 overflow-y-auto anim-fade"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Schedule custom shipment"
    >
      <div
        className="bg-surface border border-line rounded-2xl max-w-xl w-full shadow-lift overflow-hidden anim-modal my-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-line bg-subtle/50 flex items-center justify-between">
          <div>
            <h3 className="text-[18px] font-semibold tracking-tight text-ink">Schedule Waybill</h3>
            <p className="text-xs text-ink-3 mt-0.5">
              Origin: Delhi NCR Hub · live OpenStreetMap distance lookup
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg border border-line bg-surface text-ink-2 hover:text-ink transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* City Search */}
          <div className="space-y-1.5 relative" ref={dropdownRef}>
            <label className="text-[11px] font-mono uppercase tracking-wider text-ink-3 block">
              Destination city or town in India
            </label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
              <input
                type="text"
                autoFocus
                placeholder="Type Pune, Nagpur, Kochi, Guwahati…"
                value={cityQuery}
                onChange={(e) => {
                  setCityQuery(e.target.value);
                  if (geocoded) setGeocoded(null);
                }}
                className="w-full pl-9 pr-9 py-2.5 bg-paper border border-line rounded-xl text-sm text-ink placeholder-ink-3 focus:outline-none focus:border-port transition-colors"
              />
              {isGeocoding && (
                <Loader2 className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-port animate-spin" />
              )}
              {cityQuery && !isGeocoding && (
                <button
                  type="button"
                  onClick={() => {
                    setCityQuery('');
                    setGeocoded(null);
                    setSuggestions([]);
                    setGeoError('');
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {isDropdownOpen && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-surface border border-line-strong rounded-xl shadow-lift max-h-56 overflow-y-auto anim-fade">
                {suggestions.length > 0 ? (
                  suggestions.map((item, idx) => (
                    <button
                      key={item.place_id || idx}
                      type="button"
                      onClick={() => selectPlace(item)}
                      className="w-full p-3 text-left hover:bg-subtle/60 border-b border-line last:border-0 flex items-start gap-2.5 transition-colors"
                    >
                      <MapPin className="w-3.5 h-3.5 text-port shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-ink">
                          {item.name || item.display_name.split(',')[0]}
                        </div>
                        <div className="text-[11px] text-ink-3 truncate">
                          {item.display_name.split(',').slice(1, 3).join(', ')}
                        </div>
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="p-3 text-xs text-center text-ink-3">
                    No matching locations found in India.
                  </div>
                )}
              </div>
            )}

            {geocoded && (
              <div className="p-3 rounded-xl bg-eco-soft border border-eco/25 text-xs text-ink flex items-center gap-2.5 anim-fade">
                <CheckCircle2 className="w-4 h-4 text-eco shrink-0" />
                <div>
                  <span className="font-semibold">{geocoded.shortName}</span>
                  <span className="font-mono text-eco font-semibold ml-2">
                    {geocoded.calculatedKm} km{' '}
                    {geocoded.distanceSource === 'osrm'
                      ? 'driving (OSRM)'
                      : geocoded.distanceSource === 'estimating'
                      ? 'est. (checking road route…)'
                      : 'est. (1.25× Haversine)'}
                  </span>
                </div>
              </div>
            )}

            {geoError && !isDropdownOpen && (
              <div className="p-3 rounded-xl bg-danger-soft border border-danger/25 text-xs text-danger flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{geoError}</span>
              </div>
            )}
          </div>

          {/* Weight & Order Value */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-dashed border-line">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label className="font-mono uppercase text-[11px] text-ink-3">Dead weight</label>
                <span className="font-mono font-semibold text-port">{weightKg} kg</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="35"
                step="0.5"
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                className="so-slider"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-mono uppercase text-[11px] text-ink-3 block">
                Order value (₹)
              </label>
              <input
                type="number"
                min="500"
                step="100"
                value={orderValue}
                onChange={(e) => setOrderValue(Number(e.target.value))}
                className="w-full px-3 py-1.5 bg-paper border border-line rounded-lg font-mono text-xs text-ink focus:outline-none focus:border-port"
              />
            </div>
          </div>

          {/* Volumetric Toggle */}
          <div className="space-y-2.5">
            <label className="flex items-center justify-between bg-paper border border-line rounded-xl px-3.5 py-2.5 cursor-pointer text-xs">
              <span className="flex items-center gap-2 font-medium text-ink">
                <Box className="w-4 h-4 text-port" />
                Add box dimensions (IATA volumetric weight)
              </span>
              <input
                type="checkbox"
                checked={hasDims}
                onChange={(e) => setHasDims(e.target.checked)}
                className="w-4 h-4 accent-port cursor-pointer"
              />
            </label>

            {hasDims && (
              <div className="bg-paper border border-line rounded-xl p-3.5 space-y-2 anim-fade">
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    ['Length (cm)', lengthCm, setLengthCm],
                    ['Width (cm)', widthCm, setWidthCm],
                    ['Height (cm)', heightCm, setHeightCm],
                  ].map(([lbl, val, setter]) => (
                    <div key={lbl}>
                      <label className="text-[10px] font-mono uppercase text-ink-3 block mb-1">
                        {lbl}
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={val}
                        onChange={(e) => setter(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 bg-surface border border-line rounded-lg font-mono text-xs text-ink focus:outline-none focus:border-port"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex justify-between font-mono text-[11px] text-ink-2 pt-1">
                  <span>Volumetric: {volWeight} kg</span>
                  <span>
                    Billable: <strong className="text-port">{billableWeightKg} kg</strong>
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* SLA Selector */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-wider text-ink-3">
              Target delivery SLA
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[6, 12, 24, 48].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setTargetHours(h)}
                  className={`py-2 rounded-xl border font-mono text-xs font-semibold transition-all ${
                    targetHours === h
                      ? 'bg-port text-white border-port'
                      : 'bg-paper text-ink-2 border-line hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {h}h
                </button>
              ))}
            </div>
          </div>

          {/* Live Quote */}
          {quote && (
            <div className="bg-subtle/60 border border-line rounded-xl p-4 space-y-2.5 anim-fade">
              <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-ink-2">
                <span>Live lane quote</span>
                <span className="text-port font-semibold">Best: {quote.best.carrierShort}</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {quote.options.map((opt) => {
                  const isWinner = opt.carrierId === quote.best.carrierId;
                  return (
                    <div
                      key={opt.carrierId}
                      className={`p-2.5 rounded-xl border font-mono text-xs ${
                        isWinner
                          ? 'bg-surface border-port ring-1 ring-port/25'
                          : 'bg-paper border-line text-ink-2'
                      }`}
                    >
                      <div className="font-sans text-[11px] font-semibold text-ink">
                        {opt.carrierShort.split(' ')[0]}
                      </div>
                      <div className="font-semibold text-port mt-0.5">{formatINR(opt.totalExpense)}</div>
                      <div className="text-[10px] text-ink-3">{opt.deliveryTimeHours.toFixed(1)}h ETA</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-line bg-subtle/50 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-line bg-surface text-ink-2 hover:text-ink text-xs font-medium transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!geocoded || isGeocoding}
            onClick={handleSubmit}
            className="px-4 py-2 rounded-lg bg-port text-white disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold transition-all hover:opacity-90"
          >
            Add to manifest
          </button>
        </div>
      </div>
    </div>
  );
}
