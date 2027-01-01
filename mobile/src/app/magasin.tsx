import { View } from 'react-native';
import { Page } from '../components/Page';
import { isoToFr, kg, plural } from '../core/format';
import { createNew, nameOf, openRecord } from '../data/links';
import { useRepo } from '../data/session';
import { lotsToStore, stockOf } from '../forms';
import { Button, Card, Empty, List, Notice, Row, Section, StatusTag, T } from '../ui/kit';
import { C } from '../ui/theme';

export default function Store() {
  const repo = useRepo();
  const moves = repo.list('stock').sort((a, b) => String((b.draft ?? b.data)!.date).localeCompare(String((a.draft ?? a.data)!.date)));
  const lines = stockOf(moves);
  const waiting = lotsToStore(repo.list('lot'), moves);
  return (
    <Page>
      <Button icon="swap-horizontal-outline" title="Nouveau mouvement" onPress={() => createNew('stock')} />
      {[...new Set(lines.map((l) => l.magasin))].map((name) => (
        <Card key={name}>
          <T kind="h2">{name}</T>
          {lines.filter((l) => l.magasin === name).map((l) => (
            <View key={l.etat} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}><T>{l.etat}</T><T kind="strong" style={{ color: l.kg < 0 ? C.red : C.green }}>{kg(l.kg)}</T></View>
          ))}
        </Card>
      ))}
      {lines.some((l) => l.kg < 0) && <Notice kind="warn" title="Stock négatif">Une entrée n’a pas été notée, ou une sortie est trop grande.</Notice>}
      {waiting.length > 0 && (
        <Section title="Lots reçus, pas encore entrés">
          <List>{waiting.map((l) => <Row key={l.id} title={nameOf(l)} right={l.data!.poidsRecu ? kg(Number(l.data!.poidsRecu)) : undefined} onPress={() => openRecord(l)} />)}</List>
        </Section>
      )}
      <Section title="Mouvements">
        {moves.length ? <List>{moves.slice(0, 100).map((m) => {
          const v = (m.draft ?? m.data)!;
          return <Row key={m.id} title={nameOf(m)} sub={[isoToFr(v.date), v.qualite, v.sacs && plural(Number(v.sacs), 'sac')].filter(Boolean).join(', ')} right={v.poids ? kg(Number(v.poids)) : undefined} badge={<StatusTag rec={m} />} onPress={() => openRecord(m)} />;
        })}</List> : <Empty>Notez ici chaque entrée et chaque sortie de cacao.</Empty>}
        {moves.length > 100 && <T kind="muted">Les 100 derniers sur {moves.length}.</T>}
      </Section>
    </Page>
  );
}
