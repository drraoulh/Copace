import NetInfo from '@react-native-community/netinfo';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { Profile } from '../core/types';
import type { Ctx } from '../forms/engine';
import { DEMO_SECTORS, seedDemo } from './demo';
import { repo, store } from './instance';
import { wipePhotos } from './photos';
import { demoRemote, supabaseRemote } from './remote';
import { supabase } from './supabase';
import { AuthError, sync, type SyncReport } from './sync';

type StoredProfile = Profile & { email?: string };
type SyncState = { busy: boolean; lastAt: string | null; report: SyncReport | null; error: string | null; expired: boolean };
type Session = {
  ready: boolean; failure: string | null; profile: StoredProfile | null; sync: SyncState;
  signIn(email: string, password: string): Promise<void>;
  startDemo(): Promise<void>;
  signOut(): Promise<void>;
  syncNow(): Promise<void>;
};
const Context = createContext<Session>(null!);
export const useSession = () => useContext(Context);

/** Relit les fiches à chaque changement. */
export const useRepo = () => {
  useSyncExternalStore(repo.subscribe, repo.getVersion, repo.getVersion);
  return repo;
};
export const formCtx = (id: string, parentId: string | null, profile: Profile): Ctx => ({
  id, parentId, sectors: profile.sectors, user: profile.name, list: (type, parent) => repo.list(type, parent),
});

const IDLE: SyncState = { busy: false, lastAt: null, report: null, error: null, expired: false };

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [profile, setProfile] = useState<StoredProfile | null>(null);
  const [state, setState] = useState(IDLE);
  const running = useRef<Promise<void> | null>(null);

  const remember = useCallback(async (p: StoredProfile) => {
    repo.user = p.id;
    await store.setKv('profile', JSON.stringify(p));
    setProfile(p);
  }, []);

  const loadProfile = useCallback(async (id: string, email?: string): Promise<StoredProfile> => {
    const { data, error } = await supabase!.from('profiles').select('name,role,sectors,active').eq('id', id).maybeSingle();
    if (error) throw new Error('Connexion au serveur impossible. Réessayez avec du réseau.');
    if (!data?.active) throw new Error("Votre compte n'est pas encore actif. Contactez votre responsable.");
    let sectors: string[] = data.sectors;
    if (data.role === 'admin') {
      const all = await supabase!.from('sectors').select('name').order('name');
      if (all.error) throw new Error('Connexion au serveur impossible. Réessayez avec du réseau.');
      sectors = all.data.map((x) => x.name);
    }
    return { id, email, name: data.name, role: data.role, sectors, demo: false };
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await repo.load();
        const saved = await store.getKv('profile');
        if (saved) {
          const p = JSON.parse(saved);
          repo.user = p.id;
          setProfile(p);
        }
        setState({ ...IDLE, lastAt: await store.getKv('last_sync') });
        setReady(true);
      } catch (e) {
        setFailure(e instanceof Error ? e.message : String(e));
      }
    })();
  }, []);

  const syncNow = useCallback(() => {
    if (!profile) return Promise.resolve();
    running.current ??= (async () => {
      setState((s) => ({ ...s, busy: true, error: null }));
      try {
        if (!profile.demo) {
          const { data, error } = await supabase!.auth.getSession();
          if (!data.session) {
            if (error && (!('status' in error) || !error.status || error.status >= 500)) {
              setState((s) => ({ ...s, busy: false, report: { sent: 0, received: 0, failed: 0, offline: true } }));
              return;
            }
            throw new AuthError();
          }
          // Les droits peuvent avoir changé : un nouveau secteur oblige à tout relire.
          const fresh = await loadProfile(profile.id, profile.email).catch(() => null);
          if (fresh && JSON.stringify(fresh) !== JSON.stringify(profile)) {
            if (fresh.sectors.some((x) => !profile.sectors.includes(x))) await store.setKv('sync_cursor', null);
            await remember(fresh);
          }
        }
        const report = await sync(repo, profile.demo ? demoRemote : supabaseRemote(supabase!));
        const lastAt = report.offline ? undefined : new Date().toISOString();
        if (lastAt) await store.setKv('last_sync', lastAt);
        setState((s) => ({ busy: false, error: null, expired: false, report, lastAt: lastAt ?? s.lastAt }));
      } catch (e) {
        const expired = e instanceof AuthError;
        setState((s) => ({ ...s, busy: false, expired, error: expired ? null : e instanceof Error ? e.message : String(e) }));
      }
    })().finally(() => { running.current = null; });
    return running.current;
  }, [profile, loadProfile, remember]);

  // Envoi automatique après un enregistrement, quand le réseau revient ou que l'application se rouvre.
  useEffect(() => {
    if (!profile || profile.demo) return;
    const net = NetInfo.addEventListener((s) => { if (s.isConnected) void syncNow(); });
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') void syncNow(); });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const saved = repo.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(() => { if (repo.everything().some((r) => r.status === 'pending')) void syncNow(); }, 3000);
    });
    return () => { net(); app.remove(); saved(); clearTimeout(timer); };
  }, [profile, syncNow]);

  const value = useMemo<Session>(() => ({
    ready, failure, profile, sync: state, syncNow,
    async signIn(email, password) {
      if (!supabase) throw new Error("Le serveur n'est pas encore configuré. Utilisez la démonstration.");
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new Error(error.status === 400 ? 'Email ou mot de passe incorrect.' : 'Connexion impossible. Vérifiez le réseau.');
      if (profile && profile.id !== data.user.id) {
        await supabase.auth.signOut({ scope: 'local' });
        throw new Error('Ce téléphone contient les fiches d’un autre compte. Déconnectez-le d’abord.');
      }
      await remember(await loadProfile(data.user.id, data.user.email));
      setState((s) => ({ ...s, expired: false }));
    },
    async startDemo() {
      const p: StoredProfile = { id: 'demo', name: 'Agent Démo', role: 'agent', sectors: DEMO_SECTORS, demo: true };
      repo.user = p.id;
      await seedDemo(repo);
      await remember(p);
    },
    async signOut() {
      await running.current;
      await supabase?.auth.signOut({ scope: 'local' }).catch(() => {});
      await wipePhotos();
      await repo.wipe();
      setState(IDLE);
      setProfile(null);
    },
  }), [ready, failure, profile, state, syncNow, loadProfile, remember]);

  return <Context value={value}>{children}</Context>;
}
