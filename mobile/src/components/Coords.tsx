import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COORD_BOXES, COORD_MODES, readCoords, typedPointProblem, type CoordMode } from '../core/coords';
import { ha, plural } from '../core/format';
import { areaHa, buildPolygon, distanceM, perimeterM, polygonProblem } from '../core/geo';
import type { LatLng, PolygonValue } from '../core/types';
import { confirm } from '../ui/confirm';
import { Button, Icon, Notice, T } from '../ui/kit';
import { C } from '../ui/theme';
import { Chips, inputStyle } from './Chips';
import { Shape } from './Shape';

/** L'agent garde le même GPS toute la journée : on retient son format. */
const last: { mode: CoordMode; zone: number } = { mode: 'dd', zone: 32 };
export const showPoint = (p: LatLng) => `${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}`;

export function CoordForm({ start, title, check, onDone, onCancel, onPending }: { onPending?: (pending: boolean) => void; start?: LatLng; title: string; check?: (p: LatLng) => string | null; onDone: (p: LatLng) => void; onCancel?: () => void }) {
  const [mode, setMode] = useState<CoordMode>(start ? 'dd' : last.mode);
  const [zone, setZone] = useState(last.zone);
  const [typed, setTyped] = useState<string[]>(start ? [start.lat.toFixed(6), start.lng.toFixed(6)] : []);
  const [error, setError] = useState('');
  const pending = typed.some((t) => t?.trim());
  useEffect(() => onPending?.(pending), [pending]);
  const first = useRef<ComponentRef<typeof TextInput>>(null);
  const submit = () => {
    const p = readCoords(mode, typed, zone);
    const problem = typeof p === 'string' ? p : check?.(p) ?? '';
    setError(problem);
    if (problem || typeof p === 'string') return;
    onDone(p);
    setTyped([]);
    first.current?.focus();
  };
  let i = 0;
  return (
    <View style={{ gap: 10 }}>
      <T kind="muted">Choisissez la même écriture que sur l’écran du GPS. Le GPS doit être réglé sur WGS 84.</T>
      <Chips options={COORD_MODES} isOn={(v) => v === mode} onPress={(v) => { setMode(last.mode = v as CoordMode); setTyped([]); setError(''); }} />
      {mode === 'utm' && <Chips options={[{ value: '32', label: 'Zone 32 N' }, { value: '33', label: 'Zone 33 N' }]} isOn={(v) => +v === zone} onPress={(v) => setZone(last.zone = +v)} />}
      {COORD_BOXES[mode].map((row) => (
        <View key={row[0].title} style={{ gap: 4 }}>
          <T kind="strong">{row[0].title.split(',')[0]}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {row.map((box) => {
              const at = i++;
              return (
                <View key={box.title} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <TextInput ref={at === 0 ? first : undefined} style={[inputStyle, { flex: 1, minWidth: 0, paddingHorizontal: 10 }]} accessibilityLabel={box.title} keyboardType="decimal-pad"
                    value={typed[at] ?? ''} onChangeText={(t) => { const next = [...typed]; next[at] = t; setTyped(next); setError(''); }} />
                  <T kind="muted">{box.unit}</T>
                </View>
              );
            })}
          </View>
        </View>
      ))}
      {!!error && <T style={{ color: C.red }}>{error}</T>}
      <Button title={title} icon="checkmark" onPress={submit} />
      {onCancel && <Button kind="plain" title="Annuler" onPress={onCancel} />}
    </View>
  );
}

const Small = ({ icon, label, onPress }: { icon: 'pencil-outline' | 'trash-outline'; label: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}>
    <Icon name={icon} size={20} color={icon === 'trash-outline' ? C.red : C.green} />
  </Pressable>
);

type Props = { start: LatLng[]; onDone: (v: PolygonValue) => void; onClose: () => void };

function Screen({ start, onDone, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [points, setPoints] = useState(start);
  const [edit, setEdit] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const problem = polygonProblem(points);
  const crossed = points.length >= 3 && problem;
  const save = (p: LatLng) => {
    setPoints(edit === null ? [...points, p] : points.map((o, i) => (i === edit ? p : o)));
    setEdit(null);
  };
  const close = async () => {
    if ((points === start && !pending) || (await confirm('Quitter la saisie ?', 'Vos changements seront perdus.', 'Quitter', true))) onClose();
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16 }}>
        <T kind="h2">Points du contour</T>
        <Button kind="plain" title="Fermer" onPress={() => void close()} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ padding: 16, gap: 14, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        <T kind="h2">{edit === null ? `Point ${points.length + 1}` : `Corriger le point ${edit + 1}`}</T>
        <CoordForm key={edit ?? 'new'} start={edit === null ? undefined : points[edit]} title={edit === null ? 'Ajouter ce point' : 'Corriger ce point'}
          onPending={setPending} check={(p) => typedPointProblem(points.filter((_, i) => i !== edit), p)} onDone={save} onCancel={edit === null ? undefined : () => setEdit(null)} />
        {points.length > 0 && <Shape points={points} closed={points.length > 2} height={220} />}
        {points.length > 0 && <T kind="strong">{plural(points.length, 'point')}, {ha(areaHa(points))}, {Math.round(perimeterM(points))} m de tour</T>}
        {points.map((p, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: C.line }}>
            <View style={{ flex: 1 }}>
              <T><T kind="strong">{i + 1}.</T> {showPoint(p)}</T>
              {i > 0 && <T kind="muted">à {Math.round(distanceM(points[i - 1], p))} m du point {i}</T>}
            </View>
            <Small icon="pencil-outline" label={`Corriger le point ${i + 1}`} onPress={() => setEdit(i)} />
            <Small icon="trash-outline" label={`Retirer le point ${i + 1}`} onPress={() => { setEdit(null); setPoints(points.filter((_, j) => j !== i)); }} />
          </View>
        ))}
        {crossed && <Notice kind="error">{/croise/.test(problem) ? 'Le contour se croise. Tapez les points dans l’ordre, en faisant le tour du champ, et vérifiez les chiffres.' : problem}</Notice>}
        {points.length < 3 && <T kind="muted">Tapez les points dans l’ordre, en faisant le tour du champ. Il en faut au moins 3.</T>}
        {pending && points.length >= 3 && <T kind="muted">Un point est tapé mais pas encore validé. Validez-le ou effacez-le pour terminer.</T>}
        <Button title="Terminer le contour" icon="checkmark" disabled={!!problem || edit !== null || pending} onPress={() => onDone(buildPolygon(points, 'saisie'))} />
      </ScrollView>
    </View>
  );
}

export const TypedContour = ({ visible, ...rest }: Props & { visible: boolean }) => (
  <Modal visible={visible} animationType="slide" onRequestClose={() => {}}>{visible && <Screen {...rest} />}</Modal>
);
