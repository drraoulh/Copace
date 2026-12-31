import { Page } from '../components/Page';
import { isoToFr, plural } from '../core/format';
import { createNew, nameOf, openRecord } from '../data/links';
import { useRepo } from '../data/session';
import { Button, Empty, List, Row, StatusTag, T } from '../ui/kit';

export default function Trainings() {
  const repo = useRepo();
  const rows = repo.list('training');
  const people = new Set(rows.flatMap((r) => (r.data?.participants as string[]) ?? []));
  return (
    <Page>
      <Button icon="add" title="Nouvelle formation" onPress={() => createNew('training')} />
      {people.size > 0 && <T>{plural(people.size, 'producteur')} sur {repo.list('producer').length} {people.size > 1 ? 'ont' : 'a'} suivi au moins une formation.</T>}
      {rows.length ? <List>{rows.map((r) => {
        const v = (r.draft ?? r.data)!;
        return <Row key={r.id} title={nameOf(r)} sub={[isoToFr(v.date), v.lieu].filter(Boolean).join(', ')} right={String(((v.participants as string[]) ?? []).length + Number(v.autres ?? 0))} badge={<StatusTag rec={r} />} onPress={() => openRecord(r)} />;
      })}</List> : <Empty>Aucune formation enregistrée.</Empty>}
    </Page>
  );
}
