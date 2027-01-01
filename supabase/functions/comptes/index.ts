// Création des comptes et nouveaux mots de passe, réservés aux administrateurs.
import { createClient } from 'npm:@supabase/supabase-js@2';

const key = (name: string) => JSON.parse(Deno.env.get(name)!).default as string;
const url = Deno.env.get('SUPABASE_URL')!;
const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*, authorization, x-client-info, apikey, content-type' };
const reply = (body: unknown) => Response.json(body, { headers: CORS });
const no = (error: string) => reply({ error });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  try {
    // La base vérifie elle-même le jeton et le rôle de la personne qui appelle.
    const caller = createClient(url, key('SUPABASE_PUBLISHABLE_KEYS'), {
      ...noSession, global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: role } = await caller.rpc('my_role');
    if (role !== 'admin') return no('Réservé aux administrateurs.');

    const { action, id, email, name, password } = await req.json();
    if (typeof password !== 'string' || password.length < 10) return no('Le mot de passe doit avoir au moins 10 caractères.');
    const admin = createClient(url, key('SUPABASE_SECRET_KEYS'), noSession).auth.admin;

    if (action === 'creer') {
      if (typeof email !== 'string' || typeof name !== 'string' || !name.trim()) return no('Le nom et l’email sont obligatoires.');
      const { data, error } = await admin.createUser({ email: email.trim(), password, email_confirm: true, user_metadata: { name: name.trim() } });
      if (error) return no(error.code === 'email_exists' ? 'Un compte existe déjà avec cet email.' : error.code === 'validation_failed' ? 'Cet email n’est pas valable.' : 'Le compte n’a pas pu être créé.');
      return reply({ id: data.user.id });
    }
    if (action === 'mot-de-passe') {
      const { data: target } = await caller.from('profiles').select('role').eq('id', String(id)).maybeSingle();
      if (!target) return no('Ce compte n’existe pas.');
      if (target.role === 'admin') return no('Un administrateur change lui-même son mot de passe.');
      const { error } = await admin.updateUserById(String(id), { password });
      return error ? no('Le mot de passe n’a pas pu être changé.') : reply({ id });
    }
    return no('Demande inconnue.');
  } catch (e) {
    console.error(e);
    return no('Le serveur n’a pas pu répondre. Réessayez.');
  }
});
