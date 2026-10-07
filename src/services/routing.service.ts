/**
 * Routing and Geospatial Distance Service
 * Supports OSRM (Open Source Routing Machine) with reliable Haversine fallback.
 */
import { config } from '../config/env.js';

export interface RouteResult {
  distanceKm: number;
  durationMinutes: number;
  routeGeometry?: string;
  source: 'OSRM' | 'HAVERSINE';
}

export class RoutingService {
  /**
   * Calculates Haversine great-circle distance between two [lng, lat] points
   */
  calculateHaversineDistanceKm(
    from: [number, number],
    to: [number, number]
  ): number {
    const [lon1, lat1] = from;
    const [lon2, lat2] = to;

    const R = 6371; // Earth's radius in km
    const dLat = this.deg2rad(lat2 - lat1);
    const dLon = this.deg2rad(lon2 - lon1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.deg2rad(lat1)) *
        Math.cos(this.deg2rad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const straightDistance = R * c;

    // Road factor multiplier (typically ~1.3x Euclidean in Indian urban roads)
    return Math.round(straightDistance * 1.3 * 10) / 10;
  }

  private deg2rad(deg: number): number {
    return deg * (Math.PI / 180);
  }

  /**
   * Calculate route and ETA between pickup and dropoff coordinates
   */
  async calculateRoute(
    origin: [number, number],
    destination: [number, number]
  ): Promise<RouteResult> {
    const [origLon, origLat] = origin;
    const [destLon, destLat] = destination;

    try {
      // Query OSRM routing engine with 1-second timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1200);

      const url = `${config.routing.osrmBaseUrl}/route/v1/driving/${origLon},${origLat};${destLon},${destLat}?overview=false`;
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (response.ok) {
        const data = (await response.json()) as any;
        if (data.routes && data.routes.length > 0) {
          const route = data.routes[0];
          const distanceKm = Math.round((route.distance / 1000) * 10) / 10;
          const durationMinutes = Math.max(10, Math.round(route.duration / 60));
          return {
            distanceKm,
            durationMinutes,
            source: 'OSRM',
          };
        }
      }
    } catch {
      // Fallback seamlessly to Haversine if external OSRM is unreachable or times out
    }

    const distanceKm = Math.max(0.5, this.calculateHaversineDistanceKm(origin, destination));
    // Estimate average city driving speed ~ 20 km/h in Indian cities + 10 mins buffer
    const durationMinutes = Math.max(15, Math.round((distanceKm / 20) * 60 + 10));

    return {
      distanceKm,
      durationMinutes,
      source: 'HAVERSINE',
    };
  }
}

export const routingService = new RoutingService();
