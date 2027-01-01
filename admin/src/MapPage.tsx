import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ha } from '@mobile/core/format';
import type { GpsValue } from '@mobile/core/types';
import { plotArea } from '@mobile/forms';
import { get, list, useApp, type Saved } from './data';
import { nameOf } from './RecordView';
import { overlaps, points, sectorOf } from './stats';
import { Tag } from './ui';

export function MapPage({ open }: { open: (r: Saved) => void }) {
  const app = useApp();
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>(null);
  const layer = useRef<L.LayerGroup>(null);
  const [sector, setSector] = useState('');
  const plots = useMemo(() => list('plot').filter((p) => !sector || sectorOf(p) === sector), [app, sector]);
  const clashes = useMemo(() => overlaps(plots), [plots]);

  useEffect(() => {
    const m = L.map(el.current!, { preferCanvas: true, zoomControl: true }).setView([3.9, 11.9], 9);
    if (!app.demo) L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
    L.control.scale({ imperial: false }).addTo(m);
    map.current = m;
    layer.current = L.layerGroup().addTo(m);
    return () => { m.remove(); map.current = null; };
  }, [app.demo]);

  useEffect(() => {
    const g = layer.current!;
    g.clearLayers();
    const bounds = L.latLngBounds([]);
    const bad = new Set(clashes.flatMap((c) => [c.a.id, c.b.id]));
    for (const p of plots) {
      const pts = points(p), gps = p.data.gps as GpsValue | undefined;
      const color = bad.has(p.id) ? '#B3261E' : '#0A743B';
      const shape = pts ? L.polygon(pts.map((q) => [q.lat, q.lng]), { color, weight: 2, fillOpacity: 0.25 }) : gps && L.circleMarker([gps.lat, gps.lng], { radius: 6, color: '#7A5200', fillColor: '#FEC00F', fillOpacity: 1, weight: 2 });
      if (!shape) continue;
      const tip = document.createElement('span');
      tip.textContent = `${nameOf(get(p.parentId))}, ${nameOf(p)}, ${ha(plotArea(p.data))}`;
      shape.bindTooltip(tip, { sticky: true }).on('click', () => open(p)).addTo(g);
      if (pts) bounds.extend(L.latLngBounds(pts.map((q) => [q.lat, q.lng]))); else bounds.extend([gps!.lat, gps!.lng]);
    }
    if (bounds.isValid()) map.current!.fitBounds(bounds, { padding: [30, 30], maxZoom: 17 });
  }, [plots, clashes]);

  return (
    <>
      <div className="tools">
        <label>Secteur <select value={sector} onChange={(e) => setSector(e.target.value)}><option value="">Tous</option>{app.sectors.map((x) => <option key={x}>{x}</option>)}</select></label>
        <span className="muted grow">Vert : contour tracé. Jaune : point GPS seul. Rouge : parcelles qui se recouvrent.{app.demo && ' Le fond de carte est désactivé en démonstration.'}</span>
      </div>
      <div ref={el} className="map" />
      <section className="card"><h2>Parcelles qui se recouvrent</h2>
        {clashes.length ? <ul className="plain">{clashes.map((c) => (
          <li key={c.a.id + c.b.id}><Tag kind="bad">{Math.round(c.ratio * 100)} %</Tag> <button className="link" onClick={() => open(c.a)}>{nameOf(get(c.a.parentId))}, {nameOf(c.a)}</button> et <button className="link" onClick={() => open(c.b)}>{nameOf(get(c.b.parentId))}, {nameOf(c.b)}</button></li>
        ))}</ul> : <p className="muted">Aucun recouvrement de plus de 5 %.</p>}
      </section>
    </>
  );
}
