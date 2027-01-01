import { buildPolygon } from '@mobile/core/geo';
import { todayIso } from '@mobile/core/format';
import type { RecordType, Values } from '@mobile/core/types';
import type { Repo } from '@mobile/data/repo';
import { CRITERIA, receiptNumber } from '@mobile/forms';
import type { Member } from './data';

export function demoTeam(): { team: Member[]; sectors: string[] } {
  const sectors = ['Edzendouan', 'Ndzana', 'Soa'];
  return {
    sectors,
    team: [
      { id: 'adm', name: 'Responsable Exemple', role: 'admin', sectors: [], active: true },
      { id: 'sup', name: 'Superviseur Exemple', role: 'superviseur', sectors: ['Ndzana', 'Soa'], active: true },
      { id: 'ag1', name: 'Agent Un', role: 'agent', sectors: ['Ndzana'], active: true },
      { id: 'ag2', name: 'Agent Deux', role: 'agent', sectors: ['Edzendouan'], active: true },
      { id: 'ag3', name: 'Agent Trois', role: 'agent', sectors: ['Soa'], active: true },
      { id: 'new', name: 'nouveau.compte', role: 'agent', sectors: [], active: false },
    ],
  };
}

/** Données inventées, toujours les mêmes : aucun vrai producteur, aucune vraie position. */
export async function seedAdmin(repo: Repo, sectors: string[], team: Member[]) {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const day = (ago: number) => todayIso(new Date(Date.now() - ago * 86_400_000));
  const add = async (type: RecordType, parentId: string | null, data: Values) => {
    const id = repo.nextId();
    const rec = await repo.submit(id, type, parentId, type === 'purchase' ? { ...data, recu: receiptNumber(id) } : data);
    await repo.markPushed(rec, 1, rec.data!);
    return id;
  };
  const lots: string[] = [];
  repo.user = 'sup';
  for (let i = 0; i < 4; i++) lots.push(await add('lot', null, { code: `LOT-EXEMPLE-0${i + 1}`, date: day(75 - i * 23), destination: 'Centre de Ndzana', statut: i < 2 ? 'Reçu au centre' : i === 2 ? 'En route' : 'Ouvert' }));
  const weights = new Map<string, number>();
  const people: string[][] = [[], [], []];
  for (let i = 0; i < 36; i++) {
    const s = i % 3;
    repo.user = team.find((m) => m.role === 'agent' && m.sectors[0] === sectors[s])!.id;
    const p = await add('producer', null, {
      nom: `Producteur ${String(i + 1).padStart(2, '0')}`, genre: i % 3 ? 'Homme' : 'Femme', dateNaissance: `${1955 + Math.floor(rnd() * 40)}-05-12`, secteur: sectors[s], village: `Village ${1 + (i % 7)}`,
      pays: 'Cameroun', region: 'Centre', departement: 'Méfou-et-Afamba', dateCollecte: day(95), pieceType: 'Aucune', typeProducteur: 'Membre', cultures: ['Cacao'], actif: true, consentement: true, signataire: 'Le producteur',
      signature: { paths: ['M20 60 C40 10 60 110 80 55 S120 30 140 60 S190 80 220 45'], width: 300, height: 120, at: '' },
    });
    people[s].push(p);
    if (i % 13 === 12) continue;
    const lat = 4 + s * 0.035 + Math.floor(i / 3 / 4) * 0.007, lng = 12 + ((i / 3) % 4 | 0) * 0.007 + s * 0.01;
    const k = (i === 7 ? 3.2 : 1.2 + rnd() * 1.6) * 1e-4;
    const contour = buildPolygon([[0, 0], [6, 1], [9, 5], [7, 9], [2, 8], [-1, 4]].map(([x, y]) => ({ lat: lat + (y + rnd()) * k, lng: lng + (x + rnd()) * k })), 'marche');
    const plot = await add('plot', p, {
      nom: 'Parcelle 1', produit: 'Cacao', dateCollecte: day(90), gps: { ...contour.points[0], acc: 4, alt: 640, at: '' }, ...(i % 9 === 4 ? {} : { contour }), surfaceDeclaree: Math.round(contour.areaHa * 11) / 10,
      statutTerre: 'Propriétaire', documentTerre: 'Aucun', etatAvant: pick(['Jachère', 'Ancienne plantation', 'Forêt']), moisGrande: ['Octobre', 'Novembre', 'Décembre'], frequenceGrande: 2, kgGrande: 120,
    });
    // Deux parcelles volontairement superposées, pour montrer le contrôle.
    if (i === 10) await add('plot', p, { nom: 'Parcelle 2', produit: 'Cacao', dateCollecte: day(40), gps: contour.points[0], contour: buildPolygon(contour.points.map((q) => ({ lat: q.lat + 4e-4, lng: q.lng + 3e-4 })), 'points'), statutTerre: 'Propriétaire', documentTerre: 'Aucun', etatAvant: 'Jachère' });
    for (let n = 1 + Math.floor(rnd() * 5); n > 0; n--) {
      const ago = Math.floor(rnd() * 84);
      const gross = 40 + Math.round(rnd() * 180);
      const lot = lots[Math.min(3, Math.floor((84 - ago) / 23))];
      weights.set(lot, (weights.get(lot) ?? 0) + gross - 2);
      await add('purchase', p, { sacs: Math.ceil(gross / 60), date: day(ago), parcelle: plot, etat: 'Fèves fraîches', poidsBrut: gross, tare: 2, prix: 1000, prime: 200, paiement: ago < 12 && rnd() < 0.5 ? 'À payer' : pick(['Espèces', 'Orange Money', 'MTN MoMo']), lot });
    }
    if (i % 8 === 2) {
      await add('advance', p, { operation: 'Avance', date: day(70), nature: i % 16 === 2 ? 'Engrais' : 'Argent', ...(i % 16 === 2 ? { article: 'Engrais exemple', quantite: '2 sacs de 50 kg' } : { paiement: 'Espèces' }), montant: 40000 + i * 1000 });
      await add('purchase', p, { date: day(3), parcelle: plot, etat: 'Fèves fraîches', poidsBrut: 62, tare: 2, sacs: 1, prix: 1000, prime: 200, retenue: 20000, paiement: 'Espèces', lot: lots[3] });
    }
    // Une vente volontairement trop grande pour la parcelle, pour montrer l'alerte.
    if (i === 6) await add('purchase', p, { date: day(2), parcelle: plot, etat: 'Fèves sèches', poidsBrut: 1202, tare: 2, sacs: 20, prix: 2200, prime: 200, paiement: 'À payer', lot: lots[3] });
    if (i % 2 === 0) {
      const bad = i === 8 ? ['en1', 'pt2'] : i % 3 === 0 ? ['pt3'] : [];
      const answers = Object.fromEntries(CRITERIA.flatMap((g) => g.items).filter((c) => !c.bio).flatMap((c) => (bad.includes(c.key) ? [[c.key, 'Non conforme'], [`${c.key}Constat`, 'Constat inventé pour l’exemple.']] : [[c.key, 'Conforme']])));
      const decided = i % 4 === 0 && i !== 8;
      const visit = await add('inspection', p, { ...answers, date: day(45 - i), inspecteur: 'Inspecteur Exemple', lien: false, certifications: ['Rainforest Alliance'], parcelles: [plot], avis: i === 8 ? 'Suspendre' : bad.length ? 'Approuver avec corrections' : 'Approuver',
        ...(decided ? { decision: bad.length ? 'Approuvé avec corrections' : 'Approuvé', decisionDate: day(5), decisionPar: 'Superviseur Exemple' } : {}) });
      if (bad.length) await add('correction', p, { inspection: visit, point: bad[0], mesure: 'Mesure inventée pour l’exemple.', debut: day(40), cible: day(i === 6 ? 3 : -20), statut: 'En cours' });
    }
    if (i % 12 === 3) {
      const kid = await add('family', p, { nom: `Enfant ${i}`, genre: 'Femme', dateNaissance: '2013-03-01', lien: 'Enfant', scolarise: i !== 15 });
      const check = await add('child', p, { enfant: kid, date: day(30), source: 'Un parent', accord: true, lireEcrire: true, scolarise: i !== 15, raisonEcole: i === 15 ? 'Coût' : undefined, malade: false, travaille: i === 15, dangers: i === 15 ? ['Charges lourdes'] : undefined, conclusion: i === 15 ? 'Soupçon, à vérifier' : 'Aucun signe' });
      if (i === 15) await add('action', p, { suivi: check, action: 'Fournitures scolaires', debut: day(28), cible: day(5), statut: 'En cours' });
    }
  }
  for (const i of [0, 1]) {
    const l = repo.get(lots[i])!;
    await repo.markPushed(await repo.submit(l.id, 'lot', null, { ...l.data, poidsRecu: Math.round((weights.get(l.id) ?? 0) * (i ? 0.94 : 0.99)) }), 2, { ...l.data, poidsRecu: Math.round((weights.get(l.id) ?? 0) * (i ? 0.94 : 0.99)) });
  }
  repo.user = 'sup';
  const fresh = Math.round((weights.get(lots[0]) ?? 0) * 0.99), dry = Math.round(fresh * 0.39);
  const store = { magasin: 'Centre de Ndzana', lots: [lots[0]] };
  await add('stock', null, { ...store, operation: 'Entrée', date: day(50), etat: 'Fèves fraîches', poids: fresh, sacs: Math.ceil(fresh / 60) });
  await add('stock', null, { ...store, operation: 'Séchage', date: day(40), poids: fresh, poidsSec: dry, humidite: 7.5, qualite: 'Grade I' });
  await add('stock', null, { ...store, operation: 'Sortie', date: day(20), etat: 'Fèves sèches', poids: Math.round(dry * 0.6), sacs: Math.ceil(dry * 0.6 / 60), humidite: 7.5, qualite: 'Grade I', destination: 'Acheteur Exemple', bordereau: 'B-EXEMPLE-1' });
  for (const [i, theme] of ['Techniques agricoles', 'Certification', 'Travail des enfants'].entries())
    await add('training', null, { theme, date: day(60 - i * 20), secteur: sectors[i], lieu: 'Salle communale', formateur: 'Formateur Exemple', duree: 3, participants: people[i].slice(0, 7 + i) });
}
