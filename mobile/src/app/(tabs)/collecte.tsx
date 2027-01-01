import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Page } from '../../components/Page';
import { ProducerList } from '../../components/ProducerPicker';
import { isoToFr, kg, plural } from '../../core/format';
import { createNew, nameOf, openRecord } from '../../data/links';
import { useRepo } from '../../data/session';
import { netKg } from '../../forms';
import { Button, Empty, List, Row, Section, StatusTag, T } from '../../ui/kit';
import { confirm } from '../../ui/confirm';
import { C } from '../../ui/theme';

export default function Collect() {
  const repo = useRepo();
  const insets = useSafeAreaInsets();
  const [picking, setPicking] = useState(false);
  const purchases = repo.list('purchase');
  const weight = (lot: string) => purchases.filter((p) => p.data?.lot === lot).reduce((a, p) => a + netKg(p.data!), 0);
  const pick = async (id: string) => {
    setPicking(false);
    if (repo.list('plot', id).some((p) => p.data)) return createNew('purchase', id);
    if (await confirm('Aucune parcelle', 'Ce producteur n’a pas encore de parcelle. Il en faut une pour savoir d’où vient le cacao.', 'Ajouter la parcelle')) createNew('plot', id);
  };
  return (
    <Page>
      <Button title="Nouvel achat" icon="scale-outline" onPress={() => setPicking(true)} />
      <List>
        <Row icon="home-outline" title="Magasin" sub="Stock, entrées et sorties" onPress={() => router.push('/magasin')} />
        <Row icon="qr-code-outline" title="Retrouver un sac" sub="Scanner son étiquette" onPress={() => router.push('/scanner')} />
      </List>
      <Section title="Lots" action={<Button kind="plain" icon="add" title="Nouveau lot" onPress={() => createNew('lot')} />}>
        {repo.list('lot').length ? <List>{repo.list('lot').map((l) => (
          <Row key={l.id} title={nameOf(l)} sub={String((l.draft ?? l.data)!.statut ?? '')} right={kg(weight(l.id))} badge={<StatusTag rec={l} />} onPress={() => openRecord(l)} />
        ))}</List> : <Empty>Créez un lot pour regrouper les achats envoyés au centre.</Empty>}
      </Section>
      <Section title="Achats">
        {purchases.length ? <List>{purchases.slice(0, 50).map((p) => {
          const v = (p.draft ?? p.data)!;
          return <Row key={p.id} title={nameOf(repo.get(p.parentId))} sub={[isoToFr(v.date), v.lot ? nameOf(repo.get(String(v.lot))) : 'Sans lot'].join(', ')} right={kg(Math.max(0, netKg(v)))} badge={<StatusTag rec={p} />} onPress={() => openRecord(p)} />;
        })}</List> : <Empty>Aucun achat pour le moment.</Empty>}
        {purchases.length > 50 && <T kind="muted">Les 50 derniers sur {plural(purchases.length, 'achat')}. Les autres sont sur la page de chaque producteur.</T>}
      </Section>
      <Modal visible={picking} animationType="slide" onRequestClose={() => setPicking(false)}>
        <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16 }}>
            <T kind="h2">Qui vend ?</T>
            <Button kind="plain" title="Fermer" onPress={() => setPicking(false)} />
          </View>
          <ProducerList savedOnly onPick={(r) => void pick(r.id)} />
        </View>
      </Modal>
    </Page>
  );
}
