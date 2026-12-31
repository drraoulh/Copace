import { router } from 'expo-router';
import { Page } from '../components/Page';
import { isoToFr } from '../core/format';
import { nameOf, openRecord } from '../data/links';
import { useRepo } from '../data/session';
import { isLate } from '../forms';
import { Button, Empty, List, Notice, Row, Section, StatusTag, T } from '../ui/kit';
import { C } from '../ui/theme';

export default function Children() {
  const repo = useRepo();
  const checks = repo.list('child');
  const open = repo.list('action').filter((a) => (a.draft ?? a.data)!.statut !== 'Terminée')
    .sort((a, b) => String((a.draft ?? a.data)!.cible ?? '').localeCompare(String((b.draft ?? b.data)!.cible ?? '')));
  return (
    <Page>
      <Notice kind="info" title="Informations confidentielles">Seuls l’auteur du suivi et les responsables du secteur y ont accès.</Notice>
      <Section title="Actions à mener">
        {open.length ? <List>{open.map((a) => {
          const v = (a.draft ?? a.data)!;
          return <Row key={a.id} title={nameOf(a)} sub={nameOf(repo.get(a.parentId))} badge={<T style={{ color: isLate(v) ? C.red : C.muted }}>{isLate(v) ? 'En retard, prévue' : 'Prévue'} le {isoToFr(v.cible)}</T>} onPress={() => openRecord(a)} />;
        })}</List> : <Empty>Aucune action en cours.</Empty>}
      </Section>
      <Section title="Entretiens">
        {checks.length ? <List>{checks.map((c) => {
          const v = (c.draft ?? c.data)!;
          return <Row key={c.id} title={nameOf(c)} sub={[isoToFr(v.date), v.conclusion].filter(Boolean).join(', ')} badge={<StatusTag rec={c} />} onPress={() => openRecord(c)} />;
        })}</List> : <Empty>Pour commencer, ouvrez un producteur et enregistrez l’enfant dans sa famille.</Empty>}
        <Button kind="secondary" title="Choisir un producteur" onPress={() => router.navigate('/producteurs')} />
      </Section>
    </Page>
  );
}
