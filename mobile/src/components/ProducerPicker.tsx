import { useMemo, useState } from 'react';
import { FlatList, TextInput, View } from 'react-native';
import { norm, plural } from '../core/format';
import type { Rec } from '../core/types';
import { useRepo } from '../data/session';
import { nameOf } from '../data/links';
import { Empty, Row, StatusTag } from '../ui/kit';
import { C } from '../ui/theme';
import { inputStyle } from './Field';

export function ProducerList({ onPick, savedOnly }: { onPick: (r: Rec) => void; savedOnly?: boolean }) {
  const repo = useRepo();
  const version = repo.getVersion();
  const [q, setQ] = useState('');
  const { rows, plots } = useMemo(() => {
    const plots = new Map<string, number>();
    for (const p of repo.list('plot')) if (p.data) plots.set(p.parentId!, (plots.get(p.parentId!) ?? 0) + 1);
    const words = norm(q).split(' ').filter(Boolean);
    const rows = repo.list('producer')
      .filter((r) => !savedOnly || r.data)
      .filter((r) => {
        const v = r.draft ?? r.data!;
        const hay = norm([v.nom, v.village, v.secteur, v.codeExterne, v.telephone].join(' '));
        return words.every((w) => hay.includes(w));
      })
      .sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'fr'));
    return { rows, plots };
  }, [repo, version, q, savedOnly]);
  return (
    <View style={{ flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
      <View style={{ padding: 16, gap: 8 }}>
        <TextInput style={inputStyle} value={q} onChangeText={setQ} placeholder="Nom, village, téléphone ou code" accessibilityLabel="Rechercher un producteur" placeholderTextColor={C.muted} autoCorrect={false} />
      </View>
      <FlatList
        data={rows} keyExtractor={(r) => r.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 100 }}
        ListEmptyComponent={<View style={{ padding: 16 }}><Empty>{q ? 'Aucun producteur ne correspond à cette recherche.' : 'Aucun producteur pour le moment.'}</Empty></View>}
        renderItem={({ item }) => {
          const v = item.draft ?? item.data!;
          return <Row title={nameOf(item)} sub={[v.village, v.secteur, plural(plots.get(item.id) ?? 0, 'parcelle')].filter(Boolean).join(', ')} badge={<StatusTag rec={item} />} onPress={() => onPick(item)} />;
        }}
      />
    </View>
  );
}
