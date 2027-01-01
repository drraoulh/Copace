import { expect, it } from 'vitest';
import type { Values } from '../src/core/types';
import { CRITERIA, currentDecision, FORMS, inspectionResult, withoutFix } from '../src/forms';
import { clean, validate, type Ctx } from '../src/forms/engine';

const ctx = (records: Record<string, { id: string; data: Values }[]> = {}): Ctx => ({ id: 'x', parentId: 'p', sectors: [], user: 'Inspecteur', list: (t) => records[t] ?? [] });
const all = CRITERIA.flatMap((g) => g.items);
const good: Values = {
  ...Object.fromEntries(all.filter((c) => !c.bio).map((c) => [c.key, 'Conforme'])), date: '2026-12-01', inspecteur: 'A', lien: false, certifications: ['Fairtrade'], parcelles: ['a'], avis: 'Approuver',
  signature: { paths: ['M0 0'], width: 1, height: 1, at: '' },
};
const fields = (v: Values) => validate(FORMS.inspection, v, ctx()).map((i) => i.field);

it('chaque point a une clé unique', () => expect(new Set(all.map((c) => c.key)).size).toBe(all.length));
it('visite complète, question bio seulement si demandée', () => {
  expect(fields(good)).toEqual([]);
  expect(fields({ ...good, certifications: ['Bio'] })).toEqual(['pt5']);
  expect(clean(FORMS.inspection, { ...good, pt5: 'Non conforme' })).not.toHaveProperty('pt5');
});
it('un point non conforme demande un constat et change l’avis', () => {
  expect(fields({ ...good, pt3: 'Non conforme' })).toEqual(['pt3Constat', 'avis']);
  expect(fields({ ...good, pt3: 'Non conforme', pt3Constat: 'x', avis: 'Approuver avec corrections' })).toEqual([]);
});
it('score sans les points sans objet', () => {
  expect(inspectionResult({ tr1: 'Conforme', tr2: 'Conforme', tr3: 'Non conforme', en1: 'Sans objet', en3: 'Non conforme' })).toMatchObject({ score: 50, critical: [{ key: 'tr3' }] });
  expect(inspectionResult({}).score).toBeNull();
});
it('corrections : propose le premier point sans action, refuse un point conforme', () => {
  const visit = { id: 'v', data: { ...good, pt3: 'Non conforme', so3: 'Non conforme' } }, fix = { id: 'f', data: { inspection: 'v', point: 'pt3' } };
  expect(withoutFix(visit, [fix]).map((c) => c.key)).toEqual(['so3']);
  const c = ctx({ inspection: [visit], correction: [fix] });
  expect(FORMS.correction.defaults!(c)).toMatchObject({ inspection: 'v', point: 'so3' });
  expect(FORMS.correction.validate!({ inspection: 'v', point: 'tr1', debut: '2026-01-01', cible: '2026-02-01' }, c).map((i) => i.field)).toEqual(['point']);
});
it('décision : la plus récente prise, et alerte à l’achat si suspendu', () => {
  const old = { id: '1', data: { date: '2026-01-01', decision: 'Suspendu' } };
  expect(currentDecision([{ id: '2', data: { date: '2026-06-01' } }, old])).toBe('Suspendu');
  expect(currentDecision([{ id: '2', data: { date: '2026-06-01', decision: 'Approuvé' } }, old])).toBe('Approuvé');
  expect(FORMS.purchase.warn!({ date: '2026-12-01' }, ctx({ inspection: [old] }))[0]).toContain('suspendu');
});
