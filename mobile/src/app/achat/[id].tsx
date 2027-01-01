import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Page } from '../../components/Page';
import { SignatureView } from '../../components/Signature';
import { fcfa, isoToFr, kg } from '../../core/format';
import type { SignatureValue } from '../../core/types';
import { nameOf, openForm, openRecord } from '../../data/links';
import { useRepo } from '../../data/session';
import { bagLabels } from '../../core/labels';
import { inform } from '../../ui/confirm';
import { shareLabels, shareText } from '../../data/share';
import { netKg, PAID_BY, payFcfa, totalFcfa } from '../../forms';
import { Button, Card, Notice, Row, List, StatusTag, T } from '../../ui/kit';
import { C } from '../../ui/theme';

export default function Receipt() {
  const { id, sac } = useLocalSearchParams<{ id: string; sac?: string }>();
  const repo = useRepo();
  const rec = repo.get(id);
  const [paying, setPaying] = useState(false);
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
    ...(v.sacs ? [['Sacs', String(v.sacs)] as [string, string]] : []),
    ['Prix par kg', fcfa(Number(v.prix))],
    ['Prime par kg', fcfa(Number(v.prime ?? 0))],
    ...(v.retenue ? [['Total du cacao', fcfa(totalFcfa(v))], ['Retenue sur l’avance', fcfa(Number(v.retenue))]] as [string, string][] : []),
    ['Paiement', String(v.paiement)],
  ];
  const text = ['COOPACE COOP-CA', `Reçu ${v.recu}, ${isoToFr(v.date)}`, '', ...lines.map(([a, b]) => `${a} : ${b}`), '', `${v.retenue ? 'MONTANT VERSÉ' : 'TOTAL'} : ${fcfa(payFcfa(v))}`].join('\n');
  return (
    <Page>
      <Stack.Screen options={{ title: 'Reçu' }} />
      {!!sac && <Notice kind="info" title={`Sac ${sac}${v.sacs ? ` sur ${v.sacs}` : ''}`}>{`Ce sac vient de ${nameOf(repo.get(String(v.parcelle)))}, chez ${nameOf(producer)}.`}</Notice>}
      <Card>
        <T kind="muted">Reçu {String(v.recu)}, {isoToFr(v.date)}</T>
        <T kind="h1" style={{ color: C.green }}>{fcfa(payFcfa(v))}</T>
        {v.paiement === 'À payer' && <Notice kind="warn">Pas encore payé.</Notice>}
        {lines.map(([label, value]) => (
          <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}>
            <T kind="muted">{label}</T><T style={{ flexShrink: 1, textAlign: 'right' }}>{value}</T>
          </View>
        ))}
        {!!v.signature && <SignatureView value={v.signature as SignatureValue} />}
        <StatusTag rec={rec} />
      </Card>
      {v.paiement === 'À payer' && !rec.draft && rec.status !== 'conflict' && (paying ? (
        <Card>
          <T kind="strong">Comment avez-vous payé {fcfa(payFcfa(v))} ?</T>
          {PAID_BY.map((how) => <Button key={how} kind="secondary" title={how} onPress={() => { setPaying(false); void repo.submit(id, 'purchase', rec.parentId, { ...v, paiement: how }); }} />)}
          <Button kind="plain" title="Annuler" onPress={() => setPaying(false)} />
        </Card>
      ) : <Button icon="cash-outline" title="Marquer comme payé" onPress={() => setPaying(true)} />)}
      <Button icon="share-social-outline" title="Partager le reçu" onPress={() => void shareText(text)} />
      {!!v.sacs && <Button kind="secondary" icon="qr-code-outline" title="Étiquettes des sacs" onPress={() => void shareLabels(`etiquettes-${v.recu}`, bagLabels(id, v, lot ? nameOf(lot) : '')).catch(() => inform('Étiquettes impossibles', 'Le fichier n’a pas pu être créé. Réessayez.'))} />}
      <Button kind="secondary" icon="create-outline" title={lot ? 'Modifier' : 'Modifier ou choisir un lot'} onPress={() => openForm('purchase', id, rec.parentId)} />
      <List>
        {producer && <Row icon="person-outline" title={nameOf(producer)} onPress={() => openRecord(producer)} />}
        {lot && <Row icon="cube-outline" title={nameOf(lot)} onPress={() => openRecord(lot)} />}
      </List>
    </Page>
  );
}
