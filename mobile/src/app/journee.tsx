import { useState } from 'react';
import { View } from 'react-native';
import { Page } from '../components/Page';
import { daySummary, dayText } from '../core/day';
import { fcfa, isoToFr, kg, plural, todayIso } from '../core/format';
import { nameOf, openRecord } from '../data/links';
import { useRepo, useSession } from '../data/session';
import { shareText } from '../data/share';
import { netKg, payFcfa } from '../forms';
import { Button, Card, Empty, List, Row, Section, StatusTag, T } from '../ui/kit';
import { C } from '../ui/theme';

const shift = (iso: string, days: number) => { const d = new Date(`${iso}T12:00`); d.setDate(d.getDate() + days); return todayIso(d); };

export default function Day() {
  const repo = useRepo();
  const { profile } = useSession();
  const [day, setDay] = useState(todayIso());
  if (!profile) return null;
  const s = daySummary(repo.list('purchase'), day, profile.id, repo.list('advance'));
  const line = (label: string, value: string, color?: string) => (
    <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}><T kind="muted">{label}</T><T kind="strong" style={color ? { color } : undefined}>{value}</T></View>
  );
  return (
    <Page>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Button kind="plain" icon="chevron-back" title="Avant" onPress={() => setDay(shift(day, -1))} />
        <T kind="h2">{day === todayIso() ? 'Aujourd’hui' : isoToFr(day)}</T>
        <Button kind="plain" icon="chevron-forward" title="Après" disabled={day >= todayIso()} onPress={() => setDay(shift(day, 1))} />
      </View>
      {s.purchases.length || s.advanced || s.repaid ? (
        <>
          <Card>
            <T kind="h1" style={{ color: C.green }}>{kg(s.kilos)}</T>
            <T kind="muted">{plural(s.purchases.length, 'achat')} chez {plural(s.producers, 'producteur')}</T>
            {s.paid.map(([how, amount]) => line(`Payé, ${how}`, fcfa(amount)))}
            {s.advanced > 0 && line('Avances données en argent', fcfa(s.advanced))}
            {s.repaid > 0 && line('Remboursements reçus', fcfa(s.repaid))}
            {s.due > 0 && line('Reste à payer', fcfa(s.due), C.amber)}
          </Card>
          <Button icon="share-social-outline" title="Partager le bilan" onPress={() => void shareText(dayText(s, day, profile.name))} />
          {s.purchases.length > 0 && <Section title="Mes achats">
            <List>{s.purchases.map((p) => <Row key={p.id} title={nameOf(repo.get(p.parentId))} sub={`${fcfa(payFcfa(p.data!))}, ${p.data!.paiement}`} right={kg(netKg(p.data!))} badge={<StatusTag rec={p} />} onPress={() => openRecord(p)} />)}</List>
          </Section>}
        </>
      ) : <Empty>Vous n’avez rien enregistré ce jour-là.</Empty>}
    </Page>
  );
}
