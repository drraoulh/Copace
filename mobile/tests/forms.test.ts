import { describe, expect, it } from 'vitest';
import type { Values } from '../src/core/types';
import { FORMS, netKg, totalFcfa, yearlyKg } from '../src/forms';
import { clean, validate, type Ctx } from '../src/forms/engine';

const ctx = (records: Partial<Record<string, { id: string; data: Values }[]>> = {}): Ctx => ({
  id: 'x', parentId: 'p', sectors: ['Ndzana'], list: (t) => records[t] ?? [],
});
const good: Values = {
  nom: 'Test Un', genre: 'Femme', dateCollecte: '2026-12-01', pieceType: 'Aucune', secteur: 'Ndzana', pays: 'Cameroun',
  region: 'Centre', village: 'Ndzana', cultures: ['Cacao'], consentement: true, signataire: 'Le producteur',
  signature: { paths: ['M0 0'], width: 1, height: 1, at: '' },
};
const errors = (v: Values) => validate(FORMS.producer, v, ctx()).map((i) => i.field);

describe('producteur', () => {
  it('accepte une fiche complète', () => expect(errors(good)).toEqual([]));
  it('refuse sans nom, sans signature ou sans accord', () => {
    expect(errors({ ...good, nom: '  ' })).toEqual(['nom']);
    expect(errors({ ...good, signature: undefined })).toEqual(['signature']);
    expect(errors({ ...good, consentement: false })).toEqual(['consentement']);
  });
  it('demande le nom du témoin seulement s’il signe', () => expect(errors({ ...good, signataire: 'Un témoin' })).toEqual(['temoin']));
  it('contrôle téléphone, département et dates', () => {
    expect(errors({ ...good, telephone: '12' })).toEqual(['telephone']);
    expect(errors({ ...good, departement: 'Fako' })).toEqual(['departement']);
    expect(errors({ ...good, dateNaissance: '2999-01-01' })).toEqual(['dateNaissance']);
    expect(errors({ ...good, dateNaissance: '1980-02-31' })).toContain('dateNaissance');
  });
  it('signale un doublon', () => {
    const c = ctx({ producer: [{ id: 'y', data: { ...good, nom: 'TÉST  un' } }] });
    expect(FORMS.producer.warn!(good, c)).toHaveLength(1);
    expect(FORMS.producer.warn!({ ...good, nom: 'Autre' }, c)).toHaveLength(0);
  });
  it('oublie les réponses masquées', () => {
    expect(clean(FORMS.producer, { ...good, certifie: false, certification: 'Bio' })).not.toHaveProperty('certification');
  });
});

describe('calculs', () => {
  it('achat', () => {
    const v = { poidsBrut: 52.5, tare: 2.5, prix: 1500, prime: 200 };
    expect(netKg(v)).toBe(50);
    expect(totalFcfa(v)).toBe(85000);
    expect(FORMS.purchase.validate!({ poidsBrut: 5, tare: 5 }, ctx())).toHaveLength(1);
  });
  it('le numéro de reçu reste dans l’achat enregistré', () => {
    const v = FORMS.purchase.defaults!(ctx());
    expect(clean(FORMS.purchase, v).recu).toMatch(/^R-/);
  });
  it('production annuelle', () =>
    expect(yearlyKg({ moisGrande: ['Octobre', 'Novembre'], frequenceGrande: 2, kgGrande: 100, moisPetite: ['Mai'], frequencePetite: 1, kgPetite: 50 })).toBe(450));
});
