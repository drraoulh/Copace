import { beforeEach, describe, expect, it } from 'vitest';
import type { Rec } from '../src/core/types';
import { Repo } from '../src/data/repo';
import { MemoryStore } from '../src/data/store';
import { OfflineError, sync, type Remote, type RemoteRow } from '../src/data/sync';

/** Serveur en mémoire, avec la même règle de version que la fonction SQL push_record. */
class FakeServer implements Remote {
  rows = new Map<string, RemoteRow>();
  seq = 0;
  offline = false;
  log: string[] = [];
  onPush?: (r: Rec) => Promise<void>;
  async uploadPhoto(id: string, file: string) {
    this.log.push('photo ' + file);
    return `${id}/${file}`;
  }
  async push(r: Rec) {
    if (this.offline) throw new OfflineError();
    if (r.data?.nom === 'refus') throw new Error('Interdit');
    await this.onPush?.(r);
    this.log.push(r.type);
    const cur = this.rows.get(r.id);
    if (cur && cur.version !== r.serverVersion && JSON.stringify(cur.data) !== JSON.stringify(r.data))
      return { ok: false as const, data: cur.data, version: cur.version, deleted: cur.deleted };
    const version = (cur?.version ?? 0) + 1;
    this.rows.set(r.id, { id: r.id, type: r.type, parentId: r.parentId, data: r.data!, deleted: r.deleted, version, createdAt: r.createdAt, createdBy: '', seq: ++this.seq });
    return { ok: true as const, version };
  }
  async pull(since: number, limit: number) {
    if (this.offline) throw new OfflineError();
    return [...this.rows.values()].filter((r) => r.seq > since).sort((a, b) => a.seq - b.seq).slice(0, limit);
  }
}

let server: FakeServer, a: Repo, b: Repo, n = 0;
const repo = async () => { const r = new Repo(new MemoryStore(), () => `id${++n}`); await r.load(); return r; };
beforeEach(async () => { server = new FakeServer(); a = await repo(); b = await repo(); });

describe('brouillons', () => {
  it('survit à un redémarrage et ne part pas au serveur', async () => {
    await a.saveDraft('1', 'producer', null, { nom: 'Ab' });
    const again = new Repo(a.store, () => '');
    await again.load();
    expect(again.get('1')?.draft).toEqual({ nom: 'Ab' });
    await sync(again, server);
    expect(server.rows.size).toBe(0);
  });
  it('abandonner une modification rend la version enregistrée', async () => {
    await a.submit('1', 'producer', null, { nom: 'A' });
    await a.saveDraft('1', 'producer', null, { nom: 'B' });
    await a.discardDraft('1');
    expect(a.get('1')).toMatchObject({ data: { nom: 'A' }, draft: null });
  });
});

describe('synchronisation', () => {
  it('envoie le producteur avant sa parcelle, et le collègue reçoit tout', async () => {
    await a.submit('p', 'plot', '1', { nom: 'Champ' });
    await a.submit('1', 'producer', null, { nom: 'A', photo: { file: 'x.jpg' } });
    expect(await sync(a, server)).toMatchObject({ sent: 2, failed: 0 });
    expect(server.log).toEqual(['photo x.jpg', 'producer', 'plot']);
    expect(await sync(b, server)).toMatchObject({ received: 2 });
    expect(b.get('1')?.data?.photo).toEqual({ file: 'x.jpg', remotePath: '1/x.jpg' });
  });
  it('hors ligne : rien ne se perd', async () => {
    await a.submit('1', 'producer', null, { nom: 'A' });
    server.offline = true;
    expect(await sync(a, server)).toMatchObject({ offline: true, sent: 0 });
    expect(a.get('1')?.status).toBe('pending');
    server.offline = false;
    expect(await sync(a, server)).toMatchObject({ sent: 1 });
  });
  it('un refus n’arrête pas les autres fiches et ses enfants attendent', async () => {
    await a.submit('1', 'producer', null, { nom: 'refus' });
    await a.submit('c', 'plot', '1', { nom: 'Champ' });
    await a.submit('2', 'producer', null, { nom: 'ok' });
    expect(await sync(a, server)).toMatchObject({ sent: 1, failed: 1 });
    expect(a.get('1')).toMatchObject({ status: 'error', error: 'Interdit' });
    expect(a.get('c')?.status).toBe('pending');
  });
  it('une modification pendant l’envoi repart ensuite', async () => {
    await a.submit('1', 'producer', null, { nom: 'v1' });
    server.onPush = async () => { server.onPush = undefined; await a.submit('1', 'producer', null, { nom: 'v2' }); };
    await sync(a, server);
    expect(a.get('1')?.status).toBe('pending');
    await sync(a, server);
    expect(server.rows.get('1')?.data.nom).toBe('v2');
    expect(a.get('1')?.status).toBe('synced');
  });
});

describe('conflits', () => {
  beforeEach(async () => {
    await a.submit('1', 'producer', null, { nom: 'base' });
    await sync(a, server);
    await sync(b, server);
    await a.submit('1', 'producer', null, { nom: 'de A' });
    await b.submit('1', 'producer', null, { nom: 'de B' });
    await sync(a, server);
    await sync(b, server);
  });
  it('garde les deux versions', () => {
    expect(b.get('1')).toMatchObject({ status: 'conflict', data: { nom: 'de B' }, remote: { data: { nom: 'de A' } } });
    expect(server.rows.get('1')?.data.nom).toBe('de A');
  });
  it('garder la mienne', async () => {
    await b.resolveConflict('1', 'mine');
    await sync(b, server);
    await sync(a, server);
    expect(a.get('1')?.data?.nom).toBe('de B');
  });
  it('prendre l’autre', async () => {
    await b.resolveConflict('1', 'theirs');
    expect(b.get('1')).toMatchObject({ status: 'synced', data: { nom: 'de A' } });
  });
  it('un brouillon ouvert n’est pas écrasé, puis se met à jour si on l’abandonne', async () => {
    await b.resolveConflict('1', 'theirs');
    await b.saveDraft('1', 'producer', null, { nom: 'en cours' });
    await a.submit('1', 'producer', null, { nom: 'encore A' });
    await sync(a, server);
    await sync(b, server);
    expect(b.get('1')?.draft).toEqual({ nom: 'en cours' });
    await b.discardDraft('1');
    expect(b.get('1')?.data?.nom).toBe('encore A');
  });
});

describe('suppressions', () => {
  it('se propagent', async () => {
    await a.submit('1', 'producer', null, { nom: 'A' });
    await sync(a, server);
    await sync(b, server);
    await a.remove('1');
    expect(a.list('producer')).toHaveLength(0);
    await sync(a, server);
    await sync(b, server);
    expect(b.get('1')).toBeUndefined();
  });
});
