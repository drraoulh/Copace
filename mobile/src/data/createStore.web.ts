import { MemoryStore, type Store } from './store';
import type { Rec } from '../core/types';

const KEY = 'coopace-demo';

/** Navigateur : sert à la démonstration. Retombe en mémoire si le stockage est bloqué. */
class BrowserStore extends MemoryStore {
  async init() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const { recs, kv } = JSON.parse(raw);
      this.recs = new Map((recs as Rec[]).map((r) => [r.id, r]));
      this.kv = new Map(kv);
    } catch {}
  }
  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ recs: [...this.recs.values()], kv: [...this.kv] }));
    } catch {}
  }
  async put(rec: Rec) {
    await super.put(rec);
    this.save();
  }
  async remove(id: string) {
    await super.remove(id);
    this.save();
  }
  async setKv(key: string, value: string | null) {
    await super.setKv(key, value);
    this.save();
  }
  async wipe() {
    await super.wipe();
    this.save();
  }
}

export const createStore = (): Store => new BrowserStore();
