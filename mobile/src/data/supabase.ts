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
