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

export interface NavigationStep {
  instruction: string;
  maneuverType: string;
  modifier?: string;
  streetName?: string;
  distanceMeters: number;
  durationSeconds: number;
  location: [number, number];
}

export interface DetailedRouteResult extends RouteResult {
  coordinates: [number, number][];
  steps: NavigationStep[];
}

export class RoutingService {
  async calculateDetailedRoute(origin: [number, number], destination: [number, number]): Promise<DetailedRouteResult> {
    const [origLon, origLat] = origin;
    const [destLon, destLat] = destination;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      const url = `${config.routing.osrmBaseUrl}/route/v1/driving/${origLon},${origLat};${destLon},${destLat}?overview=full&geometries=geojson&steps=true`;
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);
      if (!response.ok) throw new Error(`OSRM returned ${response.status}`);
      const payload = await response.json() as any;
      const route = payload?.code === 'Ok' ? payload.routes?.[0] : null;
      if (!route) throw new Error('No road route available');
      const steps: NavigationStep[] = (route.legs || []).flatMap((leg: any) => leg.steps || []).map((step: any) => {
        const maneuver = step.maneuver || {};
        const type = maneuver.type || 'continue';
        const modifier = maneuver.modifier || '';
        const streetName = step.name || '';
        return {
          instruction: this.instruction(type, modifier, streetName),
          maneuverType: type,
          modifier,
          streetName,
          distanceMeters: Math.round(step.distance || 0),
          durationSeconds: Math.round(step.duration || 0),
          location: maneuver.location || [origLon, origLat],
        };
      });
      return {
        distanceKm: Math.round(route.distance / 100) / 10,
        durationMinutes: Math.max(1, Math.round(route.duration / 60)),
        source: 'OSRM',
        coordinates: (route.geometry?.coordinates || []).map((point: [number, number]) => [point[0], point[1]]),
        steps,
      };
    } catch {
      const fallback = await this.calculateRoute(origin, destination);
      return {
        ...fallback,
        coordinates: [origin, destination],
        steps: [{ instruction: 'Continue to your destination', maneuverType: 'continue', distanceMeters: Math.round(fallback.distanceKm * 1000), durationSeconds: fallback.durationMinutes * 60, location: destination }],
      };
    }
  }

  private instruction(type: string, modifier: string, name: string): string {
    const road = name || 'the road';
    const turn = modifier.replace(/-/g, ' ');
    if (type === 'arrive') return 'You have arrived at your destination';
    if (type === 'depart') return `Head ${turn || 'straight'} on ${road}`;
    if (type === 'turn' || type === 'end of road') return `Turn ${turn || 'ahead'} onto ${road}`;
    if (type.includes('roundabout')) return `At the roundabout, continue ${turn || 'ahead'} onto ${road}`;
    if (type === 'off ramp') return `Take the exit onto ${road}`;
    if (type === 'on ramp' || type === 'ramp') return `Take the ramp ${turn}`.trim();
    if (type === 'merge') return `Merge ${turn} onto ${road}`.trim();
    return `Continue on ${road}`;
  }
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
