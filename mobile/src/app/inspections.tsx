import { useState } from 'react';
import { TextInput } from 'react-native';
import { inputStyle } from '../components/Field';
import { Page } from '../components/Page';
import { isoToFr, norm, plural } from '../core/format';
import { createNew, nameOf, openRecord } from '../data/links';
import { useRepo } from '../data/session';
import { campaignStart, inspectionResult, isLate } from '../forms';
import { Empty, List, Row, Section, StatusTag, T } from '../ui/kit';
import { C } from '../ui/theme';

const SHOWN = 30;
export default function Inspections() {
  const repo = useRepo();
  const [q, setQ] = useState('');
  const from = campaignStart();
  const visits = repo.list('inspection').filter((i) => String((i.draft ?? i.data)!.date) >= from);
  const seen = new Set(visits.map((i) => i.parentId));
  const withPlot = new Set(repo.list('plot').filter((p) => p.data).map((p) => p.parentId));
  const members = repo.list('producer').filter((p) => p.data && p.data.actif !== false && withPlot.has(p.id));
  const todo = members.filter((p) => !seen.has(p.id) && norm(`${p.data!.nom} ${p.data!.village}`).includes(norm(q))).sort((a, b) => String(a.data!.village).localeCompare(String(b.data!.village), 'fr') || nameOf(a).localeCompare(nameOf(b), 'fr'));
  const fixes = repo.list('correction').filter((c) => (c.draft ?? c.data)!.statut !== 'Terminée').sort((a, b) => String((a.draft ?? a.data)!.cible ?? '').localeCompare(String((b.draft ?? b.data)!.cible ?? '')));
  return (
    <Page>
      <T>{members.filter((p) => seen.has(p.id)).length} sur {plural(members.length, 'producteur')} avec parcelle, visités depuis le {isoToFr(from)}.</T>
      {fixes.length > 0 && (
        <Section title="Corrections à vérifier">
          <List>{fixes.map((c) => {
            const v = (c.draft ?? c.data)!;
            return <Row key={c.id} title={nameOf(c)} sub={nameOf(repo.get(c.parentId))} badge={<T style={{ color: isLate(v) ? C.red : C.muted }}>{isLate(v) ? 'En retard, prévue' : 'Prévue'} le {isoToFr(v.cible)}</T>} onPress={() => openRecord(c)} />;
          })}</List>
        </Section>
      )}
      <Section title="Pas encore visités">
        <TextInput style={inputStyle} accessibilityLabel="Chercher un producteur" placeholder="Nom ou village" placeholderTextColor={C.muted} value={q} onChangeText={setQ} />
        {todo.length ? <List>{todo.slice(0, SHOWN).map((p) => <Row key={p.id} title={nameOf(p)} sub={String(p.data!.village)} onPress={() => createNew('inspection', p.id)} />)}</List> : <Empty>{q ? 'Aucun résultat.' : 'Tous les producteurs ont été visités.'}</Empty>}
        {todo.length > SHOWN && <T kind="muted">{SHOWN} affichés sur {todo.length}. Cherchez un nom ou un village.</T>}
      </Section>
      <Section title="Visites de la campagne">
        {visits.length ? <List>{visits.map((i) => {
          const v = (i.draft ?? i.data)!, score = inspectionResult(v).score;
          return <Row key={i.id} title={nameOf(repo.get(i.parentId))} sub={[isoToFr(v.date), v.decision ?? 'décision en attente'].filter(Boolean).join(', ')} right={score === null ? undefined : `${score} %`} badge={<StatusTag rec={i} />} onPress={() => openRecord(i)} />;
        })}</List> : <Empty>Aucune visite pour le moment.</Empty>}
      </Section>
    </Page>
  );
}
