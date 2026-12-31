import { router } from 'expo-router';
import type { Rec, RecordType } from '../core/types';
import { repo } from './instance';

export const openForm = (type: RecordType, id: string, parentId?: string | null) =>
  router.push({ pathname: '/form/[type]/[id]', params: { type, id, ...(parentId ? { parent: parentId } : {}) } });
export const createNew = (type: RecordType, parentId?: string) => openForm(type, repo.nextId(), parentId);

/** Un producteur ou un lot enregistré s'ouvre sur sa page ; le reste s'ouvre en modification. */
export function openRecord(r: Rec) {
  if (r.type === 'producer' && r.data) router.push({ pathname: '/producteur/[id]', params: { id: r.id } });
  else if (r.type === 'lot' && r.data) router.push({ pathname: '/lot/[id]', params: { id: r.id } });
  else openForm(r.type, r.id, r.parentId);
}
export const nameOf = (r: Rec | undefined): string => {
  const v = r?.draft ?? r?.data;
  return String(v?.nom ?? v?.code ?? v?.recu ?? 'Sans nom');
};
