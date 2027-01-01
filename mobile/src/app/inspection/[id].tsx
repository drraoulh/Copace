import { Stack, useLocalSearchParams } from 'expo-router';
import { Page } from '../../components/Page';
import { isoToFr, plural } from '../../core/format';
import { createNew, nameOf, openForm, openRecord } from '../../data/links';
import { useRepo } from '../../data/session';
import { inspectionResult, isLate, withoutFix } from '../../forms';
import { Button, Card, List, Notice, Row, Section, StatusTag, T } from '../../ui/kit';
import { C } from '../../ui/theme';

export default function Inspection() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const repo = useRepo();
  const rec = repo.get(id);
  if (!rec?.data || rec.deleted) return <Page><Notice kind="warn">Cette inspection n’est plus sur ce téléphone.</Notice></Page>;
  const v = rec.data, r = inspectionResult(v), producer = repo.get(rec.parentId);
  const fixes = repo.list('correction', rec.parentId!).filter((f) => (f.draft ?? f.data)?.inspection === id);
  const left = withoutFix(rec, fixes);
  return (
    <Page>
      <Stack.Screen options={{ title: nameOf(rec) }} />
      <Card>
        <T kind="muted">{nameOf(producer)}</T>
        <T kind="h1" style={{ color: r.critical.length ? C.red : C.green }}>{r.score === null ? 'Aucun point vérifié' : `${r.score} % conforme`}</T>
        <T>{r.bad.length ? `${plural(r.bad.length, 'point')} à corriger${r.critical.length ? `, dont ${r.critical.length} critique${r.critical.length > 1 ? 's' : ''}` : ''}` : 'Aucun point à corriger'}</T>
        <T kind="muted">Visite faite par {String(v.inspecteur)}. Avis : {String(v.avis).toLowerCase()}.</T>
        <StatusTag rec={rec} />
      </Card>
      {v.decision
        ? <Notice kind={v.decision === 'Suspendu' ? 'error' : 'info'} title={String(v.decision)}>{`Décidé le ${isoToFr(v.decisionDate)} par ${v.decisionPar}.${v.decisionMotif ? ` ${v.decisionMotif}` : ''}`}</Notice>
        : <Notice kind="warn" title="Décision en attente">Le responsable décide depuis le site de gestion.</Notice>}
      {r.bad.length > 0 && (
        <Section title="Points à corriger">
          <List>{r.bad.map((c) => <Row key={c.key} title={c.label} sub={String(v[`${c.key}Constat`] ?? '')} badge={c.critical ? <T style={{ color: C.red }}>Point critique</T> : undefined} />)}</List>
        </Section>
      )}
      {left.length > 0 && <Button icon="build-outline" title={`Prévoir une correction (${left.length})`} onPress={() => createNew('correction', rec.parentId!)} />}
      {fixes.length > 0 && (
        <Section title="Actions correctives">
          <List>{fixes.map((f) => {
            const d = (f.draft ?? f.data)!;
            return <Row key={f.id} title={nameOf(f)} sub={d.statut === 'Terminée' ? `Vérifiée le ${isoToFr(d.fin)}` : `${isLate(d) ? 'En retard, prévue' : 'Prévue'} le ${isoToFr(d.cible)}`} badge={<StatusTag rec={f} />} onPress={() => openRecord(f)} />;
          })}</List>
        </Section>
      )}
      {!v.decision && <Button kind="secondary" icon="create-outline" title="Modifier l’inspection" onPress={() => openForm('inspection', id, rec.parentId)} />}
      {producer && <List><Row icon="person-outline" title={nameOf(producer)} onPress={() => openRecord(producer)} /></List>}
    </Page>
  );
}
