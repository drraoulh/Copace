import { Pressable, StyleSheet, View } from 'react-native';
import type { Option } from '../forms/engine';
import { Icon, T } from '../ui/kit';
import { C } from '../ui/theme';

export function Chips({ options, isOn, onPress, multi }: { options: Option[]; isOn: (v: string) => boolean; onPress: (v: string) => void; multi?: boolean }) {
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

const s = StyleSheet.create({
  input: { minHeight: 50, borderWidth: 1.5, borderColor: C.line, borderRadius: 10, backgroundColor: C.white, paddingHorizontal: 14, fontSize: 16, color: C.ink },
  chip: { minHeight: 46, maxWidth: '100%', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipOn: { backgroundColor: C.green, borderColor: C.green },
});
export const inputStyle = s.input;
