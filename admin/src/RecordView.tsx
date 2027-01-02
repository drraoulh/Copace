import { useState } from 'react';
import { ha, isoToFr, num } from '@mobile/core/format';
import type { GpsValue, LatLng, PhotoValue, PolygonValue, SignatureValue, Values } from '@mobile/core/types';
import { criterion } from '@mobile/core/criteria';
import { FORMS } from '@mobile/forms';
import { isEmpty, visibleFields, type Field } from '@mobile/forms/engine';
import { get, history, memberName, photoUrl, useApp, type HistoryEntry, type Saved } from './data';
import { s } from './stats';
import { Action } from './ui';

export const nameOf = (r: Saved | undefined): string =>
  !r ? 'Fiche introuvable' : r.type === 'child' ? nameOf(get(r.data.enfant))
    : r.type === 'advance' ? [r.data.operation, r.data.article ?? r.data.nature].filter(Boolean).join(', ')
    : r.type === 'inspection' ? `Visite du ${isoToFr(r.data.date)}` : r.type === 'correction' ? `À corriger : ${criterion(r.data.point)?.label ?? 'point inconnu'}`
    : r.type === 'stock' ? [r.data.operation, r.data.destination ?? r.data.magasin].filter(Boolean).join(', ') : s(r.data.nom ?? r.data.code ?? r.data.recu ?? r.data.action ?? r.data.theme) || 'Sans nom';

export function Shape({ points }: { points: LatLng[] }) {
  const k = Math.cos((points[0].lat * Math.PI) / 180);
  const xs = points.map((p) => p.lng * k), ys = points.map((p) => -p.lat);
  const x = Math.min(...xs), y = Math.min(...ys), size = Math.max(Math.max(...xs) - x, Math.max(...ys) - y, 1e-6);
  return <svg viewBox="-4 -4 108 108" className="shape" role="img" aria-label="Contour de la parcelle"><polygon points={xs.map((a, i) => `${((a - x) / size) * 100},${((ys[i] - y) / size) * 100}`).join(' ')} /></svg>;
}
function Photo({ value }: { value: PhotoValue }) {
  const [url, setUrl] = useState<string | null>(null);
  if (url) return <img src={url} className="photo" alt="" />;
  return <Action run={async () => { const u = value.remotePath && (await photoUrl(value.remotePath)); if (!u) throw new Error('Photo indisponible.'); setUrl(u); }}>Voir la photo</Action>;
}
function text(f: Field, v: unknown): string {
  if (isEmpty(v)) return 'vide';
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non';
  if (f.type === 'date') return isoToFr(v);
  if (f.type === 'number') return num(Number(v)) + (f.unit ? ` ${f.unit}` : '');
  if (f.type === 'gps') { const g = v as GpsValue; return `${g.lat.toFixed(6)}, ${g.lng.toFixed(6)}${g.source === 'saisie' ? ' (GPS de terrain)' : ' (téléphone)'}`; }
  if (f.type === 'polygon') return `${ha((v as PolygonValue).areaHa)} (${(v as PolygonValue).method === 'saisie' ? 'GPS de terrain' : 'téléphone'})`;
  if (f.type === 'photo' || f.type === 'signature') return 'enregistrée';
  if (f.key === 'point') return criterion(v)?.label ?? s(v);
  return (Array.isArray(v) ? v : [v]).map((x) => { const r = get(x); return r ? nameOf(r) : s(x); }).join(', ');
}
function Value({ f, values }: { f: Field; values: Values }) {
  const v = f.type === 'computed' ? f.compute(values) : values[f.key];
  if (f.type === 'photo') return <Photo value={v as PhotoValue} />;
  if (f.type === 'polygon') return <><Shape points={(v as PolygonValue).points} />{text(f, v)}</>;
  if (f.type === 'signature') { const g = v as SignatureValue; return <svg viewBox={`0 0 ${g.width} ${g.height}`} className="sign" role="img" aria-label="Signature">{g.paths.map((d, i) => <path key={i} d={d} />)}</svg>; }
  return <>{text(f, v)}</>;
}

function Diff({ rec }: { rec: Saved }) {
  const [rows, setRows] = useState<HistoryEntry[] | null>(null);
  if (!rows) return <Action run={async () => setRows(await history(rec))}>Voir l’historique</Action>;
  const fields = FORMS[rec.type].sections.flatMap((x) => x.fields).filter((f) => f.type !== 'computed');
  if (rec.type === 'inspection') fields.push({ key: 'decision', label: 'Décision', type: 'text' }, { key: 'decisionMotif', label: 'Motif', type: 'text' });
  return (
    <ol className="history">{rows.map((h, i) => {
      const old = rows[i + 1]?.data;
      const changed = old ? fields.filter((f) => JSON.stringify(old[f.key]) !== JSON.stringify(h.data[f.key])) : [];
      return (
        <li key={h.version}>
          <strong>{h.deleted ? 'Supprimée' : old ? 'Modifiée' : 'Créée'} par {memberName(h.by)}</strong> <span className="muted">{new Date(h.at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
          {changed.map((f) => <div key={f.key}>{f.label} : {text(f, old![f.key])} → {text(f, h.data[f.key])}</div>)}
        </li>
      );
    })}</ol>
  );
}

export function RecordView({ rec, open }: { rec: Saved; open?: boolean }) {
  useApp();
  const form = FORMS[rec.type];
  return (
    <>
      {form.sections.map((sec, i) => {
        const fields = visibleFields(sec, rec.data).filter((f) => !isEmpty(f.type === 'computed' ? f.compute(rec.data) : rec.data[f.key]));
        return fields.length > 0 && (
          <details key={sec.title} open={open || i === 0}>
            <summary>{sec.title}</summary>
            <dl>{fields.map((f) => <div key={f.key}><dt>{f.label}</dt><dd><Value f={f} values={rec.data} /></dd></div>)}</dl>
          </details>
        );
      })}
      <p className="muted">Créée par {memberName(rec.createdBy)}</p>
      <Diff key={rec.id + rec.serverVersion} rec={rec} />
    </>
  );
}
