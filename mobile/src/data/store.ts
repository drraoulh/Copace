import type { Rec } from '../core/types';

/** Stockage brut. Une version SQLite chiffrée sur téléphone, une version navigateur pour la démo. */
export interface Store {
  init(): Promise<void>;
  all(): Promise<Rec[]>;
  put(rec: Rec): Promise<void>;
  remove(id: string): Promise<void>;
  getKv(key: string): Promise<string | null>;
  setKv(key: string, value: string | null): Promise<void>;
  wipe(): Promise<void>;
}

export class MemoryStore implements Store {
  protected recs = new Map<string, Rec>();
  protected kv = new Map<string, string>();
  async init() {}
  async all() {
    return [...this.recs.values()].map((r) => structuredCloneSafe(r));
  }
  async put(rec: Rec) {
    this.recs.set(rec.id, structuredCloneSafe(rec));
  }
  async remove(id: string) {
    this.recs.delete(id);
  }
  async getKv(key: string) {
    return this.kv.get(key) ?? null;
  }
  async setKv(key: string, value: string | null) {
    if (value === null) this.kv.delete(key);
    else this.kv.set(key, value);
  }
  async wipe() {
    this.recs.clear();
    this.kv.clear();
  }
}

export const structuredCloneSafe = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
