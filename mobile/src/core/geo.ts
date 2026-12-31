import area from '@turf/area';
import { featureCollection, lineString, polygon } from '@turf/helpers';
import intersect from '@turf/intersect';
import kinks from '@turf/kinks';
import length from '@turf/length';
import type { LatLng, PolygonValue } from './types';

/** Au-delà de cette imprécision (en mètres), un point GPS n'est pas retenu. */
export const MAX_ACCURACY_M = 15;
/** Écart minimal entre deux points relevés en marchant. */
export const MIN_STEP_M = 4;

const ring = (pts: LatLng[]) => [...pts, pts[0]].map((p) => [p.lng, p.lat]);
const toPolygon = (pts: LatLng[]) => polygon([ring(pts)]);

export function distanceM(a: LatLng, b: LatLng) {
  return length(lineString([[a.lng, a.lat], [b.lng, b.lat]]), { units: 'meters' });
}

export function areaHa(pts: LatLng[]) {
  return pts.length < 3 ? 0 : area(toPolygon(pts)) / 10_000;
}

export function perimeterM(pts: LatLng[]) {
  return pts.length < 2 ? 0 : length(lineString(ring(pts)), { units: 'meters' });
}

export function selfIntersects(pts: LatLng[]) {
  return pts.length > 3 && kinks(toPolygon(pts)).features.length > 0;
}

/** Garde le point s'il est précis et assez loin du précédent. */
export function acceptPoint(prev: LatLng | undefined, next: LatLng) {
  if (next.acc == null || next.acc > MAX_ACCURACY_M) return false;
  return !prev || distanceM(prev, next) >= MIN_STEP_M;
}

export function polygonProblem(pts: LatLng[]): string | null {
  if (pts.length < 3) return 'Il faut au moins 3 points pour fermer le contour.';
  if (selfIntersects(pts)) return 'Le contour se croise. Retirez les derniers points ou recommencez.';
  if (areaHa(pts) < 0.01) return 'La surface est trop petite (moins de 100 m²).';
  return null;
}

/** Part de la plus petite parcelle recouverte par l'autre, de 0 à 1. */
export function overlapRatio(a: LatLng[], b: LatLng[]) {
  if (a.length < 3 || b.length < 3 || selfIntersects(a) || selfIntersects(b)) return 0;
  const shared = intersect(featureCollection([toPolygon(a), toPolygon(b)]));
  if (!shared) return 0;
  return area(shared) / Math.min(area(toPolygon(a)), area(toPolygon(b)));
}

export function buildPolygon(points: LatLng[], method: PolygonValue['method']): PolygonValue {
  return {
    points,
    areaHa: Math.round(areaHa(points) * 1000) / 1000,
    perimeterM: Math.round(perimeterM(points)),
    method,
    at: new Date().toISOString(),
  };
}
