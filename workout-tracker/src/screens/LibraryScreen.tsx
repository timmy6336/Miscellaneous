// Browse all exercises by muscle group.

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ExerciseRow } from '../components/ExercisePicker';
import { Chip } from '../components/ui';
import { MUSCLE_GROUPS, searchExercises } from '../exercises';
import { stretchType } from '../stretching';
import { useStore } from '../store';

export function LibraryScreen({ onOpen }: { onOpen: (id: string) => void }) {
  const { t, library, workouts } = useStore();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const [mine, setMine] = useState(false);
  const [kind, setKind] = useState<null | 'stretch' | 'yoga'>(null);
  const done = useMemo(() => new Set(workouts.flatMap((w) => w.exercises.map((e) => e.exerciseId))), [workouts]);
  const results = useMemo(() => {
    const gm = MUSCLE_GROUPS.find((g) => g.label === group)?.muscles;
    let list = searchExercises(query, library);
    if (!query.trim() && gm) list = library.filter((e) => e.primary.some((m) => gm.includes(m)) && e.category !== 'stretching');
    else if (gm) list = list.filter((e) => e.primary.some((m) => gm.includes(m)));
    if (kind) {
      const pool = query.trim() ? searchExercises(query, library.filter((e) => (kind === 'yoga' ? e.origin === 'yoga' : stretchType(e) != null))) : library;
      list = pool.filter((e) => (kind === 'yoga' ? e.origin === 'yoga' : stretchType(e) != null) && (!gm || e.primary.some((m) => gm.includes(m))));
    }
    if (mine) list = (query.trim() || gm ? list : library).filter((e) => done.has(e.id) || e.source);
    return list.slice(0, 150);
  }, [query, group, library, mine, done, kind]);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: 16, paddingBottom: 0 }}>
        <Text style={[styles.h1, { color: t.text }]}>Exercises</Text>
        <View style={[styles.search, { backgroundColor: t.card }]}>
          <Ionicons name="search" size={18} color={t.faint} />
          <TextInput value={query} onChangeText={setQuery} placeholder={`Search ${library.length} exercises`} placeholderTextColor={t.faint} style={{ flex: 1, color: t.text, fontSize: 16, paddingVertical: 11 }} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 12 }}>
          <Chip t={t} label="★ Mine" on={mine} onPress={() => setMine(!mine)} />
          <Chip t={t} label="🧘 Stretches" on={kind === 'stretch'} onPress={() => setKind(kind === 'stretch' ? null : 'stretch')} />
          <Chip t={t} label="🕉️ Yoga" on={kind === 'yoga'} onPress={() => setKind(kind === 'yoga' ? null : 'yoga')} />
          {MUSCLE_GROUPS.map((g) => (
            <Chip key={g.label} t={t} label={g.label} on={group === g.label} onPress={() => setGroup(group === g.label ? null : g.label)} />
          ))}
        </ScrollView>
      </View>
      <FlatList
        data={results}
        keyExtractor={(e) => e.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
        renderItem={({ item }) => <ExerciseRow t={t} e={item} onPress={() => onOpen(item.id)} />}
        ListEmptyComponent={<Text style={{ color: t.muted, marginTop: 20, textAlign: 'center' }}>{mine ? 'Exercises you’ve done or added show up here.' : 'No matches.'}</Text>}
        ListFooterComponent={<Text style={{ color: t.faint, fontSize: 12, marginTop: 16, textAlign: 'center' }}>Exercise data: Free Exercise DB (public domain), everkinetic (CC BY-SA 4.0), yoga-api by Alexandre Cumplido Bou (MIT) and wger.de</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 30, fontWeight: '800', marginTop: 4, marginBottom: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, paddingHorizontal: 12 },
});
