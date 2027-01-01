import { router } from 'expo-router';
import { Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Page } from '../../components/Page';
import { fcfa, ha, kg, plural, todayIso } from '../../core/format';
import { createNew, nameOf, openForm, openRecord } from '../../data/links';
import { useRepo, useSession } from '../../data/session';
import { isLate, netKg, payFcfa, plotArea, totalFcfa } from '../../forms';
import { Button, Card, isDraft, List, Notice, Row, Section, StatusTag, T } from '../../ui/kit';
import { C } from '../../ui/theme';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export default function Home() {
  const repo = useRepo();
  const { profile } = useSession();
  const insets = useSafeAreaInsets();
  const saved = (t: 'producer' | 'plot' | 'purchase') => repo.list(t).filter((r) => r.data);
  const producers = saved('producer');
  const plots = saved('plot');
  const month = todayIso().slice(0, 7);
  const purchases = saved('purchase').filter((p) => String(p.data!.date).startsWith(month));
  const unpaid = saved('purchase').filter((p) => p.data!.paiement === 'À payer');
  const drafts = repo.everything().filter((r) => !r.deleted && isDraft(r));
  const noContour = plots.filter((p) => !p.data!.contour).length;
  const withPlot = new Set(plots.map((p) => p.parentId));
  const noPlot = producers.filter((p) => !withPlot.has(p.id)).length;
  const late = repo.list('action').filter((a) => a.data && isLate(a.data)).length;
  const lateFixes = repo.list('correction').filter((a) => a.data && isLate(a.data)).length;
  const stat = (value: string, label: string) => (
    <View key={label} style={s.stat}><T kind="h2" style={{ color: C.green }}>{value}</T><T kind="muted">{label}</T></View>
  );
  return (
    <View style={{ flex: 1 }}>
      <View style={[s.top, { paddingTop: insets.top + 12 }]}>
        <Image source={require('../../../assets/logo.png')} style={{ width: 165, height: 38 }} resizeMode="contain" accessibilityLabel="COOPACE COOP-CA" />
        <T kind="muted">{profile?.name}</T>
      </View>
      <Page>
        {profile?.demo && <Notice kind="info" title="Mode démonstration">Les producteurs affichés sont inventés. Rien ne quitte cet appareil.</Notice>}
        <View style={{ gap: 10 }}>
          <Button title="Peser et acheter du cacao" icon="scale-outline" onPress={() => router.navigate('/collecte')} />
          <Button title="Nouveau producteur" icon="person-add-outline" kind="secondary" onPress={() => createNew('producer')} />
        </View>
        {drafts.length > 0 && (
          <Section title="À terminer">
            <List>{drafts.slice(0, 5).map((r) => <Row key={r.id} title={nameOf(r)} badge={<StatusTag rec={r} />} onPress={() => openForm(r.type, r.id, r.parentId)} />)}</List>
          </Section>
        )}
        <Section title="Sur ce téléphone">
          <Card style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 0, rowGap: 18 }}>
            {stat(String(producers.length), producers.length > 1 ? 'producteurs' : 'producteur')}
            {stat(ha(sum(plots.map((p) => plotArea(p.data!)))), plural(plots.length, 'parcelle'))}
            {stat(kg(sum(purchases.map((p) => netKg(p.data!)))), 'achetés ce mois')}
            {stat(fcfa(sum(purchases.map((p) => totalFcfa(p.data!)))), 'valeur du mois')}
          </Card>
        </Section>
        {(noPlot > 0 || noContour > 0 || unpaid.length > 0) && (
          <Section title="À surveiller">
            <List>
              {unpaid.length > 0 && <Row icon="cash-outline" title={`${plural(unpaid.length, 'achat')} à payer`} sub={fcfa(sum(unpaid.map((p) => payFcfa(p.data!))))} onPress={() => router.push('/apayer')} />}
              {noPlot > 0 && <Row icon="alert-circle-outline" title={`${plural(noPlot, 'producteur')} sans parcelle`} sub="Aucun achat possible" onPress={() => router.navigate({ pathname: '/producteurs', params: { filtre: 'sansParcelle' } })} />}
              {noContour > 0 && <Row icon="map-outline" title={`${plural(noContour, 'parcelle')} sans contour GPS`} onPress={() => router.navigate({ pathname: '/producteurs', params: { filtre: 'sansContour' } })} />}
            </List>
          </Section>
        )}
        <Section title="Autres activités">
          <List>
            <Row icon="today-outline" title="Ma journée" sub="Kilos achetés et argent payé" onPress={() => router.push('/journee')} />
            <Row icon="school-outline" title="Formations" sub={plural(repo.list('training').length, 'séance')} onPress={() => router.push('/formations')} />
            <Row icon="clipboard-outline" title="Inspections internes" sub={lateFixes ? `${plural(lateFixes, 'correction')} en retard` : 'Visites pour la certification'} onPress={() => router.push('/inspections')} />
            <Row icon="shield-checkmark-outline" title="Suivi des enfants" sub={late ? `${plural(late, 'action')} en retard` : plural(repo.list('child').length, 'entretien')} onPress={() => router.push('/enfants')} />
          </List>
        </Section>
        <Section title="Derniers achats">
          {purchases.length ? <List>{[...purchases].sort((a, b) => String(b.data!.date).localeCompare(String(a.data!.date))).slice(0, 4).map((p) => (
            <Row key={p.id} title={nameOf(repo.get(p.parentId))} sub={fcfa(totalFcfa(p.data!))} right={kg(netKg(p.data!))} onPress={() => openRecord(p)} />
          ))}</List> : <T kind="muted">Aucun achat ce mois.</T>}
        </Section>
      </Page>
    </View>
  );
}
const s = StyleSheet.create({
  top: { backgroundColor: C.white, paddingHorizontal: 16, paddingBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 3, borderColor: C.yellow },
  stat: { width: '50%', gap: 2, paddingRight: 8 },
});
