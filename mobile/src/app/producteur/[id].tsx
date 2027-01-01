import { Stack, useLocalSearchParams } from 'expo-router';
import { Linking, View } from 'react-native';
import { Page } from '../../components/Page';
import { Photo } from '../../components/Photo';
import { ageFrom, fcfa, ha, isoToFr, kg } from '../../core/format';
import type { PhotoValue, Rec, RecordType } from '../../core/types';
import { createNew, nameOf, openForm, openRecord } from '../../data/links';
import { useRepo } from '../../data/session';
import { currentDecision, inspectionResult, isLate, netKg, owed, plotArea, totalFcfa } from '../../forms';
import { Button, Card, Empty, List, Notice, Row, Section, StatusTag, T } from '../../ui/kit';
import { C } from '../../ui/theme';

export default function ProducerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const repo = useRepo();
  const rec = repo.get(id);
  if (!rec?.data || rec.deleted) return <Page><Notice kind="warn">Cette fiche n’est plus sur ce téléphone.</Notice></Page>;
  const v = rec.data;
  const plots = repo.list('plot', id);
  const purchases = repo.list('purchase', id);
  const saved = purchases.filter((p) => p.data);
  const advances = repo.list('advance', id);
  const debt = owed(advances, saved);
  const trainings = repo.list('training').filter((t) => (t.data?.participants as string[] | undefined)?.includes(id));
  const age = ageFrom(v.dateNaissance);

  const block = (type: RecordType, title: string, add: string, empty: string, rows: Rec[], line: (r: Rec) => { sub: string; right?: string }) => (
    <Section title={title} action={<Button kind="plain" icon="add" title={add} onPress={() => createNew(type, id)} />}>
      {rows.length ? <List>{rows.map((r) => <Row key={r.id} title={nameOf(r)} {...line(r)} badge={<StatusTag rec={r} />} onPress={() => openRecord(r)} />)}</List> : <Empty>{empty}</Empty>}
    </Section>
  );
  const val = (r: Rec) => (r.draft ?? r.data)!;
  const person = (r: Rec) => { const a = ageFrom(val(r).dateNaissance); return [val(r).lien ?? val(r).statut, a !== null && `${a} ans`].filter(Boolean).join(', '); };
  return (
    <Page>
      <Stack.Screen options={{ title: nameOf(rec) }} />
      <Card>
        <View style={{ flexDirection: 'row', gap: 14 }}>
          {!!v.photo && <Photo value={v.photo as PhotoValue} label={`Photo de ${nameOf(rec)}`} style={{ width: 84, height: 84, borderRadius: 10 }} />}
          <View style={{ flex: 1, gap: 4 }}>
            <T kind="h2">{String(v.nom)}</T>
            <T>{[v.genre, age !== null && `${age} ans`, v.typeProducteur].filter(Boolean).join(', ')}</T>
            <T kind="muted">{[v.village, `secteur ${v.secteur}`].join(', ')}</T>
            {currentDecision(repo.list('inspection', id)) === 'Suspendu' && <T style={{ color: C.red, fontWeight: '600' }}>Suspendu de la certification</T>}
            <StatusTag rec={rec} />
          </View>
        </View>
        <T>{(v.cultures as string[]).join(', ')}</T>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button style={{ flex: 1 }} kind="secondary" icon="create-outline" title="Modifier" onPress={() => openForm('producer', id)} />
          {!!v.telephone && <Button style={{ flex: 1 }} kind="secondary" icon="call-outline" title="Appeler" onPress={() => void Linking.openURL(`tel:+237${v.telephone}`)} />}
        </View>
      </Card>
      {block('plot', 'Parcelles', 'Parcelle', 'Ajoutez une parcelle pour pouvoir acheter son cacao.', plots, (r) => ({
        sub: [val(r).produit, val(r).contour ? 'contour tracé' : 'sans contour'].filter(Boolean).join(', '), right: ha(plotArea(val(r))),
      }))}
      {plots.some((p) => p.data) && (
        <Section title="Achats" action={<Button kind="plain" icon="add" title="Nouvel achat" onPress={() => createNew('purchase', id)} />}>
          {saved.length > 0 && <T kind="muted">Total : {kg(saved.reduce((a, p) => a + netKg(p.data!), 0))}, {fcfa(saved.reduce((a, p) => a + totalFcfa(p.data!), 0))}</T>}
          {purchases.length ? <List>{purchases.map((p) => <Row key={p.id} title={isoToFr(val(p).date)} sub={[val(p).paiement, val(p).recu].filter(Boolean).join(', ')} right={kg(Math.max(0, netKg(val(p))))} badge={<StatusTag rec={p} />} onPress={() => openRecord(p)} />)}</List> : <Empty>Aucun achat pour le moment.</Empty>}
        </Section>
      )}
      {debt > 0 && <Notice kind="info" title={`Avance à rembourser : ${fcfa(debt)}`}>Elle peut être retenue sur son prochain achat.</Notice>}
      {block('advance', 'Avances', 'Avance', 'Aucune avance enregistrée.', advances, (r) => ({
        sub: isoToFr(val(r).date), right: val(r).montant ? `${val(r).operation === 'Remboursement' ? '− ' : ''}${fcfa(Number(val(r).montant))}` : undefined,
      }))}
      {plots.some((p) => p.data) && block('inspection', 'Inspections internes', 'Inspection', 'Aucune visite enregistrée.', repo.list('inspection', id), (r) => {
        const score = inspectionResult(val(r)).score;
        return { sub: String(val(r).decision ?? (r.data ? 'Décision en attente' : '')), right: score === null ? undefined : `${score} %` };
      })}
      {repo.list('inspection', id).some((i) => i.data && inspectionResult(i.data).bad.length) &&
        block('correction', 'Actions correctives', 'Correction', 'Aucune action enregistrée.', repo.list('correction', id), (r) => ({ sub: val(r).statut === 'Terminée' ? 'Terminée' : `${isLate(val(r)) ? 'En retard, prévue' : 'Prévue'} le ${isoToFr(val(r).cible)}` }))}
      {block('family', 'Famille', 'Membre', 'Aucun membre enregistré.', repo.list('family', id), (r) => ({ sub: person(r) }))}
      {repo.list('family', id).some((f) => { const a = ageFrom(f.data?.dateNaissance); return a !== null && a < 18; }) &&
        block('child', 'Suivi des enfants', 'Suivi', 'Aucun entretien enregistré.', repo.list('child', id), (r) => ({ sub: [isoToFr(val(r).date), val(r).conclusion].filter(Boolean).join(', ') }))}
      {repo.list('child', id).some((c) => c.data) &&
        block('action', 'Actions de remédiation', 'Action', 'Aucune action enregistrée.', repo.list('action', id), (r) => ({ sub: `${val(r).statut ?? ''}, prévue le ${isoToFr(val(r).cible)}` }))}
      {block('worker', 'Ouvriers', 'Ouvrier', 'Aucun ouvrier enregistré.', repo.list('worker', id), (r) => ({ sub: person(r) }))}
      {trainings.length > 0 && (
        <Section title="Formations suivies">
          <List>{trainings.map((r) => <Row key={r.id} title={nameOf(r)} sub={isoToFr(r.data!.date)} onPress={() => openRecord(r)} />)}</List>
        </Section>
      )}
    </Page>
  );
}
