import { useMemo, useRef, useState } from 'react';
import { Modal, PanResponder, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import type { SignatureValue } from '../core/types';
import { Button, T } from '../ui/kit';
import { C } from '../ui/theme';

export const SignatureView = ({ value, height = 110 }: { value: SignatureValue; height?: number }) => (
  <View style={{ height, backgroundColor: C.white, borderRadius: 10, borderWidth: 1, borderColor: C.line }} accessibilityLabel="Signature">
    <Svg width="100%" height="100%" viewBox={`0 0 ${value.width} ${value.height}`}>
      {value.paths.map((d, i) => <Path key={i} d={d} fill="none" stroke={C.ink} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />)}
    </Svg>
  </View>
);

export function SignaturePad({ visible, onDone, onClose }: { visible: boolean; onDone: (v: SignatureValue) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [paths, setPaths] = useState<string[]>([]);
  const [live, setLive] = useState('');
  const current = useRef('');
  const size = useRef({ width: 1, height: 1 });
  const pan = useMemo(() => {
    const at = (e: { nativeEvent: { locationX: number; locationY: number } }) => `${Math.round(e.nativeEvent.locationX)} ${Math.round(e.nativeEvent.locationY)}`;
    const end = () => {
      const d = current.current;
      current.current = '';
      setLive('');
      if (d.includes('L')) setPaths((p) => [...p, d]);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => { current.current = `M${at(e)}`; },
      onPanResponderMove: (e) => { current.current += ` L${at(e)}`; setLive(current.current); },
      onPanResponderRelease: end,
      onPanResponderTerminate: end,
    });
  }, []);
  const close = () => { setPaths([]); onClose(); };
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: C.bg, padding: 16, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16, gap: 12 }}>
        <T kind="h2">Signez avec le doigt</T>
        <View {...pan.panHandlers} onLayout={(e) => { size.current = e.nativeEvent.layout; }} accessibilityLabel="Zone de signature"
          style={[{ flex: 1, maxHeight: 420, backgroundColor: C.white, borderRadius: 12, borderWidth: 1.5, borderColor: C.green, overflow: 'hidden' }, { touchAction: 'none', userSelect: 'none' } as object]}>
          <Svg width="100%" height="100%" style={{ pointerEvents: 'none' }}>
            {[...paths, live].filter(Boolean).map((d, i) => <Path key={i} d={d} fill="none" stroke={C.ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />)}
          </Svg>
        </View>
        <Button title="Valider la signature" disabled={!paths.length} onPress={() => {
          onDone({ paths, width: Math.round(size.current.width), height: Math.round(size.current.height), at: new Date().toISOString() });
          close();
        }} />
        <View style={{ flexDirection: 'row' }}>
          <Button style={{ flex: 1 }} title="Recommencer" kind="plain" onPress={() => setPaths([])} />
          <Button style={{ flex: 1 }} title="Annuler" kind="plain" onPress={close} />
        </View>
      </View>
    </Modal>
  );
}
