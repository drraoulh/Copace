import { expect, test } from 'vitest';
import { daySummary, dayText } from '../src/core/day';
import type { Rec } from '../src/core/types';

const buy = (over: object, data: object = {}) => ({ id: 'x', type: 'purchase', parentId: 'p1', createdBy: 'moi', deleted: false, data: { date: '2026-12-01', poidsBrut: 52, tare: 2, prix: 1000, paiement: 'Espèces', ...data }, ...over }) as unknown as Rec;

test('bilan du jour : seulement mes achats, argent par moyen de paiement', () => {
  const s = daySummary([buy({}), buy({ parentId: 'p2' }, { paiement: 'À payer' }), buy({}, { paiement: 'Orange Money' }), buy({ createdBy: 'autre' }), buy({}, { date: '2026-12-02' }), buy({ deleted: true })], '2026-12-01', 'moi');
  expect(s).toMatchObject({ kilos: 150, due: 50000, producers: 2, paid: [['Espèces', 50000], ['Orange Money', 50000]] });
  expect(dayText(s, '2026-12-01', 'Agent')).toContain('Reste à payer : 50\u00a0000 FCFA');
});
