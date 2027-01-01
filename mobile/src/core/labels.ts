import qrcode from 'qrcode-generator';
import { isoToFr } from './format';
import type { Values } from './types';

/** Le code ne contient aucun nom : seulement le numéro interne de l'achat et celui du sac. */
export const bagCode = (purchaseId: string, bag: number) => `COOPACE:${purchaseId}:${bag}`;
export function readBagCode(text: string) {
  const m = /^COOPACE:([0-9a-f-]{36}):(\d{1,4})$/i.exec(text.trim());
  return m ? { id: m[1].toLowerCase(), bag: Number(m[2]) } : null;
}
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function qrSvg(text: string) {
  const qr = qrcode(0, 'Q');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
}

/** Page A4 à imprimer, une étiquette par sac. */
export function bagLabels(id: string, v: Values, lot: string) {
  const total = Number(v.sacs ?? 0);
  const label = (_: unknown, i: number) => `<div class="l">${qrSvg(bagCode(id, i + 1))}<div><b>COOPACE COOP-CA</b><strong>Sac ${i + 1} sur ${total}</strong><span>${esc(v.recu)}</span><span>${isoToFr(v.date)}, ${esc(v.etat)}</span>${lot ? `<span>${esc(lot)}</span>` : ''}</div></div>`;
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Étiquettes ${esc(v.recu)}</title><style>
@page{size:A4;margin:10mm}body{margin:0;font:13px Arial,sans-serif;color:#000}
.p{display:flex;flex-wrap:wrap;gap:4mm}.l{box-sizing:border-box;width:93mm;height:50mm;border:1px dashed #777;padding:3mm;display:flex;gap:3mm;align-items:center;break-inside:avoid;page-break-inside:avoid;overflow:hidden}
.l svg{width:42mm;height:42mm;flex:none}.l b,.l strong,.l span{display:block;margin-bottom:1.5mm;overflow-wrap:anywhere}.l strong{font-size:19px}
</style><div class="p">${Array.from({ length: total }, label).join('')}</div></html>`;
}
