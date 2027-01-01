import { netKg, totalFcfa } from '../forms';
import { fcfa, isoToFr, kg, plural } from './format';
import type { Rec } from './types';

export type DaySummary = { purchases: Rec[]; kilos: number; paid: [string, number][]; due: number; producers: number };

/** Le bilan d'un agent pour une journée : ce qu'il a acheté, et l'argent sorti par moyen de paiement. */
export function daySummary(purchases: Rec[], day: string, agent: string): DaySummary {
  const mine = purchases.filter((p) => p.data && !p.deleted && p.data.date === day && p.createdBy === agent);
  const paid = new Map<string, number>();
  let due = 0;
  for (const p of mine) {
    const how = String(p.data!.paiement), amount = totalFcfa(p.data!);
    if (how === 'À payer') due += amount; else paid.set(how, (paid.get(how) ?? 0) + amount);
  }
  return {
    purchases: mine, due, paid: [...paid].sort((a, b) => b[1] - a[1]),
    kilos: mine.reduce((a, p) => a + netKg(p.data!), 0), producers: new Set(mine.map((p) => p.parentId)).size,
  };
}

export const dayText = (s: DaySummary, day: string, agent: string) => [
  'COOPACE COOP-CA', `Journée du ${isoToFr(day)}, ${agent}`, '',
  `${plural(s.purchases.length, 'achat')}, ${plural(s.producers, 'producteur')}`, `Poids net : ${kg(s.kilos)}`,
  ...s.paid.map(([how, amount]) => `${how} : ${fcfa(amount)}`), ...(s.due ? [`Reste à payer : ${fcfa(s.due)}`] : []),
].join('\n');
