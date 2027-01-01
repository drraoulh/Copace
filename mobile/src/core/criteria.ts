import type { Values } from './types';

/**
 * Points vérifiés pendant une inspection interne. Liste de départ : COOPACE et son organisme de certification doivent la valider.
 * Ne jamais réutiliser une clé pour une autre question : les anciennes visites la gardent.
 */
export type Criterion = { key: string; label: string; critical?: boolean; bio?: boolean };
export const CRITERIA: { title: string; items: Criterion[] }[] = [
  { title: 'Traçabilité', items: [
    { key: 'tr1', label: 'Les parcelles et leurs surfaces correspondent à la fiche du producteur' },
    { key: 'tr2', label: 'Les reçus de vente sont gardés' },
    { key: 'tr3', label: 'Le producteur vend seulement le cacao de ses parcelles', critical: true },
  ] },
  { title: 'Forêt et environnement', items: [
    { key: 'en1', label: 'Aucune forêt défrichée depuis fin 2020', critical: true },
    { key: 'en2', label: 'Aucune parcelle dans une zone protégée', critical: true },
    { key: 'en3', label: 'Une bande sans traitement est gardée près des cours d’eau' },
    { key: 'en4', label: 'Des arbres d’ombrage sont présents' },
    { key: 'en5', label: 'Pas de brûlage ni de déchets dans la plantation' },
  ] },
  { title: 'Produits de traitement', items: [
    { key: 'pt1', label: 'Aucun produit interdit n’est utilisé ou gardé', critical: true },
    { key: 'pt2', label: 'La personne qui traite est formée et protégée' },
    { key: 'pt3', label: 'Les produits sont gardés sous clé, loin des enfants et des aliments' },
    { key: 'pt4', label: 'Les emballages vides ne sont ni réutilisés ni jetés dans la nature' },
    { key: 'pt5', label: 'Aucun engrais ni pesticide chimique', critical: true, bio: true },
  ] },
  { title: 'Culture et récolte', items: [
    { key: 'cu1', label: 'La taille et le désherbage sont faits' },
    { key: 'cu2', label: 'Les cabosses malades sont retirées' },
    { key: 'cu3', label: 'La fermentation et le séchage sont bien faits, jamais sur le goudron' },
    { key: 'cu4', label: 'Le cacao est gardé au sec, loin des produits chimiques' },
  ] },
  { title: 'Travail et sécurité', items: [
    { key: 'so1', label: 'Aucun travail forcé, aucun papier d’identité confisqué', critical: true },
    { key: 'so2', label: 'Les ouvriers sont payés comme convenu et à temps' },
    { key: 'so3', label: 'Eau potable et premiers secours sont disponibles' },
    { key: 'so4', label: 'La famille a été sensibilisée au travail des enfants' },
  ] },
];
export const ANSWERS = ['Conforme', 'Non conforme', 'Sans objet'] as const;
export const DECISIONS = ['Approuvé', 'Approuvé avec corrections', 'Suspendu'] as const;
const ALL = CRITERIA.flatMap((g) => g.items);
export const criterion = (key: unknown) => ALL.find((c) => c.key === key);
export const asked = (c: Criterion, v: Values) => !c.bio || !!(v.certifications as string[] | undefined)?.includes('Bio');

/** Conformité = points conformes sur points applicables. */
export function inspectionResult(v: Values) {
  const items = ALL.filter((c) => asked(c, v));
  const ok = items.filter((c) => v[c.key] === 'Conforme').length, bad = items.filter((c) => v[c.key] === 'Non conforme');
  return { bad, critical: bad.filter((c) => c.critical), score: ok + bad.length ? Math.round((ok / (ok + bad.length)) * 100) : null };
}

type Line = { id: string; data: Values | null };
export const latestVisit = <T extends Line>(visits: T[]): T | undefined =>
  visits.filter((v) => v.data).sort((a, b) => String(b.data!.date).localeCompare(String(a.data!.date)))[0];
/** La dernière décision reste valable tant que le responsable n'a pas décidé sur une visite plus récente. */
export const currentDecision = (visits: Line[]) => latestVisit(visits.filter((v) => v.data?.decision))?.data?.decision as string | undefined;
/** Points non conformes qui n'ont encore aucune action corrective. */
export const withoutFix = (visit: Line, fixes: Line[]) =>
  inspectionResult(visit.data ?? {}).bad.filter((c) => !fixes.some((f) => f.data?.inspection === visit.id && f.data.point === c.key));
