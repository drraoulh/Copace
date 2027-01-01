import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { inputStyle } from '../../components/Field';
import { Password } from '../../components/Password';
import { Page } from '../../components/Page';
import { plural } from '../../core/format';
import type { Rec } from '../../core/types';
import { nameOf, openForm } from '../../data/links';
import { useRepo, useSession } from '../../data/session';
import { FORMS } from '../../forms';
import { Button, Card, isDraft, List, Notice, Row, Section, T } from '../../ui/kit';
import { confirm } from '../../ui/confirm';
import { C } from '../../ui/theme';

const show = (v: unknown): string => {
  if (v === undefined || v === null) return 'vide';
  if (typeof v === 'boolean') return v ? 'oui' : 'non';
  if (Array.isArray(v)) return v.join(', ');
  return typeof v === 'object' ? 'modifié' : String(v);
};

function Conflict({ rec }: { rec: Rec }) {
  const repo = useRepo();
  const mine = rec.data ?? {};
  const theirs = rec.remote?.data ?? {};
  const changed = FORMS[rec.type].sections.flatMap((s) => s.fields)
    .filter((f) => f.type !== 'computed' && JSON.stringify(mine[f.key]) !== JSON.stringify(theirs[f.key]));
  return (
    <Card>
      <T kind="strong">{FORMS[rec.type].title} : {nameOf(rec)}</T>
      {rec.deleted && <T>Vous avez supprimé cette fiche, mais un collègue l’a modifiée.</T>}
      {rec.remote?.deleted && <T>Un collègue a supprimé cette fiche.</T>}
      {!rec.deleted && !rec.remote?.deleted && changed.map((f) => (
        <View key={f.key}><T kind="muted">{f.label}</T><T>Vous : {show(mine[f.key])}</T><T>Collègue : {show(theirs[f.key])}</T></View>
      ))}
      <Button title="Garder ma version" onPress={() => void repo.resolveConflict(rec.id, 'mine')} />
      <Button title="Garder celle du collègue" kind="secondary" onPress={() => void repo.resolveConflict(rec.id, 'theirs')} />
    </Card>
  );
}

export default function SyncScreen() {
  const repo = useRepo();
  const { profile, sync, syncNow, signIn, signOut } = useSession();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const all = repo.everything();
  const by = (st: Rec['status']) => all.filter((r) => r.status === st);
  const drafts = all.filter((r) => !r.deleted && isDraft(r));
  const pending = by('pending');
  const errors = by('error');
  const conflicts = by('conflict');
  const unsent = all.filter((r) => r.status !== 'synced' || isDraft(r)).length;

  const reconnect = async () => {
    setError('');
    try {
      await signIn(profile!.email!, password);
      setPassword('');
      void syncNow();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  const leave = async () => {
    const lost = unsent && !profile?.demo ? `Attention : ${plural(unsent, 'fiche')} pas encore ${unsent > 1 ? 'envoyées seront perdues' : 'envoyée sera perdue'}. ` : '';
    if (await confirm('Se déconnecter ?', `${lost}Toutes les données seront effacées de ce téléphone.`, lost ? 'Tout effacer' : 'Se déconnecter', true)) await signOut();
  };
  return (
    <Page>
      <Card>
        <T kind="h2">{pending.length ? `${plural(pending.length, 'fiche')} à envoyer` : 'Tout est envoyé'}</T>
        <T kind="muted">{sync.lastAt ? `Dernier envoi : ${new Date(sync.lastAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}` : 'Aucun envoi pour le moment.'}</T>
        <Button title={sync.busy ? 'Envoi en cours' : 'Envoyer et recevoir'} icon="sync" busy={sync.busy} onPress={() => void syncNow()} />
        {profile?.demo && <T kind="muted">En démonstration, l’envoi est simulé.</T>}
      </Card>
      {sync.expired && (
        <Notice kind="warn" title="Votre session a expiré">
          <View style={{ gap: 10 }}>
            <T>Vos fiches sont gardées sur ce téléphone. Entrez votre mot de passe pour les envoyer.</T>
            <TextInput style={inputStyle} secureTextEntry value={password} onChangeText={setPassword} placeholder="Mot de passe" accessibilityLabel="Mot de passe" placeholderTextColor={C.muted} />
            <Button title="Se reconnecter" disabled={!password} onPress={() => void reconnect()} />
            {!!error && <T style={{ color: C.red }}>{error}</T>}
          </View>
        </Notice>
      )}
      {!!sync.error && <Notice kind="error" title="L’envoi s’est arrêté">{sync.error}</Notice>}
      {sync.report?.offline && <Notice kind="warn" title="Pas de connexion">Vos fiches sont en sécurité sur ce téléphone. L’envoi reprendra avec le réseau.</Notice>}
      {conflicts.length > 0 && <Section title="Choisir la bonne version">{conflicts.map((r) => <Conflict key={r.id} rec={r} />)}</Section>}
      {errors.length > 0 && (
        <Section title="Fiches refusées">
          {errors.map((r) => (
            <Card key={r.id}>
              <T kind="strong">{FORMS[r.type].title} : {nameOf(r)}</T>
              <T>{r.error ?? ''}</T>
              {!r.deleted && <Button title="Corriger" kind="secondary" onPress={() => openForm(r.type, r.id, r.parentId)} />}
              <Button title="Réessayer" kind="plain" onPress={() => void repo.retry(r.id).then(syncNow)} />
            </Card>
          ))}
        </Section>
      )}
      {drafts.length > 0 && (
        <Section title="Brouillons">
          <T kind="muted">Ils ne partent pas tant que la fiche n’est pas enregistrée.</T>
          <List>{drafts.map((r) => <Row key={r.id} title={nameOf(r)} sub={FORMS[r.type].title} onPress={() => openForm(r.type, r.id, r.parentId)} />)}</List>
        </Section>
      )}
      <Section title="Compte">
        <Card>
          <T kind="strong">{profile?.name}</T>
          <T kind="muted">{profile?.role}, {profile?.sectors.join(', ') || 'aucun secteur'}</T>
          {!!profile?.email && !profile.demo && <Password email={profile.email} />}
          <Button title={profile?.demo ? 'Quitter la démonstration' : 'Se déconnecter'} kind="danger" onPress={() => void leave()} />
        </Card>
      </Section>
    </Page>
  );
}
