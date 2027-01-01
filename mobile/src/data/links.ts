import { router } from 'expo-router';
import type { Rec, RecordType } from '../core/types';
import { criterion } from '../core/criteria';
import { isoToFr } from '../core/format';
import { repo } from './instance';

export const openForm = (type: RecordType, id: string, parentId?: string | null) =>
  router.push({ pathname: '/form/[type]/[id]', params: { type, id, ...(parentId ? { parent: parentId } : {}) } });
export const createNew = (type: RecordType, parentId?: string) => openForm(type, repo.nextId(), parentId);

/** Un producteur ou un lot enregistré s'ouvre sur sa page ; le reste s'ouvre en modification. */
export function openRecord(r: Rec) {
  if (r.type === 'producer' && r.data) router.push({ pathname: '/producteur/[id]', params: { id: r.id } });
  else if (r.type === 'lot' && r.data) router.push({ pathname: '/lot/[id]', params: { id: r.id } });
  else if (r.type === 'purchase' && r.data) router.push({ pathname: '/achat/[id]', params: { id: r.id } });
  else if (r.type === 'inspection' && r.data) router.push({ pathname: '/inspection/[id]', params: { id: r.id } });
  else openForm(r.type, r.id, r.parentId);
}
export const nameOf = (r: Rec | undefined): string => {
  const v = r?.draft ?? r?.data;
  if (r?.type === 'child') return v?.enfant ? nameOf(repo.get(String(v.enfant))) : 'Enfant à choisir';
  if (r?.type === 'advance') return [v?.operation, v?.article ?? v?.nature].filter(Boolean).join(', ');
  if (r?.type === 'stock') return [v?.operation, v?.destination ?? v?.magasin].filter(Boolean).join(', ');
  if (r?.type === 'inspection') return `Visite du ${isoToFr(v?.date)}`;
  if (r?.type === 'correction') { const c = criterion(v?.point); return c ? `À corriger : ${c.label}` : 'Action corrective'; }
  return String(v?.nom ?? v?.action ?? v?.theme ?? v?.code ?? v?.recu ?? 'Sans nom');
};
