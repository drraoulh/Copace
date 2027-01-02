import { StrictMode, useEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { FORMS } from '@mobile/forms';
import { changePassword, get, refresh, resume, signIn, signOut, startDemo, supabase, useApp, type Saved } from './data';
import logo from './logo.png';
import { MapPage } from './MapPage';
import { Advances, Children, Dashboard, Detail, Inspections, Lots, Producers, Purchases, Store, Team, Trainings, type Open } from './pages';
import { nameOf } from './RecordView';
import { Action, Drawer } from './ui';
import './style.css';

const PAGES: Record<string, { title: string; view: (p: Open) => React.ReactNode; admin?: boolean }> = {
  '': { title: 'Tableau de bord', view: () => <Dashboard /> },
  producteurs: { title: 'Producteurs', view: (p) => <Producers {...p} /> },
  carte: { title: 'Carte', view: (p) => <MapPage {...p} /> },
  achats: { title: 'Achats', view: (p) => <Purchases {...p} /> },
  lots: { title: 'Lots', view: (p) => <Lots {...p} /> },
  magasin: { title: 'Magasin', view: (p) => <Store {...p} /> },
  avances: { title: 'Avances', view: (p) => <Advances {...p} /> },
  inspections: { title: 'Inspections', view: (p) => <Inspections {...p} /> },
  formations: { title: 'Formations', view: (p) => <Trainings {...p} /> },
  enfants: { title: 'Suivi des enfants', view: (p) => <Children {...p} /> },
  equipe: { title: 'Équipe', view: () => <Team />, admin: true },
};
const useHash = () => useSyncExternalStore((f) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, () => location.hash.slice(1));

function Login() {
  const { error } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  return (
    <main className="login">
      <img src={logo} alt="COOPACE COOP-CA" width="270" />
      <h1>Espace des responsables</h1>
      {supabase && <form onSubmit={(e) => e.preventDefault()}>
        <label>Email <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Mot de passe <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <Action className="primary" disabled={!email || !password} run={() => signIn(email, password)}>Se connecter</Action>
      </form>}
      {error && <p className="error" role="alert">{error}</p>}
      <Action className={supabase ? '' : 'primary'} run={startDemo}>Essayer avec des données d’exemple</Action>
      {!supabase && <p className="muted">La connexion sera active quand le serveur sera installé.</p>}
    </main>
  );
}

function MyPassword({ onClose }: { onClose: () => void }) {
  const [old, setOld] = useState('');
  const [next, setNext] = useState('');
  return (
    <Drawer title="Changer mon mot de passe" onClose={onClose}>
      <label>Mot de passe actuel <input type="password" autoComplete="current-password" value={old} onChange={(e) => setOld(e.target.value)} /></label>
      <label>Nouveau mot de passe <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></label>
      <p className="muted">Au moins 10 caractères.</p>
      <Action className="primary" disabled={!old || next.length < 10} run={() => changePassword(old, next).then(onClose)}>Changer</Action>
    </Drawer>
  );
}

function App() {
  const app = useApp();
  const hash = useHash();
  const [open, setOpen] = useState<string | null>(null);
  const [pass, setPass] = useState(false);
  useEffect(() => { void resume(); }, []);
  useEffect(() => { scrollTo(0, 0); }, [hash]);
  if (!app.me) return <Login />;
  const pages = Object.entries(PAGES).filter(([, p]) => !p.admin || app.me!.role === 'admin');
  const page = pages.find(([k]) => k === hash)?.[1] ?? PAGES[''];
  const rec = get(open);
  return (
    <div className="app">
      <nav aria-label="Menu principal">
        <img src={logo} alt="COOPACE COOP-CA" width="170" />
        {pages.map(([k, p]) => <a key={k} href={`#${k}`} aria-current={p === page ? 'page' : undefined}>{p.title}</a>)}
        <div className="me"><strong>{app.me.name}</strong>{!app.demo && <button onClick={() => setPass(true)}>Mot de passe</button>}<button onClick={() => void signOut()}>{app.demo ? 'Quitter la démonstration' : 'Se déconnecter'}</button></div>
      </nav>
      <main key={hash}>
        <header className="top"><h1>{page.title}</h1><span className="muted">{app.loadedAt && `Mis à jour à ${app.loadedAt.toLocaleTimeString('fr-FR', { timeStyle: 'short' })}`}</span><button disabled={app.loading} onClick={() => void refresh()}>{app.loading ? 'Chargement…' : 'Actualiser'}</button></header>
        {app.demo && <p className="note">Démonstration : toutes les données sont inventées et disparaissent quand vous fermez la page.</p>}
        {app.error && <p className="error" role="alert">{app.error}</p>}
        {page.view({ open: (r: Saved) => setOpen(r.id) })}
      </main>
      {pass && <MyPassword onClose={() => setPass(false)} />}
      {rec && <Drawer title={`${FORMS[rec.type].title} : ${nameOf(rec)}`} onClose={() => setOpen(null)}><Detail key={rec.id} rec={rec} open={(r) => setOpen(r.id)} /></Drawer>}
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
