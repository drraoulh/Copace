import { expect, it } from 'vitest';
import { lotCsv, lotGeoJson, type LotLine } from '../src/core/export';
import { childSigns, FORMS } from '../src/forms';
import { validate } from '../src/forms/engine';

const line = (over: Partial<LotLine> = {}): LotLine => ({
  lot: 'L1', producerId: 'p', plotId: 'a', producer: { nom: '=1+1', secteur: 'S', village: 'Le "Haut"; V' },
  purchase: { recu: 'R', date: '2026-12-31', poidsBrut: 52.5, tare: 2.5, prix: 1000, prime: 200, etat: 'Fèves fraîches' },
  plot: { nom: 'Champ', gps: { lat: 4, lng: 12 }, contour: { areaHa: 1.5, points: [{ lat: 4, lng: 12 }, { lat: 4.001, lng: 12 }, { lat: 4, lng: 12.001 }] } }, ...over,
});
it('tableau : formules neutralisées, guillemets et totaux', () => {
  const csv = lotCsv([line()]);
  expect(csv).toContain(`"'=1+1"`);
  expect(csv).toContain('"Le ""Haut""; V"');
  expect(csv).toContain(';1,5;"Oui";4;12;"Fèves fraîches";50;1000;200;60000;\r\n');
});
it('carte : une forme par parcelle, fermée, sens correct, poids cumulé', () => {
  const { features } = JSON.parse(lotGeoJson([line(), line(), line({ plotId: 'b', plot: { gps: { lat: 4, lng: 12 }, surfaceDeclaree: 2.5 } })]));
  expect(features).toHaveLength(2);
  expect(features[0].properties.poids_kg).toBe(100);
  expect(features[0].geometry.coordinates[0]).toEqual([[12.001, 4], [12, 4.001], [12, 4], [12.001, 4]]);
  expect(features[0].properties).toMatchObject({ ProducerCountry: 'CM', ProductionPlace: 'Champ, Le "Haut"; V' });
  expect(features[0].properties.Area).toBeUndefined();
  expect(features[1].properties.Area).toBe(2.5);
  expect(features[1].geometry).toEqual({ type: 'Point', coordinates: [12, 4] });
});
it('suivi : relève les dangers et prévient si la conclusion les ignore', () => {
  const v = { travaille: true, dangers: ['Brûlage'], scolarise: false, raisonEcole: 'Coût', conclusion: 'Aucun signe' };
  expect(childSigns(v)).toEqual(['Brûlage', 'non scolarisé']);
  expect(childSigns({ ...v, travaille: false, scolarise: true })).toEqual([]);
  const ctx = { id: 'x', parentId: 'p', sectors: [], list: () => [] };
  expect(FORMS.child.warn!(v, ctx)).toHaveLength(1);
  expect(validate(FORMS.action, { suivi: 's', action: 'Autre', debut: '2026-02-02', cible: '2026-01-01', statut: 'En cours' }, ctx).map((i) => i.field)).toEqual(['cible']);
});
