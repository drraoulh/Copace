import { View } from 'react-native';
import Svg, { Circle, Polygon, Polyline } from 'react-native-svg';
import type { LatLng } from '../core/types';
import { C } from '../ui/theme';

/** Dessine le contour, nord en haut. Fonctionne sans réseau. */
export function Shape({ points, height = 180, closed = true, here }: { points: LatLng[]; height?: number; closed?: boolean; here?: LatLng | null }) {
  const all = here ? [...points, here] : points;
  if (!all.length) return null;
  const k = Math.cos((all[0].lat * Math.PI) / 180);
  const xs = all.map((p) => p.lng * k), ys = all.map((p) => -p.lat);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const size = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY, 1e-4);
  const at = (p: LatLng) => [10 + ((p.lng * k - minX) / size) * 80, 10 + ((-p.lat - minY) / size) * 80] as const;
  const path = points.map((p) => at(p).join(',')).join(' ');
  return (
    <View style={{ height, backgroundColor: C.greenSoft, borderRadius: 10, overflow: 'hidden' }} accessibilityLabel="Dessin du contour">
      <Svg width="100%" height="100%" viewBox="0 0 100 100">
        {closed && points.length > 2
          ? <Polygon points={path} fill={C.green} fillOpacity={0.25} stroke={C.green} strokeWidth={1.5} strokeLinejoin="round" />
          : <Polyline points={path} fill="none" stroke={C.green} strokeWidth={1.5} strokeLinejoin="round" />}
        {!closed && points.map((p, i) => <Circle key={i} cx={at(p)[0]} cy={at(p)[1]} r={1.4} fill={C.green} />)}
        {here && <Circle cx={at(here)[0]} cy={at(here)[1]} r={3} fill={C.yellow} stroke={C.greenDark} strokeWidth={0.8} />}
      </Svg>
    </View>
  );
}
