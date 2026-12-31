import type { Rec, RecordType, RemoteCopy, Values } from '../core/types';
import type { Store } from './store';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Toutes les fiches sont gardées en mémoire et écrites aussitôt dans le stockage.
 * Les objets ne sont jamais modifiés sur place : chaque changement crée une copie.
 */
export class Repo {
  private recs = new Map<string, Rec>();
  private listeners = new Set<() => void>();
  private lastTime = 0;
  private version = 0;
  user = '';

  constructor(readonly store: Store, private newId: () => string) {}

  async load() {
    await this.store.init();
    this.recs = new Map((await this.store.all()).map((r) => [r.id, r]));
    this.emit();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  getVersion = () => this.version;
  private emit() {
    this.version++;
    this.listeners.forEach((fn) => fn());
  }

  /** Horodatage strictement croissant : sert aussi à détecter une modification pendant un envoi. */
  private now() {
    this.lastTime = Math.max(Date.now(), this.lastTime + 1);
    return new Date(this.lastTime).toISOString();
  }

  private async write(rec: Rec) {
    this.recs.set(rec.id, rec);
    await this.store.put(rec);
    this.emit();
    return rec;
  }
  private async drop(id: string) {
    this.recs.delete(id);
    await this.store.remove(id);
    this.emit();
  }

  get(id: string | undefined | null) {
    return id ? this.recs.get(id) : undefined;
  }
  list(type: RecordType, parentId?: string) {
    return [...this.recs.values()]
      .filter((r) => r.type === type && !r.deleted && (parentId === undefined || r.parentId === parentId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  everything() {
    return [...this.recs.values()];
  }
  nextId() {
    return this.newId();
  }

  async saveDraft(id: string, type: RecordType, parentId: string | null, values: Values) {
    const old = this.recs.get(id);
    if (old) {
      if (same(old.draft ?? old.data, values)) return old;
      return this.write({ ...old, draft: values });
    }
    const t = this.now();
    return this.write({
      id, type, parentId, data: null, draft: values, status: 'draft', error: null, deleted: false,
      serverVersion: 0, remote: null, createdAt: t, updatedAt: t, createdBy: this.user,
    });
  }

  async submit(id: string, type: RecordType, parentId: string | null, values: Values): Promise<Rec> {
    const old = this.recs.get(id) ?? (await this.saveDraft(id, type, parentId, values));
    if (old.data && same(old.data, values) && old.status === 'synced') {
      await this.discardDraft(id);
      return this.recs.get(id) ?? old;
    }
    return this.write({ ...old, data: values, draft: null, status: 'pending', error: null, updatedAt: this.now() });
  }

  /** Abandonne la saisie en cours et revient à la dernière version enregistrée. */
  async discardDraft(id: string) {
    const old = this.recs.get(id);
    if (!old) return;
    if (!old.data) return this.drop(id);
    const next = { ...old, draft: null };
    if (old.remote && old.status === 'synced') return this.applyRemote(next, old.remote);
    return this.write(next);
  }

  async remove(id: string) {
    const old = this.recs.get(id);
    if (!old) return;
    if (old.serverVersion === 0 && old.status === 'draft') return this.drop(id);
    // Peut-être déjà reçue par le serveur : on envoie la suppression au lieu d'oublier la fiche.
    return this.write({ ...old, draft: null, deleted: true, status: 'pending', error: null, updatedAt: this.now() });
  }

  hasChildren(id: string) {
    return [...this.recs.values()].some((r) => r.parentId === id && !r.deleted);
  }

  /** Fiches qui en citent une autre : la parcelle ou le lot d'un achat, l'enfant d'un suivi, etc. */
  usedBy(id: string) {
    const cites = (v: Values | null) => !!v && Object.values(v).some((x) => x === id || (Array.isArray(x) && x.includes(id)));
    return [...this.recs.values()].filter((r) => !r.deleted && r.id !== id && (cites(r.data) || cites(r.draft)));
  }

  // --- utilisé par la synchronisation ---

  private applyRemote(rec: Rec, r: RemoteCopy) {
    if (r.deleted) return this.drop(rec.id);
    return this.write({
      ...rec, data: r.data, draft: null, status: 'synced', error: null, deleted: false, serverVersion: r.version, remote: null,
    });
  }

  async markPushed(sent: Rec, version: number, data: Values) {
    const cur = this.recs.get(sent.id);
    if (!cur) return;
    if (cur.updatedAt !== sent.updatedAt) return this.write({ ...cur, serverVersion: version });
    if (cur.deleted) return this.drop(cur.id);
    return this.write({ ...cur, data, status: 'synced', error: null, serverVersion: version, remote: null });
  }
  async markFailed(id: string, status: 'error' | 'conflict', error: string, remote: RemoteCopy | null = null) {
    const cur = this.recs.get(id);
    if (cur) await this.write({ ...cur, status, error, remote: remote ?? cur.remote });
  }

  async receive(row: { id: string; type: RecordType; parentId: string | null; createdAt: string; createdBy: string } & RemoteCopy) {
    const cur = this.recs.get(row.id);
    const copy: RemoteCopy = { data: row.data, version: row.version, deleted: row.deleted };
    if (!cur) {
      if (row.deleted) return;
      return this.write({
        id: row.id, type: row.type, parentId: row.parentId, data: row.data, draft: null, status: 'synced', error: null,
        deleted: false, serverVersion: row.version, remote: null, createdAt: row.createdAt, updatedAt: this.now(),
        createdBy: row.createdBy,
      });
    }
    if (row.version <= cur.serverVersion) return;
    // Modifications locales en cours : on les garde et on range la version du serveur à côté.
    if (cur.status !== 'synced' || cur.draft) return this.write({ ...cur, remote: copy });
    return this.applyRemote(cur, copy);
  }

  async resolveConflict(id: string, keep: 'mine' | 'theirs') {
    const cur = this.recs.get(id);
    if (!cur?.remote) return;
    if (keep === 'theirs') return this.applyRemote(cur, cur.remote);
    return this.write({
      ...cur, status: 'pending', error: null, serverVersion: cur.remote.version, remote: null, updatedAt: this.now(),
    });
  }

  async retry(id: string) {
    const cur = this.recs.get(id);
    if (cur?.status === 'error') await this.write({ ...cur, status: 'pending', error: null });
  }

  async wipe() {
    await this.store.wipe();
    this.recs.clear();
    this.emit();
  }
}
