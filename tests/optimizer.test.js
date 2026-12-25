import { describe, it, expect } from 'vitest';
import { calculateRoadDistanceKm, DELHI_HUB } from '../src/data/carriers';
import {
  evaluateOptions,
  rankOptions,
  optimizeManifest,
  computeSensitivityCurve,
} from '../src/engine/optimizer';

describe('Distance & carrier evaluation', () => {
  it('computes realistic Delhi → Mumbai road distance above straight-line distance', () => {
    const km = calculateRoadDistanceKm(19.076, 72.8777, DELHI_HUB.lat, DELHI_HUB.lon);
    expect(km).toBeGreaterThan(1300);
    expect(km).toBeLessThan(1600);
  });

  it('enforces a minimum 50 km distance floor for near-hub coordinates', () => {
    expect(calculateRoadDistanceKm(DELHI_HUB.lat, DELHI_HUB.lon)).toBe(50);
  });

  it('calculates higher delay risk under severe weather capped at 100%', () => {
    const clear = evaluateOptions({
      distanceKm: 1200,
      billableWeightKg: 10,
      targetHours: 24,
      penaltyPerHour: 500,
      weatherCondition: 1.0,
    });
    const storm = evaluateOptions({
      distanceKm: 1200,
      billableWeightKg: 10,
      targetHours: 24,
      penaltyPerHour: 500,
      weatherCondition: 2.5,
    });
    const ecoClear = clear.find((o) => o.carrierId === 'surface-eco');
    const ecoStorm = storm.find((o) => o.carrierId === 'surface-eco');
    expect(ecoStorm.delayRisk).toBeGreaterThan(ecoClear.delayRisk);
    expect(ecoStorm.delayRisk).toBeLessThanOrEqual(1);
  });
});

describe('Strategy ranking', () => {
  const options = evaluateOptions({
    distanceKm: 1400,
    billableWeightKg: 12,
    targetHours: 12,
    penaltyPerHour: 1200,
    weatherCondition: 1.5,
  });

  it('lowest_cost picks the cheapest freight fee regardless of SLA breach', () => {
    const best = rankOptions(options, 'lowest_cost')[0];
    expect(best.carrierId).toBe('surface-eco');
  });

  it('strict_sla picks an on-time carrier when one meets the target', () => {
    const best = rankOptions(options, 'strict_sla')[0];
    expect(best.isLate).toBe(false);
    expect(best.carrierId).toBe('air-priority');
  });

  it('balanced minimizes freight + SLA penalty combined', () => {
    const ranked = rankOptions(options, 'balanced');
    expect(ranked[0].totalExpense).toBeLessThanOrEqual(ranked[1].totalExpense);
    expect(ranked[1].totalExpense).toBeLessThanOrEqual(ranked[2].totalExpense);
  });
});

describe('Manifest optimization', () => {
  it('handles empty manifests safely', () => {
    const result = optimizeManifest([], {
      strategy: 'balanced',
      penaltyPerHour: 500,
      weatherCondition: 1.0,
    });
    expect(result.processedShipments).toEqual([]);
    expect(result.kpis.totalOrders).toBe(0);
    expect(result.kpis.onTimeRate).toBe(100);
  });

  it('reroutes lanes when preferred carrier reaches slot capacity', () => {
    const airHeavy = Array.from({ length: 8 }, (_, idx) => ({
      id: `WB-T${idx}`,
      city: 'Mumbai, Maharashtra',
      cityNameOnly: 'Mumbai',
      distanceKm: 1440,
      weightKg: 8,
      billableWeightKg: 8,
      targetHours: 6,
      orderValue: 15000,
    }));
    const res = optimizeManifest(airHeavy, {
      strategy: 'strict_sla',
      penaltyPerHour: 1500,
      weatherCondition: 1.5,
    });
    expect(res.capacityCounts['air-priority']).toBe(6);
    expect(res.kpis.totalRerouted).toBeGreaterThanOrEqual(2);
  });

  it('respects manual dispatcher carrier overrides', () => {
    const order = {
      id: 'WB-OVR',
      city: 'Bengaluru, Karnataka',
      cityNameOnly: 'Bengaluru',
      distanceKm: 2180,
      weightKg: 5,
      billableWeightKg: 5,
      targetHours: 6,
      orderValue: 20000,
      overrideCarrierId: 'surface-eco',
    };
    const res = optimizeManifest([order], {
      strategy: 'strict_sla',
      penaltyPerHour: 2000,
      weatherCondition: 2.0,
    });
    expect(res.processedShipments[0].assignedCarrier.id).toBe('surface-eco');
    expect(res.processedShipments[0].isManualOverride).toBe(true);
    expect(res.kpis.overrideCount).toBe(1);
  });
});

describe('Penalty sensitivity curve', () => {
  it('detects carrier breakeven crossover points as hourly penalty rises', () => {
    const { points, crossovers } = computeSensitivityCurve({
      distanceKm: 1400,
      billableWeightKg: 10,
      targetHours: 24,
      weatherCondition: 1.2,
      minPenalty: 150,
      maxPenalty: 2000,
      step: 50,
    });
    expect(points.length).toBeGreaterThan(20);
    expect(crossovers.length).toBeGreaterThanOrEqual(1);
    expect(crossovers[0].penalty).toBeGreaterThan(150);
    expect(crossovers[0].toCarrierId).not.toBe(crossovers[0].fromCarrierId);
  });
});
