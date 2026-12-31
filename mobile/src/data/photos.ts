import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import type { PhotoValue } from '../core/types';
import { supabase } from './supabase';

const dir = () => {
  const d = new Directory(Paths.document, 'photos');
  if (!d.exists) d.create();
  return d;
};
/** Range la photo dans l'application. Seul le nom est gardé : le chemin complet change sur iOS. */
export async function keepPhoto(uri: string): Promise<PhotoValue> {
  const name = `${randomUUID()}.jpg`;
  await new File(uri).copy(new File(dir(), name));
  return { file: name };
}
export const readPhoto = (file: string) => new File(dir(), file).arrayBuffer();
export async function photoUri(p: PhotoValue): Promise<string | null> {
  const local = new File(dir(), p.file);
  if (local.exists) return local.uri;
  if (!p.remotePath || !supabase) return null;
  const { data } = await supabase.storage.from('photos').createSignedUrl(p.remotePath, 600);
  return data?.signedUrl ?? null;
}
export async function wipePhotos() {
  const d = dir();
  if (d.exists) d.delete();
}
