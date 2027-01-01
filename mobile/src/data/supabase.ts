import { createClient, processLock } from '@supabase/supabase-js';
import { store } from './instance';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** null tant que le serveur n'est pas configuré : l'application propose alors seulement la démonstration. */
export const supabase = url && key
  ? createClient(url, key, {
      auth: {
        // La session est rangée dans la base chiffrée du téléphone.
        storage: {
          getItem: (k) => store.getKv(k),
          setItem: (k, v) => store.setKv(k, v),
          removeItem: (k) => store.setKv(k, null),
        },
        autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, lock: processLock,
      },
    })
  : null;

/** L'ancien mot de passe est vérifié d'abord : un téléphone prêté ne suffit pas pour prendre le compte. */
export async function changePassword(email: string, old: string, next: string) {
  const check = await supabase!.auth.signInWithPassword({ email, password: old });
  if (check.error) throw new Error(check.error.status === 400 ? 'Le mot de passe actuel est incorrect.' : 'Connexion impossible. Vérifiez le réseau.');
  const { error } = await supabase!.auth.updateUser({ password: next, current_password: old });
  if (error) throw new Error(error.code === 'same_password' ? 'Choisissez un mot de passe différent de l’ancien.' : error.code === 'weak_password' ? 'Ce mot de passe est trop simple.' : 'Le mot de passe n’a pas pu être changé.');
}
