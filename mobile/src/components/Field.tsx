import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { frToIso, ha, isoToFr, maskDate, norm, parseNumber } from '../core/format';
import type { GpsValue, PhotoValue, PolygonValue, SignatureValue, Values } from '../core/types';
import { keepPhoto } from '../data/photos';
import { optionsOf, type Ctx, type Field, type Option } from '../forms/engine';
import { Button, Icon, T } from '../ui/kit';
import { confirm } from '../ui/confirm';
import { C } from '../ui/theme';
import { Photo } from './Photo';
import { Shape } from './Shape';
import { SignaturePad, SignatureView } from './Signature';
import { Tracer, toLatLng } from './Tracer';

type Props = { field: Field; values: Values; ctx: Ctx; error?: string; set: (v: unknown) => void };
type Inner = Omit<Props, 'error'>;

/** Garde le texte tapé tant qu'il n'est pas complet (ex. « 12/0 » ou « 3, »). */
function useTyped(value: unknown, show: (v: unknown) => string, read: (s: string) => unknown) {
  const [raw, setRaw] = useState(() => show(value));
  useEffect(() => { if (read(raw) !== value) setRaw(show(value)); }, [value]);
  return [raw, setRaw] as const;
}

function NumberInput({ field, values, set }: Inner) {
  const read = (s: string) => (s.trim() === '' ? undefined : parseNumber(s) ?? s);
  const [raw, setRaw] = useTyped(values[field.key], (v) => (v == null ? '' : String(v).replace('.', ',')), read);
  const unit = field.type === 'number' ? field.unit : undefined;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <TextInput style={[inputStyle, { flex: 1 }]} accessibilityLabel={field.label} keyboardType={field.type === 'number' && field.integer ? 'number-pad' : 'decimal-pad'} value={raw} onChangeText={(s) => { setRaw(s); set(read(s)); }} />
      {!!unit && <T kind="muted">{unit}</T>}
    </View>
  );
}

function DateInput({ field, values, set }: Inner) {
  const read = (s: string) => (s === '' ? undefined : frToIso(s) ?? s);
  const [raw, setRaw] = useTyped(values[field.key], (v) => isoToFr(v) || String(v ?? ''), read);
  return <TextInput style={inputStyle} accessibilityLabel={field.label} keyboardType="number-pad" placeholder="JJ/MM/AAAA" placeholderTextColor={C.muted} maxLength={10} value={raw}
    onChangeText={(s) => { const m = maskDate(s); setRaw(m); set(read(m)); }} />;
}

function Chips({ options, isOn, onPress, multi }: { options: Option[]; isOn: (v: string) => boolean; onPress: (v: string) => void; multi?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const on = isOn(o.value);
        return (
          <Pressable key={o.value} onPress={() => onPress(o.value)} accessibilityRole={multi ? 'checkbox' : 'radio'} accessibilityLabel={o.label} accessibilityState={{ checked: on }} aria-checked={on} style={[s.chip, on && s.chipOn]}>
            {on && <Icon name="checkmark" size={18} color={C.white} />}
            <T style={[{ flexShrink: 1 }, on && { color: C.white, fontWeight: '600' }]}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

const toggle = (on: string[], v: string) => (on.includes(v) ? on.filter((x) => x !== v) : [...on, v]);

function Select({ field, values, ctx, set }: Inner) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const options = optionsOf(field, values, ctx);
  const value = values[field.key];
  if (!options.length) return <T kind="muted">Aucun choix disponible pour le moment.</T>;
  const multi = field.type === 'multi';
  const chosen = multi ? ((value as string[]) ?? []) : [];
  const isOn = (v: string) => (multi ? chosen.includes(v) : v === value);
  if (multi && options.length <= 12) return <Chips multi options={options} isOn={isOn} onPress={(v) => set(toggle(chosen, v))} />;
  if (options.length <= 6) return <Chips options={options} isOn={(v) => v === value} onPress={(v) => set(v === value && !field.required ? undefined : v)} />;
  const pick = (v: string) => {
    if (multi) return set(toggle(chosen, v));
    set(v); setOpen(false); setQ(''); };
  return (
    <>
      <Pressable style={[inputStyle, s.select]} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={field.label}>
        <T style={!value && { color: C.muted }}>{multi ? (chosen.length ? `${chosen.length} choisi${chosen.length > 1 ? 's' : ''}` : 'Choisir') : options.find((o) => o.value === value)?.label ?? 'Choisir'}</T>
        <Icon name="chevron-down" size={18} color={C.muted} />
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: C.white, paddingTop: insets.top }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16 }}>
            <T kind="h2" style={{ flex: 1 }}>{field.label}</T>
            <Button kind="plain" title={multi ? 'Terminé' : 'Fermer'} onPress={() => { setOpen(false); setQ(''); }} />
          </View>
          {options.length > 12 && <TextInput style={[inputStyle, { margin: 16 }]} value={q} onChangeText={setQ} placeholder="Rechercher" accessibilityLabel="Rechercher" placeholderTextColor={C.muted} />}
          <FlatList data={options.filter((o) => norm(o.label).includes(norm(q)))} keyExtractor={(o) => o.value} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
            renderItem={({ item }) => (
              <Pressable style={s.option} onPress={() => pick(item.value)} accessibilityRole={multi ? 'checkbox' : 'button'} accessibilityState={{ checked: isOn(item.value) }} aria-checked={multi ? isOn(item.value) : undefined}>
                <T style={{ flex: 1 }}>{item.label}</T>
                {isOn(item.value) && <Icon name="checkmark" color={C.green} />}
              </Pressable>
            )} />
        </View>
      </Modal>
    </>
  );
}

function PhotoInput({ field, values, set }: Inner) {
  const value = values[field.key] as PhotoValue | undefined;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const take = async (camera: boolean) => {
    setError('');
    setBusy(true);
    try {
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return setError('Autorisez l’appareil photo dans les réglages du téléphone.');
      const res = await (camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync)({ mediaTypes: ['images'], quality: 1 });
      if (res.canceled) return;
      const { uri, width, height } = res.assets[0];
      const ctx = ImageManipulator.manipulate(uri);
      if (Math.max(width, height) > 1280) ctx.resize(width > height ? { width: 1280 } : { height: 1280 });
      const small = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.7 });
      set(await keepPhoto(small.uri));
    } catch {
      setError('La photo n’a pas pu être enregistrée. Réessayez.');
    } finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 10 }}>
      {value && <Photo value={value} label={field.label} style={{ width: '100%', height: 200, borderRadius: 10, backgroundColor: C.line }} />}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button style={{ flex: 1 }} kind="secondary" icon="camera-outline" title={value ? 'Reprendre' : 'Photo'} busy={busy} onPress={() => void take(true)} />
        <Button style={{ flex: 1 }} kind="secondary" icon="images-outline" title="Galerie" disabled={busy} onPress={() => void take(false)} />
      </View>
      {value && <Button kind="plain" title="Retirer la photo" onPress={() => set(undefined)} />}
      {!!error && <T style={{ color: C.red }}>{error}</T>}
    </View>
  );
}

function GpsInput({ field, values, set }: Inner) {
  const value = values[field.key] as GpsValue | undefined;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const locate = async () => {
    setBusy(true);
    setError('');
    try {
      if (!(await Location.requestForegroundPermissionsAsync()).granted) return setError('Autorisez la localisation dans les réglages du téléphone.');
      const timeout = new Promise<never>((_, no) => setTimeout(() => no(new Error()), 45_000));
      const loc = await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest }), timeout]);
      set({ ...toLatLng(loc), alt: loc.coords.altitude, at: new Date().toISOString() } satisfies GpsValue);
    } catch {
      setError('Position introuvable. Allez à ciel ouvert, puis réessayez.');
    } finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 8 }}>
      {value && <T>{value.lat.toFixed(6)}, {value.lng.toFixed(6)}{value.acc != null ? ` (à ${Math.round(value.acc)} m près)` : ''}{value.alt != null ? `, altitude ${Math.round(value.alt)} m` : ''}</T>}
      <Button kind="secondary" icon="locate-outline" title={value ? 'Relever à nouveau' : 'Relever ma position'} busy={busy} onPress={() => void locate()} />
      {!!error && <T style={{ color: C.red }}>{error}</T>}
    </View>
  );
}

function PolygonInput({ field, values, set }: Inner) {
  const value = values[field.key] as PolygonValue | undefined;
  const [open, setOpen] = useState(false);
  const start = async () => {
    if (!value || (await confirm('Refaire le tracé ?', 'Le contour actuel sera remplacé quand vous aurez terminé.', 'Refaire'))) setOpen(true);
  };
  return (
    <View style={{ gap: 8 }}>
      {value && <Shape points={value.points} />}
      {value && <T kind="strong">{ha(value.areaHa)}, {value.perimeterM} m de tour</T>}
      <Button kind="secondary" icon="walk-outline" title={value ? 'Refaire le tracé' : 'Tracer le contour'} onPress={() => void start()} />
      <Tracer visible={open} onClose={() => setOpen(false)} onDone={(v) => { set(v); setOpen(false); }} />
    </View>
  );
}

function SignatureInput({ field, values, set }: Inner) {
  const value = values[field.key] as SignatureValue | undefined;
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      {value && <SignatureView value={value} />}
      <Button kind="secondary" icon="pencil-outline" title={value ? 'Signer à nouveau' : 'Signer'} onPress={() => setOpen(true)} />
      <SignaturePad visible={open} onClose={() => setOpen(false)} onDone={set} />
    </View>
  );
}

function Control(p: Inner) {
  const { field, values, ctx, set } = p;
  const value = values[field.key];
  switch (field.type) {
    case 'number': return <NumberInput {...p} />;
    case 'date': return <DateInput {...p} />;
    case 'select': return <Select {...p} />;
    case 'multi': return <Select {...p} />;
    case 'yesno': return <Chips options={[{ value: 'oui', label: 'Oui' }, { value: 'non', label: 'Non' }]} isOn={(v) => value === (v === 'oui')} onPress={(v) => set(value === (v === 'oui') && !field.required ? undefined : v === 'oui')} />;
    case 'photo': return <PhotoInput {...p} />;
    case 'gps': return <GpsInput {...p} />;
    case 'polygon': return <PolygonInput {...p} />;
    case 'signature': return <SignatureInput {...p} />;
    case 'computed': return <T kind="h2" style={{ color: C.green }}>{field.compute(values, ctx)}</T>;
    default: return (
      <TextInput style={[inputStyle, field.type === 'longtext' && { minHeight: 100, paddingTop: 12, textAlignVertical: 'top' }]} accessibilityLabel={field.label}
        multiline={field.type === 'longtext'} value={String(value ?? '')} keyboardType={field.type === 'phone' ? 'phone-pad' : 'default'}
        onChangeText={(t) => set(field.type === 'phone' ? t.replace(/\D/g, '').slice(0, 9) || undefined : t || undefined)} />
    );
  }
}

export function FieldView(p: Props) {
  const { field, error, values } = p;
  if (field.type === 'computed' && !field.compute(values, p.ctx)) return null;
  return (
    <View style={{ gap: 6 }}>
      <T kind="strong">{field.label}{field.required ? ' *' : ''}</T>
      {!!field.help && <T kind="muted">{field.help}</T>}
      <Control {...p} />
      {!!error && <T style={{ color: C.red }}>{error}</T>}
    </View>
  );
}

const s = StyleSheet.create({
  input: { minHeight: 50, borderWidth: 1.5, borderColor: C.line, borderRadius: 10, backgroundColor: C.white, paddingHorizontal: 14, fontSize: 16, color: C.ink },
  select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  option: { minHeight: 54, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  chip: { minHeight: 46, maxWidth: '100%', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipOn: { backgroundColor: C.green, borderColor: C.green },
});
export const inputStyle = s.input;
