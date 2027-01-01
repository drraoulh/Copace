import { describe, expect, it } from 'vitest';
import type { Values } from '../src/core/types';
import { bagCode, bagLabels, readBagCode } from '../src/core/labels';
import { campaignStart, FORMS, lotsToStore, owed, payFcfa, plotLimit, soldOn, stockOf } from '../src/forms';
import type { Ctx } from '../src/forms/engine';

const rows = (...data: Values[]) => data.map((d, i) => ({ id: `r${i}`, data: d }));
const ctx = (records: Record<string, { id: string; data: Values }[]>, id = 'x'): Ctx => ({ id, parentId: 'p', sectors: [], list: (t) => records[t] ?? [] });
const buy = { date: '2026-10-05', parcelle: 'a', etat: 'Fèves sèches', poidsBrut: 100, tare: 0, prix: 1000 };

describe('avances', () => {
  const advance = rows({ operation: 'Avance', montant: 60000 }, { operation: 'Remboursement', montant: 10000 });
  const purchase = [{ id: 'x', data: { ...buy, retenue: 20000 } }];
  it('solde = avances - remboursements - retenues', () => {
    expect(owed(advance, purchase)).toBe(30000);
    expect(owed(advance, purchase, 'x')).toBe(50000);
    expect(payFcfa(purchase[0].data)).toBe(80000);
  });
  it('refuse une retenue plus grande que la dette ou que l’achat', () => {
    const c = ctx({ advance, purchase });
    const bad = (retenue: number, over = {}) => FORMS.purchase.validate!({ ...buy, retenue, ...over }, c).map((i) => i.field);
    expect(bad(50000)).toEqual([]);
    expect(bad(50001)).toEqual(['retenue']);
    expect(bad(50000, { poidsBrut: 10 })).toEqual(['retenue']);
    expect(FORMS.purchase.validate!({ ...buy, retenue: 1 }, ctx({}))).toHaveLength(1);
  });
  it('refuse un remboursement plus grand que la dette', () =>
    expect(FORMS.advance.validate!({ operation: 'Remboursement', montant: 30001, date: '2026-01-01' }, ctx({ advance, purchase }, 'y'))).toHaveLength(1));
});

describe('volumes', () => {
  it('campagne d’août à juillet', () => {
    expect(campaignStart('2026-07-31')).toBe('2025-08-01');
    expect(campaignStart('2026-08-01')).toBe('2026-08-01');
  });
  it('limite : la plus petite entre surface et production déclarée', () => {
    expect(plotLimit({ surfaceDeclaree: 2 })).toBe(2000);
    expect(plotLimit({ surfaceDeclaree: 2, moisGrande: ['Octobre'], frequenceGrande: 2, kgGrande: 100 })).toBe(240);
    expect(plotLimit({})).toBe(0);
  });
  it('compte en fèves sèches, par parcelle et par campagne', () =>
    expect(soldOn(rows(buy, { ...buy, etat: 'Fèves fraîches' }, { ...buy, parcelle: 'b' }, { ...buy, date: '2026-07-01' }), 'a', '2026-12-01')).toBe(140));
  it('prévient au-dessus de la limite seulement', () => {
    const c = ctx({ plot: [{ id: 'a', data: { nom: 'Champ', surfaceDeclaree: 0.15 } }], purchase: rows(buy) });
    expect(FORMS.purchase.warn!({ ...buy, poidsBrut: 50 }, c)).toEqual([]);
    expect(FORMS.purchase.warn!({ ...buy, poidsBrut: 51 }, c)).toHaveLength(1);
  });
  it('plus de 4 ha sans contour', () => expect(FORMS.plot.warn!({ surfaceDeclaree: 5 }, ctx({}))[0]).toContain('4 ha'));
});

describe('magasin', () => {
  const moves = rows(
    { operation: 'Entrée', magasin: 'Centre', etat: 'Fèves fraîches', poids: 1000, lots: ['l1'] }, { operation: 'Séchage', magasin: 'centre ', poids: 800, poidsSec: 320 },
    { operation: 'Sortie', magasin: 'Centre', etat: 'Fèves sèches', poids: 100 }, { operation: 'Perte', magasin: 'Centre', etat: 'Fèves sèches', poids: 20 });
  it('stock par état, le séchage transforme le cacao', () =>
    expect(stockOf(moves)).toEqual([{ magasin: 'Centre', etat: 'Fèves fraîches', kg: 200 }, { magasin: 'Centre', etat: 'Fèves sèches', kg: 200 }]));
  it('prévient : sortie trop grande, lot entré deux fois, humidité', () => {
    const c = ctx({ stock: moves, lot: [{ id: 'l1', data: { code: 'L1' } }] });
    const warn = (v: Values) => FORMS.stock.warn!({ magasin: 'Centre', etat: 'Fèves sèches', lots: ['l2'], ...v }, c);
    expect(warn({ operation: 'Sortie', poids: 200, humidite: 8 })).toEqual([]);
    expect(warn({ operation: 'Sortie', poids: 201, humidite: 9 })).toHaveLength(2);
    expect(warn({ operation: 'Entrée', poids: 1, lots: ['l1'] })[0]).toContain('L1');
  });
  it('lots reçus à entrer', () => expect(lotsToStore([{ id: 'l1', data: { statut: 'Reçu au centre' } }, { id: 'l3', data: { statut: 'Reçu au centre' } }, { id: 'l4', data: { statut: 'Ouvert' } }], moves).map((l) => l.id)).toEqual(['l3']));
});

describe('étiquettes', () => {
  const id = 'a0000000-0000-4000-8000-000000000001';
  it('code lisible dans les deux sens, autre code refusé', () => {
    expect(readBagCode(bagCode(id, 3))).toEqual({ id, bag: 3 });
    expect(readBagCode('https://exemple.cm')).toBeNull();
  });
  it('une étiquette par sac, texte neutralisé', () => {
    const html = bagLabels(id, { recu: 'R<1>', date: '2026-12-01', etat: 'Fèves sèches', sacs: 3 }, 'LOT');
    expect(html.match(/<svg/g)).toHaveLength(3);
    expect(html).not.toContain('R<1>');
  });
});
