import { useMemo, useState } from 'react';
import { ageFrom, fcfa, ha, isoToFr, kg, num, plural, todayIso } from '@mobile/core/format';
import { bagLabels } from '@mobile/core/labels';
import { lotCsv, lotGeoJson, type LotLine } from '@mobile/core/export';
import type { Role } from '@mobile/core/types';
import { campaignStart, currentDecision, DECISIONS, inspectionResult, isLate, latestVisit, withoutFix, netKg, lotsToStore, PAID_BY, payFcfa, plotArea, stockOf, totalFcfa } from '@mobile/forms';
import { addSector, change, createMember, newPassword, resetPassword, get, list, memberName, saveMember, useApp, type Member, type Saved } from './data';
import { nameOf, RecordView } from './RecordView';
import { debts, groupKg, money, overlaps, PERIODS, purchasesIn, s, sectorOf, sum, timeline, tooMuch, toPay, unpaid, weight } from './stats';
import { Action, Bars, Card, Columns, download, Stat, Table, Tag, type Col } from './ui';

export type Open = { open: (r: Saved) => void };

function Filters({ period, setPeriod, sector, setSector }: { period: string; setPeriod: (v: string) => void; sector: string; setSector: (v: string) => void }) {
  const { sectors } = useApp();
  return (
    <div className="tools">
      <label>Période <select value={period} onChange={(e) => setPeriod(e.target.value)}>{PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label>Secteur <select value={sector} onChange={(e) => setSector(e.target.value)}><option value="">Tous</option>{sectors.map((x) => <option key={x}>{x}</option>)}</select></label>
    </div>
  );
}

export function Dashboard() {
  const app = useApp();
  const [period, setPeriod] = useState('90');
  const [sector, setSector] = useState('');
  const d = useMemo(() => {
    const mine = (r: Saved) => !sector || sectorOf(r) === sector;
    const producers = list('producer').filter(mine), plots = list('plot').filter(mine);
    const withPlot = new Set(plots.map((p) => p.parentId));
    return {
      producers, plots, purchases: purchasesIn(period, sector), due: unpaid(purchasesIn('all', sector)), traced: plots.filter((p) => p.data.contour),
      noPlot: producers.filter((p) => !withPlot.has(p.id)).length, clashes: overlaps(plots).length, excess: tooMuch(plots), waiting: sector ? [] : lotsToStore(list('lot'), list('stock')),
      late: list('action').filter((a) => mine(a) && isLate(a.data)).length, toDecide: list('inspection').filter((i) => mine(i) && !i.data.decision).length, lateFix: list('correction').filter((c) => mine(c) && isLate(c.data)).length, suspect: list('child').filter((c) => mine(c) && c.data.conclusion !== 'Aucun signe').length,
      loss: sector ? [] : list('lot').filter((l) => typeof l.data.poidsRecu === 'number').filter((l) => { const t = weight(list('purchase').filter((p) => p.data.lot === l.id)); return t > 0 && Math.abs(Number(l.data.poidsRecu) - t) / t > 0.03; }),
    };
  }, [app, period, sector]);
  const sellers = new Set(d.purchases.map((p) => p.parentId)).size;
  const todo = [
    d.due.length && [`${plural(d.due.length, 'achat')} à payer`, fcfa(toPay(d.due)), 'achats'],
    d.excess.length && [`${plural(d.excess.length, 'parcelle')} avec un volume trop élevé`, `${d.excess.slice(0, 3).map((x) => nameOf(get(x.plot.parentId))).join(', ')}${d.excess.length > 3 ? '…' : ''}`, 'achats'],
    d.waiting.length && [`${plural(d.waiting.length, 'lot')} à entrer au magasin`, d.waiting.map(nameOf).join(', '), 'magasin'],
    d.loss.length && [`${plural(d.loss.length, 'lot')} avec plus de 3 % d’écart à la réception`, d.loss.map(nameOf).join(', '), 'lots'],
    d.clashes && [`${plural(d.clashes, 'recouvrement')} entre parcelles`, 'À vérifier sur le terrain', 'carte'],
    d.plots.length - d.traced.length && [`${plural(d.plots.length - d.traced.length, 'parcelle')} sans contour`, 'Un point GPS seulement', 'carte'],
    d.noPlot && [`${plural(d.noPlot, 'producteur')} sans parcelle`, 'Aucun achat possible', 'producteurs'],
    d.toDecide && [`${plural(d.toDecide, 'inspection')} à décider`, 'Approuver ou suspendre', 'inspections'],
    d.lateFix && [`${plural(d.lateFix, 'correction')} en retard`, 'Suites des inspections', 'inspections'],
    d.suspect && [`${plural(d.suspect, 'suivi')} d’enfant à examiner`, 'Soupçon ou cas confirmé', 'enfants'],
    d.late && [`${plural(d.late, 'action')} de remédiation en retard`, 'Date prévue dépassée', 'enfants'],
  ].filter((x): x is string[] => !!x);
  return (
    <>
      <Filters {...{ period, setPeriod, sector, setSector }} />
      <div className="stats">
        <Stat label="Cacao acheté" value={kg(Math.round(weight(d.purchases)))} note={plural(d.purchases.length, 'achat')} />
        <Stat label="Valeur des achats" value={fcfa(money(d.purchases))} note="primes comprises" />
        <Stat label="Producteurs ayant vendu" value={num(sellers, 0)} note={`sur ${num(d.producers.length, 0)} enregistrés`} />
        <Stat label="Surface cartographiée" value={ha(sum(d.traced.map((p) => plotArea(p.data))))} note={`${plural(d.traced.length, 'contour')} sur ${plural(d.plots.length, 'parcelle')}`} />
      </div>
      <div className="cols">
        <Card title="Kilos achetés" sub={period === '30' || period === '90' ? 'Par semaine, poids net' : 'Par mois, poids net'} className="wide"><Columns data={timeline(d.purchases, period)} head={period === '30' || period === '90' ? 'Semaine' : 'Mois'} /></Card>
        <Card title="À traiter" sub="Situation actuelle, toutes périodes">{todo.length ? <ul className="todo">{todo.map(([a, b, to]) => <li key={a}><a href={`#${to}`}>{a}</a><span className="muted">{b}</span></li>)}</ul> : <p>Rien à signaler.</p>}</Card>
        <Card title="Par secteur" sub="Kilos achetés, poids net"><Bars data={groupKg(d.purchases, sectorOf)} /></Card>
        <Card title="Par agent" sub="Kilos achetés, poids net"><Bars data={groupKg(d.purchases, (p) => memberName(p.createdBy))} /></Card>
      </div>
    </>
  );
}

export function Producers({ open }: Open) {
  const app = useApp();
  const { rows, cols } = useMemo(() => {
    const plots = Map.groupBy(list('plot'), (p) => p.parentId!), sales = Map.groupBy(list('purchase'), (p) => p.parentId!);
    const cols: Col<Saved>[] = [
      { title: 'Nom', value: (r) => s(r.data.nom) }, { title: 'Secteur', value: (r) => s(r.data.secteur) }, { title: 'Village', value: (r) => s(r.data.village) },
      { title: 'Téléphone', value: (r) => s(r.data.telephone) }, { title: 'Parcelles', num: true, value: (r) => plots.get(r.id)?.length ?? 0 },
      { title: 'Surface (ha)', num: true, value: (r) => Math.round(sum((plots.get(r.id) ?? []).map((p) => plotArea(p.data))) * 100) / 100 },
      { title: 'Cacao vendu (kg)', num: true, value: (r) => weight(sales.get(r.id) ?? []) }, { title: 'Agent', value: (r) => memberName(r.createdBy) },
    ];
    return { cols, rows: list('producer').sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'fr')) };
  }, [app]);
  return <Table rows={rows} cols={cols} onOpen={open} file="producteurs" empty="Aucun producteur enregistré." />;
}

export function Purchases({ open }: Open) {
  const app = useApp();
  const [period, setPeriod] = useState('90');
  const [sector, setSector] = useState('');
  const [only, setOnly] = useState(false);
  const rows = useMemo(() => { const all = purchasesIn(period, sector); return (only ? unpaid(all) : all).sort((a, b) => s(b.data.date).localeCompare(s(a.data.date))); }, [app, period, sector, only]);
  const cols = useMemo<Col<Saved>[]>(() => [
    { title: 'Reçu', value: (r) => s(r.data.recu) }, { title: 'Date', value: (r) => s(r.data.date), cell: (r) => isoToFr(r.data.date) }, { title: 'Producteur', value: (r) => nameOf(get(r.parentId)) },
    { title: 'Secteur', value: sectorOf }, { title: 'Lot', value: (r) => (r.data.lot ? nameOf(get(r.data.lot)) : 'Sans lot') }, { title: 'Agent', value: (r) => memberName(r.createdBy) },
    { title: 'Poids net (kg)', num: true, value: (r) => netKg(r.data) }, { title: 'Total (FCFA)', num: true, value: (r) => totalFcfa(r.data) },
    { title: 'Retenue (FCFA)', num: true, value: (r) => Number(r.data.retenue ?? 0) }, { title: 'À verser (FCFA)', num: true, value: (r) => payFcfa(r.data) },
    { title: 'Paiement', value: (r) => s(r.data.paiement), cell: (r) => (r.data.paiement === 'À payer' ? <Tag kind="warn">À payer</Tag> : s(r.data.paiement)) },
  ], [app]);
  const excess = useMemo(() => tooMuch(list('plot').filter((p) => !sector || sectorOf(p) === sector)), [app, sector]);
  return (
    <>
      <Filters {...{ period, setPeriod, sector, setSector }} />
      {excess.length > 0 && <Card title="Volumes à vérifier" sub="Campagne en cours, en équivalent fèves sèches. Ces parcelles ont vendu plus que ce qu’elles peuvent produire."><ul className="plain">{excess.map((x) => <li key={x.id}><button className="link" onClick={() => open(x.plot)}>{nameOf(get(x.plot.parentId))}, {nameOf(x.plot)}</button> <span className="muted">{kg(x.sold)} vendus, environ {kg(x.limit)} possibles</span></li>)}</ul></Card>}
      <div className="stats"><Stat label="Poids net" value={kg(weight(rows))} /><Stat label="Valeur" value={fcfa(money(rows))} /><Stat label="Reste à payer" value={fcfa(toPay(unpaid(rows)))} note={plural(unpaid(rows).length, 'achat')} /></div>
      <Table rows={rows} cols={cols} onOpen={open} file="achats" empty="Aucun achat sur cette période." tools={<label><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> À payer seulement</label>} />
    </>
  );
}

const lotPurchases = (id: string) => list('purchase').filter((p) => p.data.lot === id);
const gap = (l: Saved) => { const t = weight(lotPurchases(l.id)); return typeof l.data.poidsRecu === 'number' && t ? ((l.data.poidsRecu - t) / t) * 100 : null; };
export function Lots({ open }: Open) {
  const app = useApp();
  const cols = useMemo<Col<Saved>[]>(() => [
    { title: 'Code', value: (r) => s(r.data.code) }, { title: 'Date', value: (r) => s(r.data.date), cell: (r) => isoToFr(r.data.date) }, { title: 'Statut', value: (r) => s(r.data.statut), cell: (r) => (r.data.statut === 'Reçu au centre' ? <Tag kind="good">Reçu au centre</Tag> : s(r.data.statut)) },
    { title: 'Achats', num: true, value: (r) => lotPurchases(r.id).length }, { title: 'Poids acheté (kg)', num: true, value: (r) => weight(lotPurchases(r.id)) },
    { title: 'Poids reçu (kg)', num: true, value: (r) => Number(r.data.poidsRecu ?? 0), cell: (r) => (r.data.poidsRecu === undefined ? '' : num(Number(r.data.poidsRecu))) },
    { title: 'Écart (%)', num: true, value: (r) => Math.round((gap(r) ?? 0) * 10) / 10, cell: (r) => { const g = gap(r); return g === null ? '' : Math.abs(g) > 3 ? <Tag kind="bad">{num(g, 1)}</Tag> : num(g, 1); } },
  ], [app]);
  return <Table rows={list('lot')} cols={cols} onOpen={open} file="lots" empty="Aucun lot créé." />;
}

export function Store({ open }: Open) {
  const app = useApp();
  const lines = stockOf(list('stock'));
  const cols = useMemo<Col<Saved>[]>(() => [
    { title: 'Opération', value: (r) => s(r.data.operation) }, { title: 'Date', value: (r) => s(r.data.date), cell: (r) => isoToFr(r.data.date) }, { title: 'Magasin', value: (r) => s(r.data.magasin) },
    { title: 'Lots', value: (r) => ((r.data.lots as string[]) ?? []).map((l) => nameOf(get(l))).join(', ') }, { title: 'État', value: (r) => s(r.data.etat ?? 'Fèves fraîches') },
    { title: 'Poids (kg)', num: true, value: (r) => Number(r.data.poids) }, { title: 'Poids sec obtenu (kg)', num: true, value: (r) => Number(r.data.poidsSec ?? 0), cell: (r) => (r.data.poidsSec ? num(Number(r.data.poidsSec)) : '') },
    { title: 'Sacs', num: true, value: (r) => Number(r.data.sacs ?? 0), cell: (r) => s(r.data.sacs) }, { title: 'Humidité (%)', num: true, value: (r) => Number(r.data.humidite ?? 0), cell: (r) => (r.data.humidite === undefined ? '' : Number(r.data.humidite) > 8 && r.data.etat !== 'Fèves fraîches' ? <Tag kind="warn">{num(Number(r.data.humidite))}</Tag> : num(Number(r.data.humidite))) },
    { title: 'Qualité', value: (r) => s(r.data.qualite) }, { title: 'Destination', value: (r) => s(r.data.destination) },
  ], [app]);
  const rows = list('stock').sort((a, b) => s(b.data.date).localeCompare(s(a.data.date)));
  return <><div className="stats">{lines.map((l) => <Stat key={l.magasin + l.etat} label={`${l.magasin}, ${l.etat.toLowerCase()}`} value={kg(l.kg)} note={l.kg < 0 ? 'Stock négatif : une entrée manque' : ''} />)}</div><Table rows={rows} cols={cols} onOpen={open} file="magasin" empty="Aucun mouvement de magasin. Ils se saisissent dans l’application mobile." /></>;
}

type Debt = ReturnType<typeof debts>[number];
export function Advances({ open }: Open) {
  const app = useApp();
  const rows = useMemo(() => debts().sort((a, b) => b.due - a.due), [app]);
  const cols = useMemo<Col<Debt>[]>(() => [
    { title: 'Producteur', value: (r) => nameOf(r.producer) }, { title: 'Secteur', value: (r) => s(r.producer?.data.secteur) }, { title: 'Dernière opération', value: (r) => r.last, cell: (r) => isoToFr(r.last) },
    { title: 'Avancé (FCFA)', num: true, value: (r) => r.given }, { title: 'Remboursé (FCFA)', num: true, value: (r) => r.given - r.due },
    { title: 'Reste dû (FCFA)', num: true, value: (r) => r.due, cell: (r) => (r.due < 0 ? <Tag kind="bad">{num(r.due, 0)}</Tag> : r.due ? num(r.due, 0) : <Tag kind="good">Soldé</Tag>) },
  ], []);
  return <><div className="stats"><Stat label="Reste à rembourser" value={fcfa(sum(rows.map((r) => Math.max(0, r.due))))} note={plural(rows.filter((r) => r.due > 0).length, 'producteur')} /><Stat label="Total avancé" value={fcfa(sum(rows.map((r) => r.given)))} /></div><Table rows={rows} cols={cols} onOpen={(r) => r.producer && open(r.producer)} file="avances" empty="Aucune avance enregistrée. Elles se saisissent dans l’application mobile." /></>;
}

type Audited = { id: string; producer: Saved; visit?: Saved; decision: string; open: number };
export function Inspections({ open }: Open) {
  const app = useApp();
  const from = campaignStart();
  const rows = useMemo<Audited[]>(() => {
    const visits = Map.groupBy(list('inspection'), (i) => i.parentId!), fixes = Map.groupBy(list('correction'), (c) => c.parentId!);
    return list('producer').filter((p) => p.data.actif !== false).map((producer) => {
      const mine = visits.get(producer.id) ?? [], f = fixes.get(producer.id) ?? [], visit = latestVisit(mine);
      const decision = visit && !visit.data.decision ? 'À décider' : currentDecision(mine) ?? 'Jamais inspecté';
      return { id: producer.id, producer, visit, decision, open: f.filter((c) => c.data.statut !== 'Terminée').length + (visit ? withoutFix(visit, f).length : 0) };
    }).sort((a, b) => nameOf(a.producer).localeCompare(nameOf(b.producer), 'fr'));
  }, [app]);
  const result = (r: Audited) => (r.visit ? inspectionResult(r.visit.data) : null);
  const cols = useMemo<Col<Audited>[]>(() => [
    { title: 'Producteur', value: (r) => nameOf(r.producer) }, { title: 'Secteur', value: (r) => s(r.producer.data.secteur) }, { title: 'Dernière visite', value: (r) => s(r.visit?.data.date), cell: (r) => isoToFr(r.visit?.data.date) },
    { title: 'Inspecteur', value: (r) => s(r.visit?.data.inspecteur) }, { title: 'Conformité (%)', num: true, value: (r) => result(r)?.score ?? '', cell: (r) => s(result(r)?.score) },
    { title: 'Points critiques', num: true, value: (r) => result(r)?.critical.length ?? 0, cell: (r) => (result(r)?.critical.length ? <Tag kind="bad">{result(r)!.critical.length}</Tag> : r.visit ? '0' : '') },
    { title: 'À corriger', num: true, value: (r) => r.open },
    { title: 'Décision', value: (r) => r.decision, cell: (r) => <Tag kind={r.decision === 'Suspendu' ? 'bad' : r.decision.startsWith('Approuvé') ? 'good' : 'warn'}>{r.decision}</Tag> },
  ], []);
  const fixCols = useMemo<Col<Saved>[]>(() => [
    { title: 'Point à corriger', value: nameOf }, { title: 'Producteur', value: (r) => nameOf(get(r.parentId)) }, { title: 'Secteur', value: sectorOf }, { title: 'Prévue le', value: (r) => s(r.data.cible), cell: (r) => isoToFr(r.data.cible) },
    { title: 'Statut', value: (r) => (isLate(r.data) ? 'En retard' : s(r.data.statut)), cell: (r) => (isLate(r.data) ? <Tag kind="bad">En retard</Tag> : s(r.data.statut)) },
  ], [app]);
  const done = rows.filter((r) => s(r.visit?.data.date) >= from).length, count = (d: string) => rows.filter((r) => r.decision === d).length;
  return (
    <>
      <div className="stats"><Stat label="Inspectés cette campagne" value={num(done, 0)} note={`sur ${plural(rows.length, 'producteur')}`} /><Stat label="À décider" value={num(count('À décider'), 0)} /><Stat label="Approuvés" value={num(count('Approuvé') + count('Approuvé avec corrections'), 0)} /><Stat label="Suspendus" value={num(count('Suspendu'), 0)} /></div>
      <Card title="Producteurs"><Table rows={rows} cols={cols} onOpen={(r) => open(r.visit ?? r.producer)} file="inspections" empty="Aucun producteur enregistré." /></Card>
      <Card title="Actions correctives"><Table rows={list('correction')} cols={fixCols} onOpen={open} search={false} file="corrections" empty="Aucune action corrective." /></Card>
    </>
  );
}
function DecisionPanel({ rec }: { rec: Saved }) {
  const { me } = useApp();
  const r = inspectionResult(rec.data);
  const [choice, setChoice] = useState(s(rec.data.decision ?? (r.critical.length ? 'Suspendu' : r.bad.length ? 'Approuvé avec corrections' : 'Approuvé')));
  const [why, setWhy] = useState(s(rec.data.decisionMotif));
  const needsWhy = choice === 'Suspendu' || (r.critical.length > 0 && choice !== 'Suspendu');
  return (
    <div className="note">
      <p><strong>{r.score === null ? 'Aucun point vérifié' : `${r.score} % de conformité`}</strong>, {plural(r.bad.length, 'point')} à corriger{r.critical.length ? `, dont ${r.critical.length} critique${r.critical.length > 1 ? 's' : ''}` : ''}. Avis de l’inspecteur : {s(rec.data.avis).toLowerCase()}.</p>
      {rec.createdBy === me?.id && <p>Vous avez enregistré cette visite. Il vaut mieux qu’une autre personne décide.</p>}
      <div className="tools">
        <label>Décision <select value={choice} onChange={(e) => setChoice(e.target.value)}>{DECISIONS.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>Motif{needsWhy ? ' (obligatoire)' : ''} <input value={why} onChange={(e) => setWhy(e.target.value)} /></label>
        <Action className="primary" disabled={needsWhy && !why.trim()} run={() => change(rec, { decision: choice, decisionMotif: why.trim() || undefined, decisionDate: todayIso(), decisionPar: me?.name })}>{rec.data.decision ? 'Changer la décision' : 'Valider la décision'}</Action>
      </div>
    </div>
  );
}

export function Trainings({ open }: Open) {
  const app = useApp();
  const cols = useMemo<Col<Saved>[]>(() => [
    { title: 'Thème', value: nameOf }, { title: 'Date', value: (r) => s(r.data.date), cell: (r) => isoToFr(r.data.date) }, { title: 'Secteur', value: sectorOf }, { title: 'Lieu', value: (r) => s(r.data.lieu) },
    { title: 'Formateur ou formatrice', value: (r) => s(r.data.formateur) }, { title: 'Producteurs présents', num: true, value: (r) => ((r.data.participants as string[]) ?? []).length },
  ], [app]);
  const reached = new Set(list('training').flatMap((t) => (t.data.participants as string[]) ?? [])).size, total = list('producer').length;
  return <><div className="stats"><Stat label="Séances" value={num(list('training').length, 0)} /><Stat label="Producteurs formés" value={num(reached, 0)} note={total ? `${Math.round((reached / total) * 100)} % des producteurs` : ''} /></div><Table rows={list('training')} cols={cols} onOpen={open} file="formations" empty="Aucune formation enregistrée." /></>;
}

export function Children({ open }: Open) {
  const app = useApp();
  const checks = useMemo<Col<Saved>[]>(() => [
    { title: 'Enfant', value: nameOf }, { title: 'Âge', num: true, value: (r) => ageFrom(get(r.data.enfant)?.data.dateNaissance) ?? 0 }, { title: 'Producteur', value: (r) => nameOf(get(r.parentId)) }, { title: 'Secteur', value: sectorOf },
    { title: 'Entretien', value: (r) => s(r.data.date), cell: (r) => isoToFr(r.data.date) }, { title: 'Conclusion', value: (r) => s(r.data.conclusion), cell: (r) => <Tag kind={r.data.conclusion === 'Aucun signe' ? 'good' : r.data.conclusion === 'Cas confirmé' ? 'bad' : 'warn'}>{s(r.data.conclusion)}</Tag> },
  ], [app]);
  const actions = useMemo<Col<Saved>[]>(() => [
    { title: 'Action', value: nameOf }, { title: 'Enfant', value: (r) => nameOf(get(r.data.suivi)) }, { title: 'Secteur', value: sectorOf }, { title: 'Prévue le', value: (r) => s(r.data.cible), cell: (r) => isoToFr(r.data.cible) },
    { title: 'Statut', value: (r) => (isLate(r.data) ? 'En retard' : s(r.data.statut)), cell: (r) => (isLate(r.data) ? <Tag kind="bad">En retard</Tag> : s(r.data.statut)) },
  ], [app]);
  return <><p className="note">Informations confidentielles. Ne les partagez qu’avec les personnes chargées du suivi.</p><Card title="Actions de remédiation"><Table rows={list('action')} cols={actions} onOpen={open} search={false} empty="Aucune action enregistrée." /></Card><Card title="Entretiens"><Table rows={list('child')} cols={checks} onOpen={open} empty="Aucun entretien enregistré." /></Card></>;
}

const ROLES: [Role, string][] = [['agent', 'Agent'], ['superviseur', 'Superviseur'], ['admin', 'Administrateur']];
const Credentials = ({ who, password }: { who: string; password: string }) => (
  <p className="note">Mot de passe de {who} : <code>{password}</code> Notez-le maintenant, il ne sera plus affiché. La personne peut le changer dans l’application.</p>
);
function ResetPassword({ member }: { member: Member }) {
  const [password, setPassword] = useState('');
  return password ? <Credentials who={member.name} password={password} />
    : <Action run={async () => { if (!confirm(`Donner un nouveau mot de passe à ${member.name} ? L’ancien ne marchera plus.`)) return; const p = newPassword(); await resetPassword(member.id, p); setPassword(p); }}>Nouveau mot de passe</Action>;
}
function NewMember() {
  const { sectors } = useApp();
  const empty = { name: '', email: '', role: 'agent' as Role, sectors: [] as string[] };
  const [m, setM] = useState(empty);
  const [done, setDone] = useState<{ who: string; password: string } | null>(null);
  return (
    <Card title="Créer un compte">
      <div className="tools">
        <label>Nom <input value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} /></label>
        <label>Email <input type="email" value={m.email} onChange={(e) => setM({ ...m, email: e.target.value })} /></label>
        <label>Rôle <select value={m.role} onChange={(e) => setM({ ...m, role: e.target.value as Role })}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      </div>
      {m.role !== 'admin' && <fieldset><legend>Secteurs</legend>{sectors.length ? sectors.map((x) => <label key={x}><input type="checkbox" checked={m.sectors.includes(x)} onChange={() => setM({ ...m, sectors: m.sectors.includes(x) ? m.sectors.filter((y) => y !== x) : [...m.sectors, x] })} /> {x}</label>) : <span className="muted">Ajoutez d’abord un secteur, plus bas.</span>}</fieldset>}
      <div><Action className="primary" disabled={!m.name.trim() || !/^\S+@\S+\.\S+$/.test(m.email.trim()) || (m.role !== 'admin' && !m.sectors.length)} run={async () => { const password = newPassword(); await createMember(m, password); setDone({ who: m.email.trim(), password }); setM(empty); }}>Créer le compte</Action></div>
      {done && <Credentials {...done} />}
    </Card>
  );
}
function MemberCard({ member }: { member: Member }) {
  const { sectors, me } = useApp();
  const [m, setM] = useState(member);
  const dirty = JSON.stringify(m) !== JSON.stringify(member);
  const self = me!.id === m.id;
  return (
    <section className="card member">
      <input aria-label="Nom" value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} />
      <select aria-label="Rôle" value={m.role} disabled={self} onChange={(e) => setM({ ...m, role: e.target.value as Role })}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <label><input type="checkbox" checked={m.active} disabled={self} onChange={(e) => setM({ ...m, active: e.target.checked })} /> Compte actif</label>
      <fieldset><legend>Secteurs</legend>{m.role === 'admin' ? <span className="muted">Accès à tous les secteurs</span> : sectors.map((x) => <label key={x}><input type="checkbox" checked={m.sectors.includes(x)} onChange={() => setM({ ...m, sectors: m.sectors.includes(x) ? m.sectors.filter((y) => y !== x) : [...m.sectors, x] })} /> {x}</label>)}</fieldset>
      {m.active && m.role !== 'admin' && !m.sectors.length && <Tag kind="warn">Sans secteur, ce compte ne voit aucun producteur</Tag>}
      {m.role !== 'admin' && <ResetPassword member={member} />}
      <Action className="primary" disabled={!dirty || !m.name.trim()} run={() => saveMember({ ...m, name: m.name.trim() }).then(() => setM({ ...m, name: m.name.trim() }))}>Enregistrer</Action>
    </section>
  );
}
export function Team() {
  const { team, sectors } = useApp();
  const [name, setName] = useState('');
  const order = [...team].sort((a, b) => Number(a.active) - Number(b.active) || a.name.localeCompare(b.name, 'fr'));
  return (
    <>
      <NewMember />
      {order.map((m) => <MemberCard key={JSON.stringify(m)} member={m} />)}
      <Card title="Secteurs"><p>{sectors.join(', ') || 'Aucun secteur.'}</p><div className="tools"><input aria-label="Nouveau secteur" placeholder="Nouveau secteur" value={name} onChange={(e) => setName(e.target.value)} /><Action disabled={!name.trim()} run={() => addSector(name).then(() => setName(''))}>Ajouter</Action></div></Card>
    </>
  );
}

function LotPanel({ rec }: { rec: Saved }) {
  const purchases = lotPurchases(rec.id);
  const [got, setGot] = useState(s(rec.data.poidsRecu).replace('.', ','));
  const value = Number(got.replace(/\s/g, '').replace(',', '.'));
  const lines: LotLine[] = purchases.map((p) => ({ lot: s(rec.data.code), purchase: p.data, producerId: p.parentId!, producer: get(p.parentId)?.data ?? {}, plotId: s(p.data.parcelle), plot: get(p.data.parcelle)?.data ?? {} }));
  const file = s(rec.data.code).replace(/[^\w-]+/g, '_');
  const g = gap(rec);
  return (
    <>
      <div className="stats"><Stat label="Poids acheté" value={kg(weight(purchases))} note={plural(purchases.length, 'achat')} /><Stat label="Écart à la réception" value={g === null ? 'Non reçu' : `${num(g, 1)} %`} /></div>
      <div className="tools"><label>Poids reçu au centre (kg) <input inputMode="decimal" value={got} onChange={(e) => setGot(e.target.value)} /></label><Action className="primary" disabled={!got.trim() || !(value >= 0)} run={() => change(rec, { statut: 'Reçu au centre', poidsRecu: value })}>Valider la réception</Action></div>
      <div className="tools"><button disabled={!lines.length} onClick={() => download(`${file}.csv`, lotCsv(lines), 'text/csv')}>Dossier Excel</button><button disabled={!lines.length} onClick={() => download(`${file}.geojson`, lotGeoJson(lines), 'application/geo+json')}>Carte GeoJSON</button></div>
    </>
  );
}
function PayPanel({ rec }: { rec: Saved }) {
  const [how, setHow] = useState(PAID_BY[0]);
  if (rec.data.paiement !== 'À payer') return null;
  return <div className="tools note"><strong>{fcfa(payFcfa(rec.data))} à payer</strong><label>Payé en <select value={how} onChange={(e) => setHow(e.target.value)}>{PAID_BY.map((x) => <option key={x}>{x}</option>)}</select></label><Action className="primary" run={() => change(rec, { paiement: how })}>Marquer comme payé</Action></div>;
}
export function Detail({ rec, open }: { rec: Saved } & Open) {
  const related = rec.type === 'producer' ? (['plot', 'purchase', 'advance', 'inspection', 'correction', 'family', 'worker', 'child', 'action'] as const).map((t) => [t, list(t, rec.id)] as const).filter(([, r]) => r.length)
    : rec.type === 'inspection' ? [['correction', list('correction', rec.parentId!).filter((c) => c.data.inspection === rec.id)] as const].filter(([, r]) => r.length)
    : rec.type === 'lot' ? [['purchase', lotPurchases(rec.id)] as const, ['stock', list('stock').filter((m) => ((m.data.lots as string[]) ?? []).includes(rec.id))] as const].filter(([, r]) => r.length) : [];
  const TITLES = { plot: 'Parcelles', purchase: 'Achats', advance: 'Avances', inspection: 'Inspections internes', correction: 'Actions correctives', family: 'Famille', worker: 'Ouvriers', child: 'Suivi des enfants', action: 'Actions de remédiation', stock: 'Mouvements de magasin' };
  const line = (r: Saved) => (r.type === 'advance' ? `${isoToFr(r.data.date)}, ${fcfa(Number(r.data.montant))}` : r.type === 'stock' ? `${isoToFr(r.data.date)}, ${kg(Number(r.data.poids))}` : r.type === 'plot' ? ha(plotArea(r.data)) : r.type === 'purchase' ? `${isoToFr(r.data.date)}, ${kg(netKg(r.data))}${rec.type === 'lot' ? `, ${nameOf(get(r.parentId))}` : ''}` : r.type === 'inspection' ? s(r.data.decision ?? 'À décider') : s(r.data.lien ?? r.data.conclusion ?? r.data.statut));
  const parent = get(rec.parentId);
  return (
    <>
      {parent && <p>Producteur : <button className="link" onClick={() => open(parent)}>{nameOf(parent)}</button></p>}
      {rec.type === 'lot' && <LotPanel key={rec.serverVersion} rec={rec} />}
      {rec.type === 'inspection' && <DecisionPanel key={rec.serverVersion} rec={rec} />}
      {rec.type === 'purchase' && <PayPanel rec={rec} />}
      {rec.type === 'purchase' && !!rec.data.sacs && <div className="tools"><button onClick={() => download(`etiquettes-${s(rec.data.recu)}.html`, bagLabels(rec.id, rec.data, rec.data.lot ? nameOf(get(rec.data.lot)) : ''), 'text/html')}>Étiquettes des sacs à imprimer</button></div>}
      {related.map(([t, rows]) => <details key={t} open={rows.length < 12}><summary>{TITLES[t]} ({rows.length})</summary><ul className="plain">{rows.map((r) => <li key={r.id}><button className="link" onClick={() => open(r)}>{nameOf(r)}</button> <span className="muted">{line(r)}</span></li>)}</ul></details>)}
      <RecordView rec={rec} open={rec.type !== 'producer'} />
    </>
  );
}
