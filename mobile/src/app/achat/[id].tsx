import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Page } from '../../components/Page';
import { SignatureView } from '../../components/Signature';
import { fcfa, isoToFr, kg } from '../../core/format';
import type { SignatureValue } from '../../core/types';
import { nameOf, openForm, openRecord } from '../../data/links';
import { useRepo } from '../../data/session';
import { shareText } from '../../data/share';
import { netKg, totalFcfa } from '../../forms';
import { Button, Card, Notice, Row, List, StatusTag, T } from '../../ui/kit';
import { C } from '../../ui/theme';

export default function Receipt() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const repo = useRepo();
  const rec = repo.get(id);
  if (!rec?.data || rec.deleted) return <Page><Notice kind="warn">Cet achat n’est plus sur ce téléphone.</Notice></Page>;
  const v = rec.data;
  const producer = repo.get(rec.parentId);
  const lot = repo.get(v.lot as string | undefined);
  const lines: [string, string][] = [
    ['Producteur', nameOf(producer)],
    ['Parcelle', nameOf(repo.get(String(v.parcelle)))],
    ['Cacao', String(v.etat)],
    ['Poids brut', kg(Number(v.poidsBrut))],
    ['Tare', kg(Number(v.tare ?? 0))],
    ['Poids net', kg(netKg(v))],
    ['Prix par kg', fcfa(Number(v.prix))],
    ['Prime par kg', fcfa(Number(v.prime ?? 0))],
    ['Paiement', String(v.paiement)],
  ];
  const text = ['COOPACE COOP-CA', `Reçu ${v.recu}, ${isoToFr(v.date)}`, '', ...lines.map(([a, b]) => `${a} : ${b}`), '', `TOTAL : ${fcfa(totalFcfa(v))}`].join('\n');
  return (
    <Page>
      <Stack.Screen options={{ title: 'Reçu' }} />
      <Card>
        <T kind="muted">Reçu {String(v.recu)}, {isoToFr(v.date)}</T>
        <T kind="h1" style={{ color: C.green }}>{fcfa(totalFcfa(v))}</T>
        {v.paiement === 'À payer' && <Notice kind="warn">Pas encore payé.</Notice>}
        {lines.map(([label, value]) => (
          <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}>
            <T kind="muted">{label}</T><T style={{ flexShrink: 1, textAlign: 'right' }}>{value}</T>
          </View>
        ))}
        {!!v.signature && <SignatureView value={v.signature as SignatureValue} />}
        <StatusTag rec={rec} />
      </Card>
      <Button icon="share-social-outline" title="Partager le reçu" onPress={() => void shareText(text)} />
      <Button kind="secondary" icon="create-outline" title={lot ? 'Modifier' : 'Modifier ou choisir un lot'} onPress={() => openForm('purchase', id, rec.parentId)} />
      <List>
        {producer && <Row icon="person-outline" title={nameOf(producer)} onPress={() => openRecord(producer)} />}
        {lot && <Row icon="cube-outline" title={nameOf(lot)} onPress={() => openRecord(lot)} />}
      </List>
    </Page>
  );
}
