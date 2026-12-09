import { db } from '../repositories/dataStore.js';

export type DeliveryRegion = {
  id: 'active';
  type: 'Feature';
  geometry: {
    type: 'Polygon';
    coordinates: [number, number][][];
  };
  updatedAt: string;
  updatedBy: string;
};

type Point = [number, number];

function isValidPoint(point: unknown): point is Point {
  return Array.isArray(point)
    && point.length === 2
    && point.every((value) => typeof value === 'number' && Number.isFinite(value))
    && point[0] >= -180 && point[0] <= 180
    && point[1] >= -90 && point[1] <= 90;
}

function validatePolygon(coordinates: unknown): [number, number][][] {
  if (!Array.isArray(coordinates) || coordinates.length !== 1 || !Array.isArray(coordinates[0])) {
    throw Object.assign(new Error('Delivery region must contain exactly one polygon ring'), { status: 400 });
  }

  const ring = coordinates[0] as unknown[];
  if (ring.length < 4 || !ring.every(isValidPoint)) {
    throw Object.assign(new Error('Delivery region must have at least three valid points'), { status: 400 });
  }

  const first = ring[0] as Point;
  const last = ring[ring.length - 1] as Point;
  if (first[0] !== last[0] || first[1] !== last[1]) {
    throw Object.assign(new Error('Delivery region polygon must be closed'), { status: 400 });
  }

  const uniquePoints = new Set(ring.slice(0, -1).map((point) => `${point[0]}:${point[1]}`));
  if (uniquePoints.size < 3) {
    throw Object.assign(new Error('Delivery region must contain at least three unique points'), { status: 400 });
  }
  const area = ring.slice(0, -1).reduce((sum, point, index) => {
    const next = ring[index + 1] as Point;
    return sum + point[0] * next[1] - next[0] * point[1];
  }, 0);
  if (Math.abs(area) < 1e-12) {
    throw Object.assign(new Error('Delivery region points must enclose an area'), { status: 400 });
  }

  return [ring as [number, number][]];
}

function pointOnSegment(point: Point, start: Point, end: Point): boolean {
  const cross = (point[1] - start[1]) * (end[0] - start[0]) - (point[0] - start[0]) * (end[1] - start[1]);
  if (Math.abs(cross) > 1e-10) return false;
  return point[0] >= Math.min(start[0], end[0]) - 1e-10
    && point[0] <= Math.max(start[0], end[0]) + 1e-10
    && point[1] >= Math.min(start[1], end[1]) - 1e-10
    && point[1] <= Math.max(start[1], end[1]) + 1e-10;
}

function isInsideRing(point: Point, ring: Point[]): boolean {
  let inside = false;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
    const current = ring[index];
    const prior = ring[previous];
    if (pointOnSegment(point, prior, current)) return true;
    const intersects = ((current[1] > point[1]) !== (prior[1] > point[1]))
      && point[0] < ((prior[0] - current[0]) * (point[1] - current[1])) / (prior[1] - current[1]) + current[0];
    if (intersects) inside = !inside;
  }
  return inside;
}

export const deliveryRegionService = {
  get(): DeliveryRegion | undefined {
    return db.deliveryRegions.get('active');
  },

  save(coordinates: unknown, updatedBy: string): DeliveryRegion {
    const region: DeliveryRegion = {
      id: 'active',
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: validatePolygon(coordinates) },
      updatedAt: new Date().toISOString(),
      updatedBy,
    };
    db.deliveryRegions.set(region.id, region);
    return region;
  },

  isDeliverable(coordinates: Point): boolean {
    const region = this.get();
    return Boolean(region && isInsideRing(coordinates, region.geometry.coordinates[0]));
  },

  check(coordinates: Point): { configured: boolean; deliverable: boolean } {
    const region = this.get();
    return {
      configured: Boolean(region),
      deliverable: Boolean(region && isInsideRing(coordinates, region.geometry.coordinates[0])),
    };
  },
};
