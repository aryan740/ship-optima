import { Truck, Zap, Plane } from 'lucide-react';

export const DELHI_HUB = {
  name: 'Delhi NCR',
  lat: 28.6139,
  lon: 77.2090,
};

export const CARRIERS = [
  {
    id: 'surface-eco',
    name: 'Surface Eco Trucking',
    shortName: 'Surface Eco',
    description: 'Highway line-haul fleet for non-urgent bulk lanes',
    baseCostPerKg: 8,
    costPerKm: 1.5,
    speed: 35,
    baseDelayProb: 0.20,
    maxCapacity: 20,
    colorVar: 'var(--eco)',
    badgeClass: 'bg-eco-soft text-eco border-eco/25',
    barClass: 'bg-eco',
    icon: Truck,
  },
  {
    id: 'express-road',
    name: 'Express Road Shipping',
    shortName: 'Express Road',
    description: 'Interstate express vans balanced for regional SLAs',
    baseCostPerKg: 18,
    costPerKm: 3.2,
    speed: 65,
    baseDelayProb: 0.08,
    maxCapacity: 10,
    colorVar: 'var(--express)',
    badgeClass: 'bg-express-soft text-express border-express/25',
    barClass: 'bg-express',
    icon: Zap,
  },
  {
    id: 'air-priority',
    name: 'Air Priority Express',
    shortName: 'Air Priority',
    description: 'Next-flight-out air cargo for tight breach windows',
    baseCostPerKg: 50,
    costPerKm: 6.5,
    speed: 450,
    baseDelayProb: 0.02,
    maxCapacity: 6,
    colorVar: 'var(--air)',
    badgeClass: 'bg-air-soft text-air border-air/25',
    barClass: 'bg-air',
    icon: Plane,
  },
];

export const SCENARIO_PRESETS = [
  {
    id: 'clear',
    label: 'Clear Day',
    note: 'Standard transit',
    strategy: 'balanced',
    penaltyPerHour: 350,
    weatherCondition: 1.0,
  },
  {
    id: 'monsoon',
    label: 'Monsoon Surge',
    note: '2.1× delay risk',
    strategy: 'balanced',
    penaltyPerHour: 800,
    weatherCondition: 2.1,
  },
  {
    id: 'festival',
    label: 'Festival Peak',
    note: 'Strict SLA',
    strategy: 'strict_sla',
    penaltyPerHour: 1500,
    weatherCondition: 1.6,
  },
  {
    id: 'budget',
    label: 'Cost Freeze',
    note: 'Min freight fee',
    strategy: 'lowest_cost',
    penaltyPerHour: 200,
    weatherCondition: 1.0,
  },
];

export const SAMPLE_CITIES = [
  { name: 'Mumbai', state: 'Maharashtra', lat: 19.0760, lon: 72.8777 },
  { name: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lon: 77.5946 },
  { name: 'Kolkata', state: 'West Bengal', lat: 22.5726, lon: 88.3639 },
  { name: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lon: 80.2707 },
  { name: 'Hyderabad', state: 'Telangana', lat: 17.3850, lon: 78.4867 },
  { name: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lon: 72.5714 },
  { name: 'Pune', state: 'Maharashtra', lat: 18.5204, lon: 73.8567 },
  { name: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lon: 75.7873 },
  { name: 'Chandigarh', state: 'Punjab', lat: 30.7333, lon: 76.7794 },
  { name: 'Kochi', state: 'Kerala', lat: 9.9312, lon: 76.2673 },
  { name: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lon: 80.9462 },
  { name: 'Surat', state: 'Gujarat', lat: 21.1702, lon: 72.8311 },
  { name: 'Indore', state: 'Madhya Pradesh', lat: 22.7196, lon: 75.8577 },
  { name: 'Guwahati', state: 'Assam', lat: 26.1445, lon: 91.7362 },
  { name: 'Patna', state: 'Bihar', lat: 25.5941, lon: 85.1376 },
  { name: 'Nagpur', state: 'Maharashtra', lat: 21.1458, lon: 79.0882 },
];

export const SLA_DEADLINES = [6, 12, 24, 48];

export function calculateRoadDistanceKm(lat1, lon1, lat2 = DELHI_HUB.lat, lon2 = DELHI_HUB.lon) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(50, Math.round(R * c * 1.25));
}

export function resolveCityCoords(shipment) {
  if (typeof shipment.lat === 'number' && typeof shipment.lon === 'number') {
    return { lat: shipment.lat, lon: shipment.lon };
  }
  const needle = (shipment.cityNameOnly || shipment.city || '').toLowerCase();
  const match = SAMPLE_CITIES.find(
    (c) =>
      needle.includes(c.name.toLowerCase()) ||
      (c.name === 'Bengaluru' && needle.includes('bangalore'))
  );
  return match ? { lat: match.lat, lon: match.lon } : null;
}

export const formatINR = (val) => `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;

// Deterministic-feeling varied initial batch so first impression is realistic and balanced.
export function generateSampleShipments(count = 24, startIndex = 101) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const cityObj = SAMPLE_CITIES[Math.floor(Math.random() * SAMPLE_CITIES.length)];
    const distanceKm = calculateRoadDistanceKm(cityObj.lat, cityObj.lon);
    const weightKg = parseFloat((Math.random() * 22 + 0.8).toFixed(1));
    const targetHours = SLA_DEADLINES[Math.floor(Math.random() * SLA_DEADLINES.length)];
    const orderValue = Math.floor(Math.random() * 24000) + 1800;

    const hasDimensions = Math.random() > 0.48;
    let lengthCm = null;
    let widthCm = null;
    let heightCm = null;
    let volumetricWeightKg = null;
    let billableWeightKg = weightKg;

    if (hasDimensions) {
      lengthCm = Math.floor(Math.random() * 48) + 20;
      widthCm = Math.floor(Math.random() * 38) + 18;
      heightCm = Math.floor(Math.random() * 36) + 14;
      volumetricWeightKg = parseFloat(((lengthCm * widthCm * heightCm) / 5000).toFixed(1));
      billableWeightKg = Math.max(weightKg, volumetricWeightKg);
    }

    list.push({
      id: `WB-${startIndex + i}`,
      city: `${cityObj.name}, ${cityObj.state}`,
      cityNameOnly: cityObj.name,
      lat: cityObj.lat,
      lon: cityObj.lon,
      distanceKm,
      weightKg,
      lengthCm,
      widthCm,
      heightCm,
      volumetricWeightKg,
      billableWeightKg,
      targetHours,
      orderValue,
      overrideCarrierId: null,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
  }
  return list;
}
