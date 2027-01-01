import { norm, todayIso } from './format';
import type { PolygonValue, Values } from './types';

const n = (v: unknown) => (typeof v === 'number' ? v : 0);
type Line = { id: string; data: Values | null };

// --- Achats ---
export const netKg = (v: Values) => Math.round((n(v.poidsBrut) - n(v.tare)) * 100) / 100;
/** Valeur du cacao, primes comprises. */
export const totalFcfa = (v: Values) => Math.round(netKg(v) * (n(v.prix) + n(v.prime)));
/** Argent réellement remis au producteur, une fois l'avance retenue. */
export const payFcfa = (v: Values) => totalFcfa(v) - n(v.retenue);

// --- Parcelles ---
export const plotArea = (v: Values) => (v.contour as PolygonValue | undefined)?.areaHa ?? n(v.surfaceDeclaree);
export const yearlyKg = (v: Values) =>
  ((v.moisGrande as string[]) ?? []).length * n(v.frequenceGrande) * n(v.kgGrande) +
  ((v.moisPetite as string[]) ?? []).length * n(v.frequencePetite) * n(v.kgPetite);

// --- Contrôle des volumes. Réglages à faire valider par COOPACE. ---
/** 1 kg de fèves fraîches donne environ 0,4 kg de fèves sèches. */
export const DRY_RATIO = 0.4;
/** Rendement très élevé pour le cacao, en kg de fèves sèches par hectare et par campagne. */
export const MAX_KG_HA = 1000;
/** Tolérance au-dessus de la production déclarée. */
const MARGIN = 1.2;
export const dryKg = (v: Values) => netKg(v) * (v.etat === 'Fèves sèches' ? 1 : DRY_RATIO);
/** La campagne cacaoyère commence le 1er août. */
export const campaignStart = (iso = todayIso()) => `${Number(iso.slice(0, 4)) - (iso.slice(5, 7) < '08' ? 1 : 0)}-08-01`;
/** Ce que la parcelle peut produire au plus sur une campagne (fèves sèches) ; 0 si on n'en sait rien. */
export function plotLimit(v: Values) {
  const limits = [plotArea(v) * MAX_KG_HA, yearlyKg(v) * MARGIN].filter((x) => x > 0);
  return limits.length ? Math.round(Math.min(...limits)) : 0;
}
/** Kilos secs achetés sur une parcelle pendant la campagne qui contient `iso`. */
export function soldOn(purchases: Line[], plotId: string, iso: string) {
  const from = campaignStart(iso);
  return purchases.reduce((a, p) => a + (p.data?.parcelle === plotId && campaignStart(String(p.data.date)) === from ? dryKg(p.data) : 0), 0);
}

// --- Avances ---
/** Ce que le producteur doit encore : avances, moins remboursements et retenues sur achats. */
export const owed = (advances: Line[], purchases: Line[], exceptId?: string) =>
  advances.reduce((a, r) => a + (r.data && r.id !== exceptId ? (r.data.operation === 'Remboursement' ? -1 : 1) * n(r.data.montant) : 0), 0) -
  purchases.reduce((a, r) => a + (r.data && r.id !== exceptId ? n(r.data.retenue) : 0), 0);

// --- Magasin ---
export type StockLine = { magasin: string; etat: string; kg: number };
const DRY = 'Fèves sèches';
/** Le cacao présent, par magasin et par état. Le séchage transforme les fèves fraîches en fèves sèches. */
export function stockOf(moves: Line[], exceptId?: string): StockLine[] {
  const out = new Map<string, StockLine>();
  const names = new Map<string, string>(); // « centre » et « Centre » sont le même magasin
  const add = (magasin: string, etat: string, kg: number) => {
    const place = norm(magasin), key = `${place}|${etat}`;
    if (!names.has(place)) names.set(place, magasin.trim());
    const line = out.get(key) ?? { magasin: names.get(place)!, etat, kg: 0 };
    out.set(key, { ...line, kg: Math.round((line.kg + kg) * 100) / 100 });
  };
  for (const { id, data: v } of moves) {
    if (!v || id === exceptId) continue;
    const at = String(v.magasin), etat = v.operation === 'Séchage' ? 'Fèves fraîches' : String(v.etat);
    add(at, etat, v.operation === 'Entrée' ? n(v.poids) : -n(v.poids));
    if (v.operation === 'Séchage') add(at, DRY, n(v.poidsSec));
  }
  return [...out.values()].filter((l) => l.kg !== 0).sort((a, b) => a.magasin.localeCompare(b.magasin, 'fr') || a.etat.localeCompare(b.etat, 'fr'));
}
export const inStock = (moves: Line[], magasin: string, etat: string, exceptId?: string) =>
  stockOf(moves, exceptId).find((l) => norm(l.magasin) === norm(magasin) && l.etat === etat)?.kg ?? 0;
/** Lots reçus au centre dont l'entrée au magasin n'est pas encore notée. */
export function lotsToStore<T extends Line>(lots: T[], moves: Line[]) {
  const stored = new Set(moves.flatMap((m) => (m.data?.operation === 'Entrée' ? (m.data.lots as string[]) ?? [] : [])));
  return lots.filter((l) => l.data?.statut === 'Reçu au centre' && !stored.has(l.id));
}
