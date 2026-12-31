import { Stack, useLocalSearchParams } from 'expo-router';
import { Page } from '../../components/Page';
import { ha, isoToFr, kg, num, plural } from '../../core/format';
import { nameOf, openForm, openRecord } from '../../data/links';
import { useRepo } from '../../data/session';
import { netKg, plotArea } from '../../forms';
import { lotCsv, lotGeoJson, type LotLine } from '../../core/export';
import { shareFile } from '../../data/share';
import { inform } from '../../ui/confirm';
import { Button, Card, Empty, List, Notice, Row, Section, StatusTag, T } from '../../ui/kit';
import { C } from '../../ui/theme';

export default function LotScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const repo = useRepo();
  const lot = repo.get(id);
  if (!lot?.data || lot.deleted) return <Page><Notice kind="warn">Ce lot n’est plus sur ce téléphone.</Notice></Page>;
  const v = lot.data;
  const purchases = repo.list('purchase').filter((p) => p.data?.lot === id);
  const total = purchases.reduce((a, p) => a + netKg(p.data!), 0);
  const plots = [...new Set(purchases.map((p) => String(p.data!.parcelle)))].map((x) => repo.get(x)).filter((p) => p?.data);
  const noContour = plots.filter((p) => !p!.data!.contour);
  const received = typeof v.poidsRecu === 'number' ? v.poidsRecu : null;
  const share = async (kind: 'csv' | 'geojson') => {
    const lines: LotLine[] = purchases.map((p) => ({
      lot: String(v.code), purchase: p.data!, producerId: p.parentId!, producer: repo.get(p.parentId)?.data ?? {}, plotId: String(p.data!.parcelle), plot: repo.get(String(p.data!.parcelle))?.data ?? {},
    }));
    const name = String(v.code).replace(/[^\w-]+/g, '_');
    try {
      await shareFile(`${name}.${kind}`, kind === 'csv' ? lotCsv(lines) : lotGeoJson(lines), kind === 'csv' ? 'text/csv' : 'application/geo+json');
    } catch { inform('Partage impossible', 'Le fichier n’a pas pu être créé. Réessayez.'); }
  };
  return (
    <Page>
      <Stack.Screen options={{ title: nameOf(lot) }} />
      <Card>
        <T kind="h1" style={{ color: C.green }}>{kg(total)}</T>
        <T>{plural(purchases.length, 'achat')}, {plural(new Set(purchases.map((p) => p.parentId)).size, 'producteur')}, {plural(plots.length, 'parcelle')}</T>
        <T kind="muted">{String(v.statut)}, {String(v.destination)}, créé le {isoToFr(v.date)}</T>
        <StatusTag rec={lot} />
        {received !== null && <T kind="strong">Reçu au centre : {kg(received)}{total ? ` (${num(((received - total) / total) * 100, 1)} %)` : ''}</T>}
        <Button kind="secondary" icon="create-outline" title="Modifier le lot" onPress={() => openForm('lot', id)} />
      </Card>
      {noContour.length > 0 && <Notice kind="warn" title="Origine incomplète">{`${plural(noContour.length, 'parcelle')} sans contour GPS : ${noContour.map((p) => nameOf(p)).join(', ')}.`}</Notice>}
      <Section title="D’où vient ce cacao">
        {purchases.length ? <List>{purchases.map((p) => {
          const plot = repo.get(String(p.data!.parcelle));
          return <Row key={p.id} title={nameOf(repo.get(p.parentId))} sub={[nameOf(plot), plot?.data && ha(plotArea(plot.data)), isoToFr(p.data!.date)].filter(Boolean).join(', ')} right={kg(netKg(p.data!))} onPress={() => openRecord(p)} />;
        })}</List> : <Empty>Choisissez ce lot dans un achat pour l’ajouter ici.</Empty>}
      </Section>
      {purchases.length > 0 && (
        <Section title="Dossier de traçabilité">
          <T kind="muted">Ces fichiers contiennent les noms des producteurs et la position des parcelles. Envoyez-les seulement à un destinataire autorisé.</T>
          <Button kind="secondary" icon="document-text-outline" title="Tableau pour Excel" onPress={() => void share('csv')} />
          <Button kind="secondary" icon="map-outline" title="Carte des parcelles (GeoJSON)" onPress={() => void share('geojson')} />
        </Section>
      )}
    </Page>
  );
}
