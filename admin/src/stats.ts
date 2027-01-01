import { todayIso } from '@mobile/core/format';
import { overlapRatio } from '@mobile/core/geo';
import type { LatLng, PolygonValue } from '@mobile/core/types';
import { campaignStart, netKg, owed, payFcfa, plotLimit, soldOn, totalFcfa } from '@mobile/forms';
import { get, list, type Saved } from './data';

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const s = (v: unknown) => (v === undefined || v === null ? '' : String(v));
export const sectorOf = (r: Saved) => s((r.type === 'producer' || r.type === 'training' ? r : get(r.parentId))?.data.secteur);
export const points = (p: Saved): LatLng[] | undefined => (p.data.contour as PolygonValue | undefined)?.points;

export const PERIODS = [['30', '30 derniers jours'], ['90', '90 derniers jours'], ['year', 'Cette année'], ['all', 'Tout']] as const;
export function since(period: string) {
  if (period === 'all') return '';
  if (period === 'year') return `${new Date().getFullYear()}-01-01`;
  return todayIso(new Date(Date.now() - (Number(period) - 1) * 86_400_000));
}
export const purchasesIn = (period: string, sector: string) =>
  list('purchase').filter((p) => s(p.data.date) >= since(period) && (!sector || sectorOf(p) === sector));

const SHORT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
const MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit' });
export type Point = { label: string; full: string; value: number };

/** Kilos par semaine (lundi) jusqu'à 90 jours, par mois au-delà. Les périodes sans achat restent visibles, à zéro. */
export function timeline(purchases: Saved[], period: string): Point[] {
  const first = since(period) || purchases.map((p) => s(p.data.date)).sort()[0];
  if (!first) return [];
  const weekly = period === '30' || period === '90';
  const start = new Date(first + 'T12:00');
  if (weekly) start.setDate(start.getDate() - ((start.getDay() + 6) % 7)); else start.setDate(1);
  const out: (Point & { from: string; to: string })[] = [];
  for (const d = start; todayIso(d) <= todayIso();) {
    const from = new Date(d);
    if (weekly) d.setDate(d.getDate() + 7); else d.setMonth(d.getMonth() + 1);
    out.push({ from: todayIso(from), to: todayIso(d), value: 0, label: (weekly ? SHORT : MONTH).format(from), full: weekly ? `Semaine du ${SHORT.format(from)}` : MONTH.format(from) });
  }
  for (const p of purchases) {
    const at = out.find((b) => s(p.data.date) >= b.from && s(p.data.date) < b.to);
    if (at) at.value += netKg(p.data);
  }
  return out;
}
export function groupKg(purchases: Saved[], by: (p: Saved) => string): Point[] {
  const m = new Map<string, number>();
  for (const p of purchases) m.set(by(p), (m.get(by(p)) ?? 0) + netKg(p.data));
  return [...m].map(([label, value]) => ({ label, full: label, value })).sort((a, b) => b.value - a.value);
}
export const unpaid = (ps: Saved[]) => ps.filter((p) => p.data.paiement === 'À payer');
export const money = (ps: Saved[]) => sum(ps.map((p) => totalFcfa(p.data)));
/** Argent à remettre, une fois les avances retenues. */
export const toPay = (ps: Saved[]) => sum(ps.map((p) => payFcfa(p.data)));
/** Parcelles qui ont vendu plus que ce qu'elles peuvent produire, campagne en cours. */
export function tooMuch(plots: Saved[]) {
  const from = campaignStart();
  const sales = Map.groupBy(list('purchase').filter((p) => s(p.data.date) >= from), (p) => s(p.data.parcelle));
  return plots.flatMap((plot) => {
    const limit = plotLimit(plot.data), sold = Math.round(soldOn(sales.get(plot.id) ?? [], plot.id, todayIso()));
    return limit && sold > limit ? [{ id: plot.id, plot, limit, sold }] : [];
  }).sort((a, b) => b.sold / b.limit - a.sold / a.limit);
}
export function debts() {
  const sales = Map.groupBy(list('purchase'), (p) => p.parentId!);
  return [...Map.groupBy(list('advance'), (a) => a.parentId!)].map(([id, rows]) => {
    const last = rows.map((r) => s(r.data.date)).sort().at(-1)!;
    return { id, producer: get(id), last, given: sum(rows.filter((r) => r.data.operation === 'Avance').map((r) => Number(r.data.montant))), due: owed(rows, sales.get(id) ?? []) };
  });
}
export const weight = (ps: Saved[]) => sum(ps.map((p) => netKg(p.data)));

/** Paires de parcelles qui se recouvrent de plus de 5 %. Le calcul exact ne porte que sur les voisines. */
export function overlaps(plots: Saved[]) {
  const boxes = plots.flatMap((p) => {
    const pts = points(p);
    if (!pts) return [];
    const la = pts.map((q) => q.lat), ln = pts.map((q) => q.lng);
    return [{ p, pts, a: Math.min(...la), b: Math.max(...la), c: Math.min(...ln), d: Math.max(...ln) }];
  }).sort((x, y) => x.c - y.c);
  const out: { a: Saved; b: Saved; ratio: number }[] = [];
  boxes.forEach((x, i) => {
    for (let j = i + 1; j < boxes.length && boxes[j].c <= x.d; j++) {
      const y = boxes[j];
      if (y.a > x.b || y.b < x.a) continue;
      const ratio = overlapRatio(x.pts, y.pts);
      if (ratio > 0.05) out.push({ a: x.p, b: y.p, ratio });
    }
  });
  return out.sort((x, y) => y.ratio - x.ratio);
}
