import { createClient } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';
import type { Rec, RecordType, Role, Values } from '@mobile/core/types';
import { demoRemote, supabaseRemote } from '@mobile/data/remote';
import { Repo } from '@mobile/data/repo';
import { MemoryStore } from '@mobile/data/store';
import { demoTeam, seedAdmin } from './demo';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;
// La session s'arrête avec l'onglet : ce tableau de bord peut être ouvert sur un ordinateur partagé.
export const supabase = url && key ? createClient(url, key, { auth: { storage: sessionStorage } }) : null;

export type Member = { id: string; name: string; role: Role; sectors: string[]; active: boolean };
export type HistoryEntry = { version: number; data: Values; deleted: boolean; by: string; at: string };
type State = { me: Member | null; demo: boolean; loading: boolean; error: string; team: Member[]; sectors: string[]; loadedAt: Date | null };

// Les fiches restent en mémoire : rien n'est écrit sur l'ordinateur.
let repo = new Repo(new MemoryStore(), () => crypto.randomUUID());
let cursor = 0;
let state: State = { me: null, demo: false, loading: false, error: '', team: [], sectors: [], loadedAt: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((f) => f()); };
export const useApp = () => useSyncExternalStore((f) => { listeners.add(f); return () => void listeners.delete(f); }, () => state);

export type Saved = Rec & { data: Values };
export const list = (type: RecordType, parentId?: string) => repo.list(type, parentId).filter((r): r is Saved => !!r.data);
export const get = (id: unknown) => { const r = repo.get(id as string); return r?.data && !r.deleted ? (r as Saved) : undefined; };
export const memberName = (id: string) => state.team.find((m) => m.id === id)?.name ?? 'Compte inconnu';
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

let running: Promise<void> | null = null;
export const refresh = () => (running ??= load().finally(() => { running = null; }));
async function load() {
  set({ loading: true, error: '' });
  try {
    if (!state.demo) {
      const [team, sectors] = await Promise.all([supabase!.from('profiles').select('id,name,role,sectors,active').order('name'), supabase!.from('sectors').select('name').order('name')]);
      if (team.error || sectors.error) throw new Error('Connexion au serveur impossible. Réessayez.');
      const remote = supabaseRemote(supabase!);
      for (;;) {
        const rows = await remote.pull(cursor, 500);
        for (const row of rows) { await repo.receive(row); cursor = row.seq; }
        if (rows.length < 500) break;
      }
      const me = team.data.find((m) => m.id === state.me?.id) as Member | undefined;
      set({ team: team.data as Member[], sectors: sectors.data.map((s) => s.name), me: me?.active ? me : null });
    }
    set({ loadedAt: new Date() });
  } catch (e) { set({ error: message(e) }); } finally { set({ loading: false }); }
}

async function enter(id: string) {
  const { data, error } = await supabase!.from('profiles').select('id,name,role,sectors,active').eq('id', id).maybeSingle();
  if (error) throw new Error('Connexion au serveur impossible. Réessayez.');
  if (!data?.active || data.role === 'agent') {
    await supabase!.auth.signOut({ scope: 'local' });
    throw new Error('Cet espace est réservé aux superviseurs et aux administrateurs.');
  }
  set({ me: data as Member });
  await refresh();
}
export async function signIn(email: string, password: string) {
  const { data, error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(error.status === 400 ? 'Email ou mot de passe incorrect.' : 'Connexion impossible. Vérifiez le réseau.');
  await enter(data.user.id);
}
export async function resume() {
  const session = (await supabase?.auth.getSession())?.data.session;
  if (session) await enter(session.user.id).catch((e) => set({ error: message(e) }));
}
export async function startDemo() {
  const { team, sectors } = demoTeam();
  await seedAdmin(repo, sectors, team);
  set({ demo: true, me: team[0], team, sectors, loadedAt: new Date() });
}
export async function signOut() {
  await supabase?.auth.signOut({ scope: 'local' }).catch(() => {});
  repo = new Repo(new MemoryStore(), () => crypto.randomUUID());
  cursor = 0;
  location.hash = '';
  set({ me: null, demo: false, team: [], sectors: [], loadedAt: null, error: '' });
}

/** Modifie une fiche. Rien ne change à l'écran tant que le serveur n'a pas accepté. */
export async function change(rec: Saved, patch: Values) {
  await running;
  const data = { ...rec.data, ...patch };
  const res = await (state.demo ? demoRemote : supabaseRemote(supabase!)).push({ ...rec, data });
  if (!res.ok) {
    await refresh();
    throw new Error('Cette fiche vient d’être modifiée par un collègue. Vérifiez la nouvelle version, puis recommencez.');
  }
  await repo.markPushed(await repo.submit(rec.id, rec.type, rec.parentId, data), res.version, data);
  set({});
}
export async function history(rec: Saved): Promise<HistoryEntry[]> {
  if (state.demo) return [{ version: rec.serverVersion, data: rec.data, deleted: false, by: rec.createdBy, at: rec.updatedAt }];
  const { data, error } = await supabase!.from('record_history').select('version,data,deleted,changed_by,changed_at').eq('record_id', rec.id).order('version', { ascending: false });
  if (error) throw new Error('L’historique n’a pas pu être chargé.');
  return data.map((h) => ({ version: h.version, data: h.data, deleted: h.deleted, by: h.changed_by, at: h.changed_at }));
}
export async function photoUrl(path: string) {
  const { data } = (await supabase?.storage.from('photos').createSignedUrl(path, 300)) ?? { data: null };
  return data?.signedUrl ?? null;
}
// Une modification attend la fin du chargement en cours, qui l'effacerait sinon de l'écran.
export async function saveMember(m: Member) {
  await running;
  if (!state.demo) {
    const { error } = await supabase!.rpc('save_profile', { p_id: m.id, p_name: m.name, p_role: m.role, p_sectors: m.sectors, p_active: m.active });
    if (error) throw new Error(error.message);
  }
  set({ team: state.team.map((x) => (x.id === m.id ? m : x)) });
}
/** 12 caractères faciles à lire : ni 0/o, ni 1/i/l. */
export function newPassword() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const s = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => abc[b % abc.length]).join('');
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}
async function accounts(body: object): Promise<string> {
  const { data, error } = await supabase!.functions.invoke('comptes', { body });
  if (error) throw new Error('Connexion au serveur impossible. Réessayez.');
  if (data.error) throw new Error(data.error);
  return data.id;
}
export async function createMember(m: { name: string; email: string; role: Role; sectors: string[] }, password: string) {
  await running;
  const id = state.demo ? crypto.randomUUID() : await accounts({ action: 'creer', email: m.email, name: m.name, password });
  const member: Member = { id, name: m.name.trim(), role: 'agent', sectors: [], active: false };
  set({ team: [...state.team, member] });
  await saveMember({ ...member, role: m.role, sectors: m.role === 'admin' ? [] : m.sectors, active: true });
}
export const resetPassword = async (id: string, password: string) => { if (!state.demo) await accounts({ action: 'mot-de-passe', id, password }); };
export async function changePassword(old: string, next: string) {
  if (state.demo) return;
  const { data } = await supabase!.auth.getUser();
  const check = await supabase!.auth.signInWithPassword({ email: data.user?.email ?? '', password: old });
  if (check.error) throw new Error('Le mot de passe actuel est incorrect.');
  const { error } = await supabase!.auth.updateUser({ password: next, current_password: old });
  if (error) throw new Error('Le mot de passe n’a pas pu être changé. Choisissez-en un autre.');
}
export async function addSector(name: string) {
  await running;
  const clean = name.trim();
  if (state.sectors.some((s) => s.toLowerCase() === clean.toLowerCase())) throw new Error('Ce secteur existe déjà.');
  if (!state.demo) {
    const { error } = await supabase!.rpc('add_sector', { p_name: clean });
    if (error) throw new Error(error.message);
  }
  set({ sectors: [...state.sectors, clean].sort((a, b) => a.localeCompare(b, 'fr')) });
}
