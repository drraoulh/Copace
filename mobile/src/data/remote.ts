import type { SupabaseClient } from '@supabase/supabase-js';
import { readPhoto } from './photos';
import { AuthError, OfflineError, type PushResult, type Remote } from './sync';

type Failure = { message: string; code?: string; status?: number | string; statusCode?: string };
function fail(e: Failure, status?: number): never {
  const st = Number(status ?? e.status ?? e.statusCode ?? 0);
  if (st === 401 || e.code === 'PGRST301' || e.code === 'PGRST303') throw new AuthError('Votre session a expiré.');
  if (!st || st >= 500 || st === 429) throw new OfflineError(e.message);
  throw new Error(e.message);
}

export function supabaseRemote(sb: SupabaseClient): Remote {
  return {
    async uploadPhoto(recordId, file) {
      const path = `${recordId}/${file}`;
      const { error } = await sb.storage.from('photos').upload(path, await readPhoto(file), { contentType: 'image/jpeg' });
      const f = error as (Failure & { error?: string }) | null;
      // Déjà envoyée lors d'un essai précédent.
      if (f && f.statusCode !== '409' && f.status !== 409 && !/exists/i.test(f.message)) fail(f);
      return path;
    },
    async push(rec) {
      const { data, error, status } = await sb.rpc('push_record', {
        p_id: rec.id, p_type: rec.type, p_parent: rec.parentId, p_data: rec.data, p_base_version: rec.serverVersion, p_deleted: rec.deleted,
      });
      if (error) fail(error, status);
      return data as PushResult;
    },
    async pull(since, limit) {
      const { data, error, status } = await sb.from('records')
        .select('id,type,parent_id,data,version,deleted,created_at,created_by,seq').gt('seq', since).order('seq').limit(limit);
      if (error) fail(error, status);
      return (data ?? []).map((r) => ({
        id: r.id, type: r.type, parentId: r.parent_id, data: r.data, version: r.version, deleted: r.deleted,
        createdAt: r.created_at, createdBy: r.created_by, seq: r.seq,
      }));
    },
  };
}

/** Démonstration : accepte tout, n'envoie rien. */
export const demoRemote: Remote = {
  uploadPhoto: async (id, file) => `${id}/${file.slice(0, 20)}`,
  push: async (rec) => ({ ok: true, version: rec.serverVersion + 1 }),
  pull: async () => [],
};
