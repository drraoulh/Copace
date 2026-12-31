import { useKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ha, plural } from '../core/format';
import { acceptPoint, areaHa, buildPolygon, distanceM, MAX_ACCURACY_M, perimeterM, polygonProblem } from '../core/geo';
import type { LatLng, PolygonValue } from '../core/types';
import { confirm } from '../ui/confirm';
import { Button, Notice, T } from '../ui/kit';
import { C } from '../ui/theme';
import { Shape } from './Shape';

export const toLatLng = ({ coords }: Location.LocationObject): LatLng => ({ lat: coords.latitude, lng: coords.longitude, acc: coords.accuracy });

function Screen({ onDone, onClose }: { onDone: (v: PolygonValue) => void; onClose: () => void }) {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const [points, setPoints] = useState<LatLng[]>([]);
  const [here, setHere] = useState<LatLng | null>(null);
  const [walking, setWalking] = useState(false);
  const [walked, setWalked] = useState(false);
  const [error, setError] = useState('');
  const walkingRef = useRef(false);
  walkingRef.current = walking;

  useEffect(() => {
    let sub: Location.LocationSubscription | undefined;
    let closed = false;
    (async () => {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) return setError('Autorisez la localisation dans les réglages du téléphone pour tracer la parcelle.');
      const s = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 1 },
        (loc) => {
          const p = toLatLng(loc);
          setHere(p);
          if (walkingRef.current) setPoints((old) => (acceptPoint(old[old.length - 1], p) ? [...old, p] : old));
        },
      );
      if (closed) s.remove(); else sub = s;
    })().catch(() => setError('Le GPS ne répond pas. Vérifiez qu’il est activé.'));
    return () => { closed = true; sub?.remove(); };
  }, []);

  const precise = here?.acc != null && here.acc <= MAX_ACCURACY_M;
  const problem = polygonProblem(points);
  const last = points[points.length - 1];
  const canAdd = precise && !walking && (!last || distanceM(last, here!) >= 1);
  const close = async () => {
    if (!points.length || (await confirm('Quitter le tracé ?', 'Les points relevés seront perdus.', 'Quitter', true))) onClose();
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16 }}>
        <T kind="h2">Contour de la parcelle</T>
        <Button kind="plain" title="Fermer" onPress={() => void close()} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        {error ? <Notice kind="error">{error}</Notice> : (
          <Notice kind={precise ? 'info' : 'warn'} title={here?.acc != null ? `Précision GPS : ${Math.round(here.acc)} m` : 'Recherche du GPS'}>
            {precise ? 'Le signal est bon.' : `Attendez une précision de ${MAX_ACCURACY_M} m ou mieux, à ciel ouvert si possible.`}
          </Notice>
        )}
        <Shape points={points} here={precise ? here : null} closed={!walking && points.length > 2} height={260} />
        <T kind="strong">{plural(points.length, 'point')}, {ha(areaHa(points))}, {Math.round(perimeterM(points))} m de tour</T>
        <Button title={walking ? 'Arrêter la marche' : 'Marcher autour du champ'} icon={walking ? 'pause' : 'walk-outline'} disabled={!walking && !precise}
          onPress={() => { setWalking(!walking); setWalked(true); }} />
        <Button title="Ajouter un point ici" icon="location-outline" kind="secondary" disabled={!canAdd} onPress={() => setPoints([...points, here!])} />
        <Button title="Retirer le dernier point" icon="arrow-undo-outline" kind="plain" disabled={!points.length || walking} onPress={() => setPoints(points.slice(0, -1))} />
        {points.length >= 3 && !walking && problem && <Notice kind="error">{problem}</Notice>}
        <Button title="Terminer le contour" icon="checkmark" disabled={walking || !!problem} onPress={() => onDone(buildPolygon(points, walked ? 'marche' : 'points'))} />
        <T kind="muted">Gardez l’écran allumé pendant la marche.</T>
      </ScrollView>
    </View>
  );
}

export const Tracer = ({ visible, ...rest }: { visible: boolean; onDone: (v: PolygonValue) => void; onClose: () => void }) => (
  <Modal visible={visible} animationType="slide" onRequestClose={() => {}}>{visible && <Screen {...rest} />}</Modal>
);
