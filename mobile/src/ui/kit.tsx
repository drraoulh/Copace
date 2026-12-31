import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import type { Rec } from '../core/types';
import { C } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export const Icon = ({ name, size = 22, color = C.ink }: { name: IconName; size?: number; color?: string }) => (
  <Ionicons name={name} size={size} color={color} />
);

export const T = ({ children, style, kind = 'body' }: { children: ReactNode; style?: StyleProp<TextStyle>; kind?: keyof typeof text }) => (
  <Text style={[text[kind], style]}>{children}</Text>
);

type ButtonProps = {
  title: string; onPress: () => void; icon?: IconName; kind?: 'primary' | 'secondary' | 'danger' | 'plain';
  disabled?: boolean; busy?: boolean; style?: StyleProp<ViewStyle>;
};
export function Button({ title, onPress, icon, kind = 'primary', disabled, busy, style }: ButtonProps) {
  const fg = kind === 'primary' ? C.white : kind === 'danger' ? C.red : C.green;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: !!disabled || !!busy }} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [s.btn, kind === 'primary' && s.primary, kind === 'secondary' && s.secondary, kind === 'danger' && s.danger,
        (disabled || busy) && { opacity: 0.5 }, pressed && { opacity: 0.75 }, style]}
    >
      {busy ? <ActivityIndicator color={fg} /> : icon && <Icon name={icon} size={20} color={fg} />}
      <Text style={[s.btnText, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

export const Card = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.card, style]}>{children}</View>;

export function Row({ title, sub, right, onPress, icon, badge }: {
  title: string; sub?: string; right?: string; onPress?: () => void; icon?: IconName; badge?: ReactNode;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} style={({ pressed }) => [s.row, pressed && { backgroundColor: C.greenSoft }]}>
      {icon && <Icon name={icon} color={C.green} />}
      <View style={{ flex: 1, gap: 2 }}>
        <T kind="strong">{title}</T>
        {!!sub && <T kind="muted">{sub}</T>}
        {badge}
      </View>
      {!!right && <T kind="strong">{right}</T>}
      {onPress && <Icon name="chevron-forward" size={18} color={C.muted} />}
    </Pressable>
  );
}

const STATUS = {
  draft: { label: 'À terminer', icon: 'create-outline', color: C.amber },
  pending: { label: 'À envoyer', icon: 'cloud-upload-outline', color: C.muted },
  synced: { label: 'Envoyée', icon: 'checkmark-circle', color: C.green },
  error: { label: 'Refusée', icon: 'alert-circle', color: C.red },
  conflict: { label: 'Deux versions', icon: 'git-compare-outline', color: C.red },
} as const;
export const isDraft = (r: Rec) => r.status === 'draft' || r.draft !== null;
export function StatusTag({ rec }: { rec: Rec }) {
  const st = STATUS[rec.draft && rec.status !== 'conflict' && rec.status !== 'error' ? 'draft' : rec.status];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icon name={st.icon} size={15} color={st.color} />
      <Text style={{ fontSize: 14, color: st.color }}>{st.label}</Text>
    </View>
  );
}

export function Notice({ kind, title, children }: { kind: 'info' | 'warn' | 'error'; title?: string; children?: ReactNode }) {
  const [bg, fg, icon] = kind === 'error' ? [C.redSoft, C.red, 'alert-circle'] as const
    : kind === 'warn' ? [C.yellowSoft, C.amber, 'warning'] as const : [C.greenSoft, C.green, 'information-circle'] as const;
  return (
    <View style={[s.notice, { backgroundColor: bg }]} accessibilityRole={kind === 'error' ? 'alert' : undefined}>
      <Icon name={icon} color={fg} />
      <View style={{ flex: 1, gap: 4 }}>
        {!!title && <T kind="strong">{title}</T>}
        {typeof children === 'string' ? <T>{children}</T> : children}
      </View>
    </View>
  );
}

export const Section = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <View style={{ gap: 8 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40 }}>
      <T kind="h2">{title}</T>
      {action}
    </View>
    {children}
  </View>
);
export const Empty = ({ children }: { children: string }) => <T kind="muted" style={{ paddingVertical: 12 }}>{children}</T>;
export const List = ({ children }: { children: ReactNode }) => <View style={s.list}>{children}</View>;

const text = StyleSheet.create({
  h1: { fontSize: 26, fontWeight: '700', color: C.ink },
  h2: { fontSize: 19, fontWeight: '700', color: C.ink },
  body: { fontSize: 16, lineHeight: 23, color: C.ink },
  strong: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: C.ink },
  muted: { fontSize: 15, lineHeight: 21, color: C.muted },
});
const s = StyleSheet.create({
  btn: { minHeight: 50, borderRadius: 10, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnText: { fontSize: 16, fontWeight: '600' },
  primary: { backgroundColor: C.green },
  secondary: { backgroundColor: C.white, borderWidth: 1.5, borderColor: C.green },
  danger: { backgroundColor: C.white, borderWidth: 1.5, borderColor: C.red },
  card: { backgroundColor: C.white, borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 16, gap: 10 },
  list: { backgroundColor: C.white, borderRadius: 12, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  row: { minHeight: 60, backgroundColor: C.white, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  notice: { borderRadius: 10, padding: 14, flexDirection: 'row', gap: 10 },
});
