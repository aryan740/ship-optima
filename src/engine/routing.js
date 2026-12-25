import { DELHI_HUB, calculateRoadDistanceKm } from '../data/carriers';

/**
 * Fetches actual driving road distance via public OSRM routing.
 * Gracefully falls back to the 1.25x Haversine estimate when offline or timed out.
 */
export async function fetchDrivingDistanceKm(destLat, destLon, origin = DELHI_HUB, timeoutMs = 4000) {
  const fallbackKm = calculateRoadDistanceKm(destLat, destLon, origin.lat, origin.lon);
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.lon},${origin.lat};${destLon},${destLat}?overview=false`;
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = await res.json();
    const meters = data?.routes?.[0]?.distance;
    if (typeof meters === 'number' && meters > 0) {
      return {
        distanceKm: Math.max(10, Math.round(meters / 1000)),
        source: 'osrm',
      };
    }
    throw new Error('No route returned');
  } catch {
    return {
      distanceKm: fallbackKm,
      source: 'haversine',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
