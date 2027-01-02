import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { norm, plural } from '../core/format';
import type { Rec } from '../core/types';
import { useRepo } from '../data/session';
import { nameOf } from '../data/links';
import { Empty, Row, StatusTag } from '../ui/kit';
import { C } from '../ui/theme';
import { inputStyle } from './Chips';

const FILTERS = [['tous', 'Tous'], ['sansParcelle', 'Sans parcelle'], ['sansContour', 'Sans contour']] as const;

export function ProducerList({ onPick, savedOnly, filters, filter }: { onPick: (r: Rec) => void; savedOnly?: boolean; filters?: boolean; filter?: string }) {
  const repo = useRepo();
  const version = repo.getVersion();
  const [q, setQ] = useState('');
  const [only, setOnly] = useState(filter ?? 'tous');
  const { rows, plots } = useMemo(() => {
    const plots = new Map<string, number>();
    const open = new Set<string>();
    for (const p of repo.list('plot')) {
      if (!p.data) continue;
      plots.set(p.parentId!, (plots.get(p.parentId!) ?? 0) + 1);
      if (!p.data.contour) open.add(p.parentId!);
    }
    const words = norm(q).split(' ').filter(Boolean);
    const rows = repo.list('producer')
      .filter((r) => !savedOnly || r.data)
      .filter((r) => (only === 'sansParcelle' ? !plots.has(r.id) : only === 'sansContour' ? open.has(r.id) : true))
      .filter((r) => {
        const v = r.draft ?? r.data!;
        const hay = norm([v.nom, v.village, v.secteur, v.codeExterne, v.telephone].join(' '));
        return words.every((w) => hay.includes(w));
      })
      .sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'fr'));
    return { rows, plots };
  }, [repo, version, q, savedOnly, only]);
  return (
    <View style={{ flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
      <View style={{ padding: 16, gap: 8 }}>
        <TextInput style={inputStyle} value={q} onChangeText={setQ} placeholder="Nom, village, téléphone ou code" accessibilityLabel="Rechercher un producteur" placeholderTextColor={C.muted} autoCorrect={false} />
        {filters && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{FILTERS.map(([k, label]) => (
            <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: only === k }} onPress={() => setOnly(k)}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: only === k ? C.green : C.line, backgroundColor: only === k ? C.greenSoft : C.white }}>
              <Text style={{ fontSize: 15, fontWeight: only === k ? '600' : '400', color: only === k ? C.green : C.ink }}>{label}</Text>
            </Pressable>
          ))}</View>
        )}
      </View>
      <FlatList
        data={rows} keyExtractor={(r) => r.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 100 }}
        ListEmptyComponent={<View style={{ padding: 16 }}><Empty>{q || only !== 'tous' ? 'Aucun producteur ne correspond.' : 'Aucun producteur pour le moment.'}</Empty></View>}
        renderItem={({ item }) => {
          const v = item.draft ?? item.data!;
          return <Row title={nameOf(item)} sub={[v.village, v.secteur, plural(plots.get(item.id) ?? 0, 'parcelle')].filter(Boolean).join(', ')} badge={<StatusTag rec={item} />} onPress={() => onPick(item)} />;
        }}
      />
    </View>
  );
}
