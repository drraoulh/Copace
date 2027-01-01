import type { PhotoValue, Rec, RecordType, RemoteCopy, Values } from '../core/types';
import type { Repo } from './repo';

export class OfflineError extends Error {}
/** La session a expiré : les données restent sur le téléphone jusqu'à la reconnexion. */
export class AuthError extends Error {}

export type PushResult = { ok: true; version: number } | ({ ok: false } & RemoteCopy);
export type RemoteRow = RemoteCopy & {
  id: string; type: RecordType; parentId: string | null; createdAt: string; createdBy: string; seq: number;
};

/** Le serveur, vu par la synchronisation. Doit lever OfflineError quand le réseau manque. */
export interface Remote {
  uploadPhoto(recordId: string, file: string): Promise<string>;
  push(rec: Rec): Promise<PushResult>;
  pull(sinceSeq: number, limit: number): Promise<RemoteRow[]>;
}

const ORDER: RecordType[] = ['producer', 'plot', 'family', 'worker', 'advance', 'lot', 'purchase', 'stock', 'child', 'action', 'inspection', 'correction', 'training'];
const PAGE = 200;
const CURSOR = 'sync_cursor';

const isPhoto = (v: unknown): v is PhotoValue => typeof v === 'object' && v !== null && 'file' in v;

export type SyncReport = { sent: number; received: number; failed: number; offline: boolean };

export async function sync(repo: Repo, remote: Remote): Promise<SyncReport> {
  const report: SyncReport = { sent: 0, received: 0, failed: 0, offline: false };
  try {
    const rank = (r: Rec) => (r.deleted ? ORDER.length - ORDER.indexOf(r.type) : ORDER.indexOf(r.type));
    const queue = repo.everything().filter((r) => r.status === 'pending' && r.data).sort((a, b) => rank(a) - rank(b));
    for (const { id } of queue) {
      const rec = repo.get(id);
      if (!rec?.data || rec.status !== 'pending') continue;
      const parent = repo.get(rec.parentId);
      if (parent && parent.serverVersion === 0) continue; // le producteur doit partir d'abord
      try {
        const data: Values = { ...rec.data };
        if (!rec.deleted) {
          for (const [k, v] of Object.entries(data)) {
            if (isPhoto(v) && !v.remotePath) data[k] = { ...v, remotePath: await remote.uploadPhoto(rec.id, v.file) };
          }
        }
        const res = await remote.push({ ...rec, data });
        if (res.ok) {
          await repo.markPushed(rec, res.version, data);
          report.sent++;
        } else {
          const { ok: _, ...copy } = res;
          await repo.markFailed(rec.id, 'conflict', 'Un collègue a modifié cette fiche en même temps.', copy);
          report.failed++;
        }
      } catch (e) {
        if (e instanceof OfflineError || e instanceof AuthError) throw e;
        await repo.markFailed(rec.id, 'error', e instanceof Error ? e.message : String(e));
        report.failed++;
      }
    }

    let cursor = Number((await repo.store.getKv(CURSOR)) ?? 0);
    for (;;) {
      const rows = await remote.pull(cursor, PAGE);
      for (const row of rows) {
        const known = repo.get(row.id)?.serverVersion ?? 0;
        await repo.receive(row);
        if (row.version > known) report.received++;
        cursor = row.seq;
      }
      if (rows.length) await repo.store.setKv(CURSOR, String(cursor));
      if (rows.length < PAGE) break;
    }
  } catch (e) {
    if (!(e instanceof OfflineError)) throw e;
    report.offline = true;
  }
  return report;
}
