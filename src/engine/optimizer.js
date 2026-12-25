import { CARRIERS, formatINR } from '../data/carriers';

export function evaluateOptions({ distanceKm, billableWeightKg, targetHours, penaltyPerHour, weatherCondition }) {
  return CARRIERS.map((c) => {
    const shippingCost = c.baseCostPerKg * billableWeightKg + c.costPerKm * distanceKm;
    const deliveryTimeHours = distanceKm / c.speed;
    const isLate = deliveryTimeHours > targetHours;
    const hoursLate = isLate ? deliveryTimeHours - targetHours : 0;
    const delayRisk = Math.min(1.0, c.baseDelayProb * weatherCondition);
    const penaltyRisk = isLate
      ? hoursLate * penaltyPerHour
      : delayRisk * penaltyPerHour * 0.5;
    const totalExpense = shippingCost + penaltyRisk;

    return {
      carrierId: c.id,
      carrierName: c.name,
      carrierShort: c.shortName,
      shippingCost,
      deliveryTimeHours,
      isLate,
      hoursLate,
      delayRisk,
      penaltyRisk,
      totalExpense,
    };
  });
}

export function rankOptions(options, strategy) {
  if (strategy === 'lowest_cost') {
    return [...options].sort((a, b) => a.shippingCost - b.shippingCost);
  }
  if (strategy === 'strict_sla') {
    const onTime = options
      .filter((o) => !o.isLate)
      .sort((a, b) => a.delayRisk - b.delayRisk || a.shippingCost - b.shippingCost);
    const late = options
      .filter((o) => o.isLate)
      .sort((a, b) => a.hoursLate - b.hoursLate || a.totalExpense - b.totalExpense);
    return [...onTime, ...late];
  }
  return [...options].sort((a, b) => a.totalExpense - b.totalExpense);
}

export function optimizeManifest(shipments, { strategy, penaltyPerHour, weatherCondition }) {
  if (!shipments || shipments.length === 0) {
    return {
      processedShipments: [],
      kpis: {
        totalOrders: 0,
        totalWeight: 0,
        totalSpend: 0,
        baselineSpend: 0,
        moneySaved: 0,
        roiPercent: 0,
        lateAvoided: 0,
        totalRerouted: 0,
        overrideCount: 0,
        onTimeRate: 100,
      },
      capacityCounts: { 'surface-eco': 0, 'express-road': 0, 'air-priority': 0 },
    };
  }

  let totalSpend = 0;
  let baselineSpend = 0;
  let defaultLateCount = 0;
  let optimizedLateCount = 0;
  let totalRerouted = 0;
  let overrideCount = 0;
  const capacityCounts = { 'surface-eco': 0, 'express-road': 0, 'air-priority': 0 };

  const processedShipments = shipments.map((order) => {
    const billableWeightKg = order.billableWeightKg || order.weightKg;
    const options = evaluateOptions({
      distanceKm: order.distanceKm,
      billableWeightKg,
      targetHours: order.targetHours,
      penaltyPerHour,
      weatherCondition,
    });

    const surface = options.find((o) => o.carrierId === 'surface-eco');
    baselineSpend += surface.totalExpense;
    if (surface.isLate || surface.delayRisk > 0.35) defaultLateCount += 1;

    const ranked = rankOptions(options, strategy);
    const ideal = ranked[0];

    let chosen = null;
    let isRerouted = false;
    let isManualOverride = false;

    if (order.overrideCarrierId) {
      const forced = options.find((o) => o.carrierId === order.overrideCarrierId);
      if (forced) {
        chosen = forced;
        isManualOverride = true;
        overrideCount += 1;
      }
    }

    if (!chosen) {
      for (const candidate of ranked) {
        const def = CARRIERS.find((c) => c.id === candidate.carrierId);
        if (capacityCounts[candidate.carrierId] < def.maxCapacity) {
          chosen = candidate;
          if (candidate.carrierId !== ideal.carrierId) {
            isRerouted = true;
            totalRerouted += 1;
          }
          break;
        }
      }
    }

    if (!chosen) {
      chosen = ranked[0];
      isRerouted = true;
    }

    const assignedCarrier = CARRIERS.find((c) => c.id === chosen.carrierId);
    capacityCounts[chosen.carrierId] += 1;
    totalSpend += chosen.totalExpense;
    if (chosen.isLate) optimizedLateCount += 1;

    let statusBadge = {
      key: 'ontime',
      label: 'On-time',
      className: 'bg-eco-soft text-eco border-eco/25',
    };
    if (chosen.isLate) {
      statusBadge = {
        key: 'late',
        label: `Late +${chosen.hoursLate.toFixed(1)}h`,
        className: 'bg-danger-soft text-danger border-danger/25',
      };
    } else if (chosen.delayRisk >= 0.25) {
      statusBadge = {
        key: 'warn',
        label: 'Risk watch',
        className: 'bg-warn-soft text-warn border-warn/25',
      };
    }

    let rationale = '';
    if (isManualOverride) {
      rationale = `Manually locked to ${assignedCarrier.shortName} by dispatcher override. Recommended auto choice was ${ideal.carrierShort} (${formatINR(ideal.totalExpense)}).`;
    } else if (isRerouted) {
      rationale = `${ideal.carrierShort} reached fleet capacity, so dispatch rerouted this lane to ${assignedCarrier.shortName} (${formatINR(chosen.totalExpense)} total).`;
    } else if (chosen.carrierId === 'air-priority') {
      rationale = surface.isLate
        ? `Air Priority avoids a ${surface.hoursLate.toFixed(1)}h Surface breach (${formatINR(surface.penaltyRisk)} risk penalty vs ${formatINR(chosen.shippingCost)} air freight).`
        : `Air Priority selected for the lowest combined breach risk on a tight ${order.targetHours}h window.`;
    } else if (chosen.carrierId === 'express-road') {
      rationale = `Express Road balances a ${chosen.deliveryTimeHours.toFixed(1)}h transit window with lower freight than air cargo.`;
    } else {
      rationale = `Surface Eco clears the ${order.targetHours}h deadline with the lowest total lane expense.`;
    }

    return {
      ...order,
      billableWeightKg,
      options,
      idealCarrierId: ideal.carrierId,
      assignedCarrier,
      assignedCalc: chosen,
      statusBadge,
      isRerouted,
      isManualOverride,
      plainExplanation: rationale,
      surfaceAlternative: surface,
    };
  });

  const totalOrders = shipments.length;
  const totalWeight = shipments.reduce((sum, s) => sum + (s.billableWeightKg || s.weightKg), 0);
  const moneySaved = Math.max(0, baselineSpend - totalSpend);
  const roiPercent = totalSpend > 0 ? Number(((moneySaved / totalSpend) * 100).toFixed(1)) : 0;
  const lateAvoided = Math.max(0, defaultLateCount - optimizedLateCount);
  const onTimeRate = Math.round(((totalOrders - optimizedLateCount) / totalOrders) * 100);

  return {
    processedShipments,
    kpis: {
      totalOrders,
      totalWeight,
      totalSpend,
      baselineSpend,
      moneySaved,
      roiPercent,
      lateAvoided,
      totalRerouted,
      overrideCount,
      onTimeRate,
    },
    capacityCounts,
  };
}

export function computeSensitivityCurve({
  distanceKm,
  billableWeightKg,
  targetHours,
  weatherCondition,
  minPenalty = 150,
  maxPenalty = 2000,
  step = 50,
}) {
  const points = [];
  const crossovers = [];
  let prevWinnerId = null;

  for (let p = minPenalty; p <= maxPenalty; p += step) {
    const opts = evaluateOptions({
      distanceKm,
      billableWeightKg,
      targetHours,
      penaltyPerHour: p,
      weatherCondition,
    });
    const winner = rankOptions(opts, 'balanced')[0];
    if (prevWinnerId && prevWinnerId !== winner.carrierId) {
      crossovers.push({
        penalty: p,
        fromCarrierId: prevWinnerId,
        toCarrierId: winner.carrierId,
        toCarrierShort: winner.carrierShort,
        totalExpense: winner.totalExpense,
      });
    }
    prevWinnerId = winner.carrierId;
    points.push({
      penalty: p,
      winnerId: winner.carrierId,
      costs: Object.fromEntries(opts.map((o) => [o.carrierId, o.totalExpense])),
    });
  }

  return { points, crossovers };
}

export function exportManifestCSV(processedShipments) {
  const headers = [
    'Waybill ID',
    'Origin Hub',
    'Destination',
    'Distance (km)',
    'Actual Weight (kg)',
    'Billable Weight (kg)',
    'Order Value (INR)',
    'Target SLA (hrs)',
    'Carrier',
    'Mode',
    'Freight Fee (INR)',
    'Risk Penalty (INR)',
    'Total Expense (INR)',
    'Status',
  ];

  const rows = processedShipments.map((s) => [
    s.id,
    '"Delhi NCR Hub"',
    `"${String(s.city).replace(/"/g, '""')}"`,
    s.distanceKm,
    s.weightKg,
    s.billableWeightKg,
    s.orderValue,
    s.targetHours,
    `"${s.assignedCarrier.name}"`,
    s.isManualOverride ? 'Manual Override' : s.isRerouted ? 'Capacity Reroute' : 'Auto',
    s.assignedCalc.shippingCost.toFixed(2),
    s.assignedCalc.penaltyRisk.toFixed(2),
    s.assignedCalc.totalExpense.toFixed(2),
    `"${s.statusBadge.label}"`,
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `shipoptima-manifest-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
