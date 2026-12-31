const group = (n: number, digits: number) => {
  const [int, dec] = Math.abs(n).toFixed(digits).split('.');
  const out = int.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return (n < 0 ? '-' : '') + out + (dec && Number(dec) ? ',' + dec.replace(/0+$/, '') : '');
};
export const num = (n: number, digits = 2) => group(n, digits);
export const kg = (n: number) => `${group(n, 1)} kg`;
export const ha = (n: number) => `${group(n, 2)} ha`;
export const fcfa = (n: number) => `${group(n, 0)} FCFA`;
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n > 1 ? many : one}`;

const pad = (n: number) => String(n).padStart(2, '0');
export const todayIso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** "2026-12-31" → "31/12/2026" */
export const isoToFr = (iso: unknown) =>
  typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('/') : '';

/** "31/12/2026" → "2026-12-31", ou null si la date n'existe pas. */
export function frToIso(fr: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(fr);
  if (!m) return null;
  const [, d, mo, y] = m;
  const date = new Date(Number(y), Number(mo) - 1, Number(d));
  const ok = date.getFullYear() === Number(y) && date.getMonth() === Number(mo) - 1 && date.getDate() === Number(d);
  return ok ? `${y}-${mo}-${d}` : null;
}

export const maskDate = (raw: string) => {
  const d = raw.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
};

export function ageFrom(iso: unknown, now = new Date()): number | null {
  if (typeof iso !== 'string' || !iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const before = now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d);
  return now.getFullYear() - y - (before ? 1 : 0);
}

export const parseNumber = (raw: string): number | null => {
  const s = raw.replace(/[\s\u00a0]/g, '').replace(',', '.');
  return s !== '' && Number.isFinite(Number(s)) ? Number(s) : null;
};

/** Comparaison sans accents, casse ni espaces multiples. */
export const norm = (s: unknown) =>
  String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
