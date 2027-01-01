import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { AppState, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FieldView } from '../../../components/Field';
import { plural } from '../../../core/format';
import type { RecordType, Values } from '../../../core/types';
import { nameOf } from '../../../data/links';
import { formCtx, useRepo, useSession } from '../../../data/session';
import { FORMS } from '../../../forms';
import { clean, validate, visibleFields, type Issue } from '../../../forms/engine';
import { confirm, inform } from '../../../ui/confirm';
import { Button, Notice, T } from '../../../ui/kit';
import { C } from '../../../ui/theme';

export default function FormScreen() {
  const { type, id } = useLocalSearchParams<{ type: RecordType; id: string }>();
  // Une autre fiche repart d'un écran neuf.
  return FORMS[type] ? <Editor key={id} /> : <Notice kind="error">Ce formulaire n’existe pas.</Notice>;
}

function Editor() {
  const params = useLocalSearchParams<{ type: RecordType; id: string; parent?: string }>();
  const { type, id } = params;
  const repo = useRepo();
  const { profile } = useSession();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const existing = repo.get(id);
  const parentId = existing?.parentId ?? params.parent ?? null;
  const ctx = formCtx(id, parentId, profile!);
  const form = FORMS[type];
  const [values, setValues] = useState<Values>(() => existing?.draft ?? existing?.data ?? form.defaults?.(ctx) ?? {});
  const [step, setStep] = useState(0);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [busy, setBusy] = useState(false);

  // La saisie est sauvegardée toute seule, même si l'application se ferme.
  const unsaved = useRef<Values | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const v = unsaved.current;
    unsaved.current = null;
    if (v) await repo.saveDraft(id, type, parentId, v);
  }, [repo, id, type, parentId]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s !== 'active') void flush(); });
    return () => { sub.remove(); void flush(); };
  }, [flush]);

  const set = (key: string, value: unknown) =>
    setValues((old) => {
      const next = { ...old, [key]: value };
      if (type === 'producer' && key === 'region') delete next.departement;
      unsaved.current = next;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush().catch(() => inform('Sauvegarde impossible', 'Le téléphone est peut-être plein. Libérez de la place avant de continuer.')), 400);
      return next;
    });

  const go = (n: number) => { setStep(n); scroll.current?.scrollTo({ y: 0, animated: false }); };
  const save = async () => {
    const v = clean(form, values);
    const found = validate(form, v, ctx);
    setIssues(found);
    if (found.length) {
      const at = form.sections.findIndex((s) => visibleFields(s, values).some((f) => f.key === found[0].field));
      return go(Math.max(0, at));
    }
    const warnings = form.warn?.(v, ctx) ?? [];
    if (warnings.length && !(await confirm('À vérifier', warnings.join('\n\n'), 'Enregistrer quand même'))) return;
    setBusy(true);
    try {
      await flush();
      const isNew = !repo.get(id)?.data;
      await repo.submit(id, type, parentId, v);
      if (isNew && type === 'producer') router.replace({ pathname: '/producteur/[id]', params: { id } });
      else if (isNew && type === 'lot') router.replace({ pathname: '/lot/[id]', params: { id } });
      else if (isNew && type === 'purchase') router.replace({ pathname: '/achat/[id]', params: { id } });
      else if (isNew && type === 'inspection') router.replace({ pathname: '/inspection/[id]', params: { id } });
      else leave();
    } catch {
      setBusy(false);
      inform('Enregistrement impossible', 'Le téléphone est peut-être plein. Libérez de la place, puis réessayez.');
    }
  };
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const discard = async () => {
    const isNew = !existing?.data;
    if (!(await confirm(isNew ? 'Abandonner cette fiche ?' : 'Annuler les modifications ?', isNew ? 'Tout ce que vous avez saisi sera effacé.' : 'La fiche reviendra à sa dernière version enregistrée.', isNew ? 'Abandonner' : 'Annuler les modifications', true))) return;
    clearTimeout(timer.current);
    unsaved.current = null;
    await repo.discardDraft(id);
    leave();
  };
  const remove = async () => {
    if (repo.hasChildren(id)) return inform('Suppression impossible', 'Supprimez d’abord les fiches liées à ce producteur : parcelles, famille, ouvriers, achats, avances, inspections et suivis.');
    const used = repo.usedBy(id).length;
    if (used) return inform('Suppression impossible', `Cette fiche est utilisée dans ${plural(used, 'autre fiche', 'autres fiches')}.`);
    if (!(await confirm('Supprimer cette fiche ?', nameOf(existing), 'Supprimer', true))) return;
    clearTimeout(timer.current);
    unsaved.current = null;
    await repo.remove(id);
    if (type === 'inspection') router.dismissTo({ pathname: '/producteur/[id]', params: { id: parentId! } });
    else if (type === 'producer' || type === 'lot' || type === 'purchase') router.dismissTo(type === 'producer' ? '/producteurs' : '/collecte');
    else leave();
  };

  const section = form.sections[step];
  const last = step === form.sections.length - 1;
  const sectionHasIssue = (i: number) => issues.some((x) => visibleFields(form.sections[i], values).some((f) => f.key === x.field));
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: existing?.data ? `Modifier : ${form.title}` : form.title }} />
      {form.sections.length > 1 && (
        <View style={{ backgroundColor: C.white, borderBottomWidth: 1, borderColor: C.line }}>
          <View style={{ padding: 16, gap: 8, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
            <T kind="muted">Étape {step + 1} sur {form.sections.length}</T>
            <T kind="h2">{section.title}</T>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {form.sections.map((s, i) => <View key={s.title} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: sectionHasIssue(i) ? C.red : i <= step ? C.green : C.line }} />)}
            </View>
          </View>
        </View>
      )}
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 22, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
        {parentId && <T kind="muted">Producteur : {nameOf(repo.get(parentId))}</T>}
        {issues.length > 0 && <Notice kind="error" title="La fiche n’est pas encore enregistrée">{`${issues.length} ${issues.length > 1 ? 'réponses sont à corriger' : 'réponse est à corriger'}.`}</Notice>}
        {visibleFields(section, values).map((f) => (
          <FieldView key={f.key} field={f} values={values} ctx={ctx} error={issues.find((i) => i.field === f.key)?.message}
            set={(v) => { set(f.key, v); setIssues((old) => old.filter((i) => i.field !== f.key)); }} />
        ))}
        {(existing || unsaved.current) && (
          <View style={{ gap: 8, marginTop: 10 }}>
            {(!existing?.data || existing.draft) && <Button kind="plain" title={existing?.data ? 'Annuler les modifications' : 'Abandonner cette fiche'} onPress={() => void discard()} />}
            {existing?.data && <Button kind="danger" icon="trash-outline" title="Supprimer" onPress={() => void remove()} />}
          </View>
        )}
      </ScrollView>
      <View style={{ backgroundColor: C.white, borderTopWidth: 1, borderColor: C.line, paddingBottom: insets.bottom }}>
        <View style={{ flexDirection: 'row', gap: 10, padding: 12, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
          {step > 0 && <Button style={{ flex: 1 }} kind="secondary" title="Retour" onPress={() => go(step - 1)} />}
          {!last && <Button style={{ flex: 1 }} kind={existing?.data ? 'secondary' : 'primary'} title="Suivant" onPress={() => go(step + 1)} />}
          {(last || existing?.data) && <Button style={{ flex: 1 }} title="Enregistrer" busy={busy} onPress={() => void save()} />}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
