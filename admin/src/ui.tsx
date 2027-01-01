import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { norm, num } from '@mobile/core/format';
import { toCsv } from '@mobile/core/export';
import type { Point } from './stats';

export type Col<T> = { title: string; value: (r: T) => string | number; cell?: (r: T) => ReactNode; num?: boolean };
const PAGE = 50;

export function Table<T extends { id: string }>({ rows, cols, onOpen, file, empty, search = true, tools }: {
  rows: T[]; cols: Col<T>[]; onOpen?: (r: T) => void; file?: string; empty: string; search?: boolean; tools?: ReactNode;
}) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<{ i: number; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);
  const shown = useMemo(() => {
    const words = norm(q).split(' ').filter(Boolean);
    const out = words.length ? rows.filter((r) => { const hay = norm(cols.map((c) => c.value(r)).join(' ')); return words.every((w) => hay.includes(w)); }) : [...rows];
    if (sort) out.sort((a, b) => { const x = cols[sort.i].value(a), y = cols[sort.i].value(b); return sort.dir * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr', { numeric: true })); });
    return out;
  }, [rows, cols, q, sort]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const at = Math.min(page, pages - 1);
  return (
    <>
      <div className="tools">
        {search && <input type="search" placeholder="Rechercher" aria-label="Rechercher" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />}
        {tools}
        <span className="muted grow">{num(shown.length, 0)} {shown.length > 1 ? 'résultats' : 'résultat'}</span>
        {file && <button onClick={() => download(`${file}.csv`, toCsv([cols.map((c) => c.title), ...shown.map((r) => cols.map((c) => c.value(r)))]), 'text/csv')} disabled={!shown.length}>Exporter vers Excel</button>}
      </div>
      {shown.length ? (
        <div className="scroll">
          <table>
            <thead><tr>{cols.map((c, i) => (
              <th key={c.title} className={c.num ? 'num' : ''} aria-sort={sort?.i === i ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                <button className="sort" onClick={() => setSort(sort?.i === i && sort.dir === 1 ? { i, dir: -1 } : { i, dir: 1 })}>{c.title}{sort?.i === i ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}</button>
              </th>))}</tr></thead>
            <tbody>{shown.slice(at * PAGE, (at + 1) * PAGE).map((r) => (
              <tr key={r.id} className={onOpen ? 'open' : ''} onClick={onOpen && ((e) => { if (!(e.target as HTMLElement).closest('button,select,input,a')) onOpen(r); })}>
                {cols.map((c, i) => {
                  const body = c.cell ? c.cell(r) : typeof c.value(r) === 'number' ? num(c.value(r) as number) : c.value(r);
                  return <td key={c.title} className={c.num ? 'num' : ''}>{i === 0 && onOpen ? <button className="link" onClick={() => onOpen(r)}>{body}</button> : body}</td>;
                })}
              </tr>))}</tbody>
          </table>
        </div>
      ) : <p className="muted">{q ? 'Aucun résultat pour cette recherche.' : empty}</p>}
      {pages > 1 && <div className="tools"><button disabled={!at} onClick={() => setPage(at - 1)}>Précédent</button><span>Page {at + 1} sur {pages}</span><button disabled={at === pages - 1} onClick={() => setPage(at + 1)}>Suivant</button></div>}
    </>
  );
}

export function download(name: string, content: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} className="drawer" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }} aria-label={title}>
      <header><h2>{title}</h2><button onClick={() => ref.current!.close()}>Fermer</button></header>
      <div className="stack">{children}</div>
    </dialog>
  );
}

/** Bouton d'action : montre l'attente et l'erreur sur place. */
export function Action({ children, run, className, disabled }: { children: ReactNode; run: () => Promise<unknown>; className?: string; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <span className="action">
      <button className={className} disabled={busy || disabled} onClick={async () => {
        setBusy(true); setError('');
        try { await run(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
      }}>{busy ? 'Un instant…' : children}</button>
      {error && <span className="error" role="alert">{error}</span>}
    </span>
  );
}

export const Card = ({ title, sub, children, className = '' }: { title: string; sub?: string; children: ReactNode; className?: string }) => (
  <section className={`card ${className}`}><h2>{title}</h2>{sub && <p className="muted">{sub}</p>}{children}</section>
);
export const Stat = ({ label, value, note }: { label: string; value: string; note?: string }) => (
  <div className="stat"><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</div>
);
export const Tag = ({ kind, children }: { kind: 'good' | 'warn' | 'bad' | 'plain'; children: ReactNode }) => <span className={`tag ${kind}`}>{{ good: '✓ ', warn: '! ', bad: '▲ ', plain: '' }[kind]}{children}</span>;

function TableView({ data, head }: { data: Point[]; head: string }) {
  return <details><summary>Voir les chiffres</summary><table><thead><tr><th>{head}</th><th className="num">Kilos</th></tr></thead><tbody>{data.map((d) => <tr key={d.full}><td>{d.full}</td><td className="num">{num(d.value, 0)}</td></tr>)}</tbody></table></details>;
}
const nice = (max: number) => { const e = 10 ** Math.floor(Math.log10(max || 1)); return [1, 2, 2.5, 5, 10].map((x) => x * e).find((x) => x * 4 >= max)!; };

export function Columns({ data, head }: { data: Point[]; head: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const [on, setOn] = useState<number | null>(null);
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(e.contentRect.width)); o.observe(box.current!); return () => o.disconnect(); }, []);
  const H = 300, L = 52, B = 26, T = 12;
  const max = Math.max(...data.map((d) => d.value), 0);
  const step = nice(max), top = Math.max(step, Math.ceil(max / step) * step);
  const band = (w - L) / Math.max(1, data.length), bar = Math.min(24, band - 2);
  const y = (v: number) => T + (1 - v / top) * (H - B - T);
  const every = Math.ceil(data.length / Math.max(1, Math.floor((w - L) / 62)));
  return (
    <div ref={box} className="chart">
      <svg width={w} height={H} role="group" aria-label={`Kilos, ${head.toLowerCase()}`}>
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((t) => <g key={t}><line x1={L} x2={w} y1={y(t)} y2={y(t)} className="grid" /><text x={L - 8} y={y(t) + 4} textAnchor="end">{num(t, 0)}</text></g>)}
        {data.map((d, i) => {
          const x = L + band * i + (band - bar) / 2, h = y(0) - y(d.value), r = Math.min(4, h);
          return (
            <g key={d.full} tabIndex={0} aria-label={`${d.full} : ${num(d.value, 0)} kg`} onPointerEnter={() => setOn(i)} onPointerLeave={() => setOn(null)} onFocus={() => setOn(i)} onBlur={() => setOn(null)}>
              <rect x={L + band * i} y={0} width={band} height={H} fill="transparent" />
              {h > 0 && <path className={on === i ? 'mark on' : 'mark'} d={`M${x} ${y(0)}V${y(d.value) + r}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}V${y(0)}z`} />}
              {i % every === 0 && <text x={x + bar / 2} y={H - 8} textAnchor="middle">{d.label}</text>}
            </g>
          );
        })}
      </svg>
      {on !== null && data[on] && <div className="tip" style={{ left: Math.min(Math.max(L + band * (on + 0.5), 80), w - 80), top: Math.max(0, y(data[on].value) - 56) }}><strong>{num(data[on].value, 0)} kg</strong><span>{data[on].full}</span></div>}
      <TableView data={data} head={head} />
    </div>
  );
}
export function Bars({ data }: { data: Point[] }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  if (!data.length) return <p className="muted">Aucun achat sur cette période.</p>;
  return <div className="bars">{data.map((d) => <div key={d.label} title={`${d.label} : ${num(d.value, 0)} kg`}><span>{d.label}</span><i style={{ width: `calc((100% - 260px) * ${d.value / max})` }} /><b>{num(d.value, 0)} kg</b></div>)}</div>;
}
