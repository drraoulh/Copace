import { frToIso } from '../core/format';
import type { RecordType, Values } from '../core/types';

export type Option = { value: string; label: string };

type Base = {
  key: string;
  label: string;
  required?: boolean;
  help?: string;
  showIf?: (v: Values) => boolean;
};
export type Field = Base &
  (
    | { type: 'text' | 'longtext' | 'phone' | 'date' | 'yesno' | 'photo' | 'gps' | 'signature' | 'polygon' }
    | { type: 'number'; unit?: string; min?: number; max?: number; integer?: boolean }
    | { type: 'select' | 'multi'; options: Option[] | ((v: Values, ctx: Ctx) => Option[]) }
    | { type: 'computed'; compute: (v: Values, ctx?: Ctx) => string }
  );

export type Section = { title: string; fields: Field[] };
export type Issue = { field: string; message: string };

/** Ce qu'un formulaire a le droit de savoir du reste des données. */
export type Ctx = {
  id: string;
  parentId: string | null;
  sectors: string[];
  /** Nom de la personne connectée. */
  user?: string;
  list: (type: RecordType, parentId?: string) => { id: string; data: Values | null }[];
};

export type Form = {
  type: RecordType;
  title: string;
  sections: Section[];
  defaults?: (ctx: Ctx) => Values;
  /** Bloque l'enregistrement. */
  validate?: (v: Values, ctx: Ctx) => Issue[];
  /** Demande confirmation, sans bloquer. */
  warn?: (v: Values, ctx: Ctx) => string[];
};

export const opts = (...labels: string[]): Option[] => labels.map((l) => ({ value: l, label: l }));

export const isEmpty = (v: unknown) =>
  v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);

export const visibleFields = (section: Section, v: Values) => section.fields.filter((f) => !f.showIf || f.showIf(v));

export const optionsOf = (f: Field, v: Values, ctx: Ctx): Option[] =>
  f.type === 'select' || f.type === 'multi' ? (typeof f.options === 'function' ? f.options(v, ctx) : f.options) : [];

function fieldProblem(f: Field, value: unknown): string | null {
  if (f.type === 'computed') return null;
  if (isEmpty(value)) return f.required ? 'Ce champ est obligatoire.' : null;
  if (f.type === 'number') {
    if (typeof value !== 'number') return 'Entrez un nombre.';
    if (f.integer && !Number.isInteger(value)) return 'Entrez un nombre entier.';
    if (f.min !== undefined && value < f.min) return `La valeur minimale est ${f.min}.`;
    if (f.max !== undefined && value > f.max) return `La valeur maximale est ${f.max}.`;
  }
  if (f.type === 'date') {
    const iso = String(value);
    if (!frToIso(iso.split('-').reverse().join('/'))) return 'Date incorrecte. Exemple : 05/03/1980.';
  }
  if (f.type === 'phone' && !/^\d{9}$/.test(String(value))) return 'Le numéro doit avoir 9 chiffres.';
  return null;
}

export function validate(form: Form, v: Values, ctx: Ctx): Issue[] {
  const issues: Issue[] = [];
  for (const s of form.sections) {
    for (const f of visibleFields(s, v)) {
      const message = fieldProblem(f, v[f.key]);
      if (message) issues.push({ field: f.key, message });
    }
  }
  for (const i of form.validate?.(v, ctx) ?? []) {
    if (!issues.some((x) => x.field === i.field)) issues.push(i);
  }
  return issues;
}

/** Retire les réponses des questions masquées et les espaces inutiles. */
export function clean(form: Form, v: Values): Values {
  const out: Values = { ...v };
  for (const s of form.sections) {
    for (const f of s.fields) {
      if (f.type === 'computed' || (f.showIf && !f.showIf(v)) || isEmpty(out[f.key])) delete out[f.key];
      else if (typeof out[f.key] === 'string') out[f.key] = (out[f.key] as string).trim();
    }
  }
  return out;
}
