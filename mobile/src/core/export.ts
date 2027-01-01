import { isoToFr } from './format';
import type { GpsValue, PolygonValue, Values } from './types';

export type LotLine = { lot: string; purchase: Values; producerId: string; producer: Values; plotId: string; plot: Values };

const net = (v: Values) => Math.round((Number(v.poidsBrut ?? 0) - Number(v.tare ?? 0)) * 100) / 100;
const surface = (v: Values) => (v.contour as PolygonValue | undefined)?.areaHa ?? (v.surfaceDeclaree as number | undefined);
const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** Une cellule qui commence par =, +, - ou @ serait lue comme une formule par Excel. */
function cell(v: unknown) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'number') return String(v).replace('.', ',');
  const s = String(v);
  return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
}

/** Tableau au format français (point-virgule, virgule décimale), lisible directement dans Excel. */
export const toCsv = (rows: unknown[][]) => '\ufeff' + rows.map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';

export function lotCsv(lines: LotLine[]) {
  const head = ['Lot', 'Reçu', 'Date', 'Producteur', 'Secteur', 'Village', 'Parcelle', 'Surface (ha)', 'Contour GPS', 'Latitude', 'Longitude', 'État du cacao', 'Poids net (kg)', 'Prix (FCFA/kg)', 'Prime (FCFA/kg)', 'Total (FCFA)', 'Sacs'];
  const rows = lines.map(({ lot, purchase: p, producer, plot }) => {
    const gps = plot.gps as GpsValue | undefined;
    return [lot, p.recu, isoToFr(p.date), producer.nom, producer.secteur, producer.village, plot.nom, surface(plot), plot.contour ? 'Oui' : 'Non',
      gps && round(gps.lat), gps && round(gps.lng), p.etat, net(p), p.prix, p.prime ?? 0, Math.round(net(p) * (Number(p.prix ?? 0) + Number(p.prime ?? 0))), p.sacs];
  });
  return toCsv([head, ...rows]);
}

/** Une forme par parcelle, avec le poids total acheté. Coordonnées WGS84 : longitude puis latitude. */
export function lotGeoJson(lines: LotLine[]) {
  const plots = new Map<string, { line: LotLine; kg: number }>();
  for (const line of lines) {
    const old = plots.get(line.plotId);
    plots.set(line.plotId, { line, kg: Math.round(((old?.kg ?? 0) + net(line.purchase)) * 100) / 100 });
  }
  const features = [...plots].map(([id, { line, kg }]) => {
    const { plot, producer, producerId, lot } = line;
    const points = (plot.contour as PolygonValue | undefined)?.points;
    const gps = plot.gps as GpsValue | undefined;
    // Le contour extérieur tourne dans le sens inverse des aiguilles d'une montre (RFC 7946).
    const ccw = points && points.reduce((a, p, i) => { const q = points[(i + 1) % points.length]; return a + (p.lng * q.lat - q.lng * p.lat); }, 0) >= 0 ? points : points && [...points].reverse();
    return {
      type: 'Feature',
      geometry: ccw ? { type: 'Polygon', coordinates: [[...ccw, ccw[0]].map((p) => [round(p.lng), round(p.lat)])] }
        : gps ? { type: 'Point', coordinates: [round(gps.lng), round(gps.lat)] } : null,
      properties: {
        // Noms exacts attendus par le système européen (RDUE) ; il ignore les autres. Area : hectares, pour un simple point.
        ProducerName: producer.nom, ProducerCountry: 'CM', ProductionPlace: [plot.nom, producer.village].filter(Boolean).join(', '),
        ...(!ccw && typeof surface(plot) === 'number' ? { Area: surface(plot) } : {}),
        lot, parcelle_id: id, parcelle: plot.nom, producteur_id: producerId, producteur: producer.nom, village: producer.village, produit: plot.produit, surface_ha: surface(plot) ?? null, poids_kg: kg,
      },
    };
  });
  return JSON.stringify({ type: 'FeatureCollection', features }, null, 2);
}
