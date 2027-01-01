import { buildPolygon } from '../core/geo';
import { todayIso } from '../core/format';
import type { RecordType, Values } from '../core/types';
import { CRITERIA, receiptNumber } from '../forms';
import type { Repo } from './repo';

export const DEMO_SECTORS = ['Ndzana', 'Edzendouan', 'Soa'];
const day = (ago: number) => todayIso(new Date(Date.now() - ago * 86_400_000));

/** Données inventées : aucun nom, aucune position ne correspond à un vrai producteur. */
export async function seedDemo(repo: Repo) {
  const add = async (type: RecordType, parentId: string | null, data: Values, sent = true) => {
    const id = repo.nextId();
    const rec = await repo.submit(id, type, parentId, type === 'purchase' ? { ...data, recu: receiptNumber(id) } : data);
    if (sent) await repo.markPushed(rec, 1, rec.data!);
    return id;
  };
  const signature = { paths: ['M20 60 C40 10 60 110 80 55 S120 30 140 60 S190 80 220 45'], width: 300, height: 120, at: new Date().toISOString() };
  const shape = (lat: number, lng: number, k: number) =>
    buildPolygon([[0, 0], [6, 1], [9, 5], [7, 9], [2, 8], [-1, 4]].map(([x, y]) => ({ lat: lat + y * k * 1e-4, lng: lng + x * k * 1e-4 })), 'marche');

  const lot = await add('lot', null, { code: 'LOT-EXEMPLE-01', date: day(2), destination: 'Centre de Ndzana', statut: 'Ouvert' });
  const people = [
    ['Marie Exemple', 'Femme', '1978-04-12', 'Ndzana', 'Village Un', 1.6, 212],
    ['Paul Exemple', 'Homme', '1965-09-30', 'Edzendouan', 'Village Deux', 2.1, 148.5],
    ['Claire Modèle', 'Femme', '1989-01-22', 'Soa', 'Village Trois', 1.2, 96],
    ['Jean Modèle', 'Homme', '1971-11-05', 'Ndzana', 'Village Un', 0, 0],
  ] as const;
  let kid = '';
  const present: string[] = [];
  for (const [i, [nom, genre, dateNaissance, secteur, village, size, weight]] of people.entries()) {
    const p = await add('producer', null, {
      nom, genre, dateNaissance, secteur, village, pays: 'Cameroun', region: 'Centre', departement: 'Méfou-et-Afamba', dateCollecte: day(20 - i),
      pieceType: 'Aucune', typeProducteur: 'Membre', cultures: i === 1 ? ['Cacao', 'Banane plantain'] : ['Cacao'], actif: true,
      consentement: true, signataire: 'Le producteur', signature,
    }, i !== 3);
    present.push(p);
    if (!size) continue;
    const contour = shape(4 + i * 0.01, 12 + i * 0.01, size);
    const plot = await add('plot', p, {
      nom: 'Parcelle 1', produit: 'Cacao', dateCollecte: day(18 - i), gps: { ...contour.points[0], acc: 4, alt: 640, at: contour.at }, contour,
      surfaceDeclaree: Math.round(contour.areaHa * 11) / 10, statutTerre: 'Propriétaire', documentTerre: 'Attestation coutumière', etatAvant: 'Jachère',
      moisGrande: ['Octobre', 'Novembre', 'Décembre'], frequenceGrande: 2, kgGrande: 90, moisPetite: ['Mai', 'Juin'], frequencePetite: 1, kgPetite: 60,
    });
    if (i === 0) kid = await add('family', p, { nom: 'Luc Exemple', genre: 'Homme', dateNaissance: '2012-06-01', lien: 'Enfant', scolarise: true });
    if (i === 0) {
      const check = await add('child', p, { enfant: kid, date: day(9), source: 'Un parent', accord: true, lireEcrire: true, scolarise: true, malade: false, travaille: true, dangers: ['Charges lourdes'], joursSemaine: 1, heuresJour: 2, paye: false, conclusion: 'Soupçon, à vérifier' });
      await add('action', p, { suivi: check, action: 'Sensibilisation de la famille', debut: day(8), cible: day(1), statut: 'En cours' });
    }
    if (i < 2) {
      const all = Object.fromEntries(CRITERIA.flatMap((g) => g.items).filter((c) => !c.bio).map((c) => [c.key, 'Conforme']));
      const visit = await add('inspection', p, {
        ...all, date: day(15 + i), inspecteur: 'Inspecteur Exemple', lien: false, certifications: ['Rainforest Alliance'], parcelles: [plot], signature, avis: i ? 'Approuver' : 'Approuver avec corrections',
        ...(i ? { decision: 'Approuvé', decisionDate: day(10), decisionPar: 'Responsable Exemple' } : { pt3: 'Non conforme', pt3Constat: 'Produits posés dans la cuisine.', so3: 'Non conforme', so3Constat: 'Pas de boîte de premiers secours.' }),
      });
      if (!i) await add('correction', p, { inspection: visit, point: 'pt3', mesure: 'Installer une caisse fermée à clé hors de la cuisine.', debut: day(15), cible: day(2), statut: 'En cours' });
    }
    if (i === 1) await add('worker', p, { nom: 'André Exemple', genre: 'Homme', dateNaissance: '1995-02-14', statut: 'Saisonnier', heuresJour: 7, joursMois: 20, equipement: true });
    if (i === 1) await add('advance', p, { operation: 'Avance', date: day(40), nature: 'Engrais', article: 'Engrais exemple', quantite: '2 sacs de 50 kg', montant: 60000, signature });
    await add('purchase', p, { date: day(i), parcelle: plot, etat: 'Fèves fraîches', poidsBrut: weight + 2, tare: 2, sacs: i === 2 ? 2 : 4, prix: 1000, prime: 200, ...(i === 1 ? { retenue: 25000 } : {}), paiement: i === 1 ? 'À payer' : 'Espèces', lot }, i !== 0);
  }
  const old = await add('lot', null, { code: 'LOT-EXEMPLE-00', date: day(30), destination: 'Centre de Ndzana', statut: 'Reçu au centre', poidsRecu: 900 });
  const store = { magasin: 'Centre de Ndzana', lots: [old] };
  await add('stock', null, { ...store, operation: 'Entrée', date: day(28), etat: 'Fèves fraîches', poids: 900, sacs: 18 });
  await add('stock', null, { ...store, operation: 'Séchage', date: day(20), poids: 900, poidsSec: 352, humidite: 7.5, qualite: 'Grade I' });
  await add('stock', null, { ...store, operation: 'Sortie', date: day(4), etat: 'Fèves sèches', poids: 200, sacs: 4, humidite: 7.5, qualite: 'Grade I', destination: 'Acheteur Exemple' });
  await add('training', null, { theme: 'Techniques agricoles', date: day(6), secteur: 'Ndzana', lieu: 'Village Un', formateur: 'Formateur Exemple', duree: 3, participants: present.slice(0, 3) });
}
