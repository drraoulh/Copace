import { distanceM } from './geo';
import { parseNumber } from './format';
import type { LatLng } from './types';

/** Façons d'écrire une position sur l'écran d'un GPS de terrain. */
export type CoordMode = 'dd' | 'dm' | 'dms' | 'utm';
export const COORD_MODES: { value: CoordMode; label: string }[] = [
  { value: 'dd', label: '4.05347°' },
  { value: 'dm', label: '4° 03.208’' },
  { value: 'dms', label: '4° 03’ 12.5’’' },
  { value: 'utm', label: 'UTM' },
];

/** Cases à remplir, ligne par ligne, avec le nombre minimal de décimales pour rester à moins de 5 m. */
export const COORD_BOXES: Record<CoordMode, { title: string; unit: string; decimals: number }[][]> = {
  dd: [[{ title: 'Latitude', unit: '° N', decimals: 5 }], [{ title: 'Longitude', unit: '° E', decimals: 5 }]],
  dm: [
    [{ title: 'Latitude, degrés', unit: '° N', decimals: 0 }, { title: 'Latitude, minutes', unit: '’', decimals: 3 }],
    [{ title: 'Longitude, degrés', unit: '° E', decimals: 0 }, { title: 'Longitude, minutes', unit: '’', decimals: 3 }],
  ],
  dms: [
    [{ title: 'Latitude, degrés', unit: '° N', decimals: 0 }, { title: 'Latitude, minutes', unit: '’', decimals: 0 }, { title: 'Latitude, secondes', unit: '’’', decimals: 1 }],
    [{ title: 'Longitude, degrés', unit: '° E', decimals: 0 }, { title: 'Longitude, minutes', unit: '’', decimals: 0 }, { title: 'Longitude, secondes', unit: '’’', decimals: 1 }],
  ],
  utm: [[{ title: 'Est', unit: 'm', decimals: 0 }], [{ title: 'Nord', unit: 'm', decimals: 0 }]],
};

/** Rectangle autour du Cameroun : il arrête la plupart des fautes de frappe. */
const inCameroon = (lat: number, lng: number) => lat >= 1.6 && lat <= 13.1 && lng >= 8.4 && lng <= 16.3;
/** Deux points d'un même champ ne sont pas plus éloignés que ça. */
const MAX_SPREAD_M = 3000;

/** UTM nord vers latitude et longitude, WGS 84 (formules de Snyder, USGS 1395). */
export function utmToLatLng(zone: number, east: number, north: number): LatLng {
  const a = 6378137, f = 1 / 298.257223563, e2 = f * (2 - f), ep2 = e2 / (1 - e2), k0 = 0.9996;
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const mu = north / k0 / (a * (1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256));
  const p = mu + ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) + ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu)
    + ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) + ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);
  const sin = Math.sin(p), cos = Math.cos(p), t = Math.tan(p) ** 2, c = ep2 * cos ** 2;
  const nu = a / Math.sqrt(1 - e2 * sin ** 2), r = (a * (1 - e2)) / (1 - e2 * sin ** 2) ** 1.5, d = (east - 500000) / (nu * k0);
  const lat = p - ((nu * Math.tan(p)) / r) * (d ** 2 / 2 - ((5 + 3 * t + 10 * c - 4 * c ** 2 - 9 * ep2) * d ** 4) / 24
    + ((61 + 90 * t + 298 * c + 45 * t ** 2 - 252 * ep2 - 3 * c ** 2) * d ** 6) / 720);
  const lng = (d - ((1 + 2 * t + c) * d ** 3) / 6 + ((5 - 2 * c + 28 * t - 3 * c ** 2 + 8 * ep2 + 24 * t ** 2) * d ** 5) / 120) / cos;
  return { lat: (lat * 180) / Math.PI, lng: zone * 6 - 183 + (lng * 180) / Math.PI };
}

/** Lit les cases remplies par l'agent. Rend le point, ou le message à afficher. */
export function readCoords(mode: CoordMode, typed: string[], zone: number): LatLng | string {
  const boxes = COORD_BOXES[mode].flat();
  const nums: number[] = [];
  for (const [i, box] of boxes.entries()) {
    const raw = (typed[i] ?? '').trim();
    if (!raw) return `Remplissez : ${box.title.toLowerCase()}.`;
    const v = parseNumber(raw);
    if (v === null || v < 0) return `${box.title} : ce nombre n’est pas valide.`;
    if (/minutes|secondes/.test(box.title) && v >= 60) return `${box.title} : le nombre doit être plus petit que 60.`;
    if ((raw.split(/[.,]/)[1] ?? '').length < box.decimals) return `${box.title} : tapez au moins ${box.decimals} chiffre${box.decimals > 1 ? 's' : ''} après la virgule, comme sur le GPS.`;
    if (mode !== 'dd' && /degrés/.test(box.title) && !Number.isInteger(v)) return `${box.title} : tapez un nombre entier.`;
    if (mode === 'dms' && /minutes/.test(box.title) && !Number.isInteger(v)) return `${box.title} : tapez un nombre entier.`;
    nums.push(v);
  }
  let lat: number, lng: number;
  if (mode === 'utm') ({ lat, lng } = utmToLatLng(zone, nums[0], nums[1]));
  else {
    const half = nums.length / 2;
    const deg = (p: number[]) => p[0] + (p[1] ?? 0) / 60 + (p[2] ?? 0) / 3600;
    lat = deg(nums.slice(0, half));
    lng = deg(nums.slice(half));
  }
  if (inCameroon(lat, lng)) return { lat: Math.round(lat * 1e7) / 1e7, lng: Math.round(lng * 1e7) / 1e7, acc: null };
  if (mode !== 'utm' && inCameroon(lng, lat)) return 'La latitude et la longitude sont inversées.';
  return `Ce point est hors du Cameroun. Vérifiez les chiffres${mode === 'utm' ? ' et la zone' : ''}.`;
}

/** Compare un point tapé aux autres points du même contour. */
export function typedPointProblem(others: LatLng[], p: LatLng): string | null {
  if (others.some((o) => distanceM(o, p) < 1)) return 'Ce point est déjà dans la liste. Il ne faut pas répéter le premier point à la fin.';
  const far = others.length ? Math.max(...others.map((o) => distanceM(o, p))) : 0;
  return far > MAX_SPREAD_M ? `Ce point est à ${Math.round(far / 1000)} km d’un autre point du champ. Vérifiez les chiffres.` : null;
}
