import { Page } from '../components/Page';
import { fcfa, isoToFr, kg } from '../core/format';
import { nameOf, openRecord } from '../data/links';
import { useRepo } from '../data/session';
import { netKg, totalFcfa } from '../forms';
import { Empty, List, Row, T } from '../ui/kit';

export default function Due() {
  const repo = useRepo();
  const rows = repo.list('purchase').filter((p) => p.data?.paiement === 'À payer').sort((a, b) => String(a.data!.date).localeCompare(String(b.data!.date)));
  return (
    <Page>
      {rows.length ? (
        <>
          <T kind="h2">{fcfa(rows.reduce((a, p) => a + totalFcfa(p.data!), 0))} à payer</T>
          <T kind="muted">Les plus anciens en premier. Ouvrez un achat pour le marquer comme payé.</T>
          <List>{rows.map((p) => <Row key={p.id} title={nameOf(repo.get(p.parentId))} sub={`${isoToFr(p.data!.date)}, ${kg(netKg(p.data!))}`} right={fcfa(totalFcfa(p.data!))} onPress={() => openRecord(p)} />)}</List>
        </>
      ) : <Empty>Tous les achats sont payés.</Empty>}
    </Page>
  );
}
