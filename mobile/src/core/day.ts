import { netKg, payFcfa } from './calc';
import { fcfa, isoToFr, kg, plural } from './format';
import type { Rec } from './types';

export type DaySummary = { purchases: Rec[]; kilos: number; paid: [string, number][]; due: number; producers: number; advanced: number; repaid: number };

/** Le bilan d'un agent pour une journée : ce qu'il a acheté, et l'argent sorti par moyen de paiement. */
export function daySummary(purchases: Rec[], day: string, agent: string, advances: Rec[] = []): DaySummary {
  const cash = (operation: string) => advances.filter((a) => a.data && !a.deleted && a.data.date === day && a.createdBy === agent && a.data.operation === operation && a.data.paiement).reduce((t, a) => t + Number(a.data!.montant ?? 0), 0);
  const mine = purchases.filter((p) => p.data && !p.deleted && p.data.date === day && p.createdBy === agent);
  const paid = new Map<string, number>();
  let due = 0;
  for (const p of mine) {
    const how = String(p.data!.paiement), amount = payFcfa(p.data!);
    if (how === 'À payer') due += amount; else paid.set(how, (paid.get(how) ?? 0) + amount);
  }
  return {
    advanced: cash('Avance'), repaid: cash('Remboursement'), purchases: mine, due, paid: [...paid].sort((a, b) => b[1] - a[1]),
    kilos: mine.reduce((a, p) => a + netKg(p.data!), 0), producers: new Set(mine.map((p) => p.parentId)).size,
  };
}

export const dayText = (s: DaySummary, day: string, agent: string) => [
  'COOPACE COOP-CA', `Journée du ${isoToFr(day)}, ${agent}`, '',
  `${plural(s.purchases.length, 'achat')}, ${plural(s.producers, 'producteur')}`, `Poids net : ${kg(s.kilos)}`,
  ...s.paid.map(([how, amount]) => `${how} : ${fcfa(amount)}`), ...(s.advanced ? [`Avances données en argent : ${fcfa(s.advanced)}`] : []), ...(s.repaid ? [`Remboursements reçus : ${fcfa(s.repaid)}`] : []),
  ...(s.due ? [`Reste à payer : ${fcfa(s.due)}`] : []),
].join('\n');
