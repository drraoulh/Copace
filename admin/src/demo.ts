import { buildPolygon } from '@mobile/core/geo';
import { todayIso } from '@mobile/core/format';
import type { RecordType, Values } from '@mobile/core/types';
import type { Repo } from '@mobile/data/repo';
import { receiptNumber } from '@mobile/forms';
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
      await add('purchase', p, { date: day(ago), parcelle: plot, etat: 'Fèves fraîches', poidsBrut: gross, tare: 2, prix: 1000, prime: 200, paiement: ago < 12 && rnd() < 0.5 ? 'À payer' : pick(['Espèces', 'Orange Money', 'MTN MoMo']), lot });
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
  for (const [i, theme] of ['Techniques agricoles', 'Certification', 'Travail des enfants'].entries())
    await add('training', null, { theme, date: day(60 - i * 20), secteur: sectors[i], lieu: 'Salle communale', formateur: 'Formateur Exemple', duree: 3, participants: people[i].slice(0, 7 + i) });
}
