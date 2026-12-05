// Full-screen picker: search the library, look up online (wger), or make your own exercise.

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isAvailable, substitutes } from '../equipment';
import { customExercise, imageUrls, MUSCLE_GROUPS, MUSCLE_LABEL, searchExercises } from '../exercises';
import { useStore } from '../store';
import { Theme } from '../theme';
import { Exercise, Muscle } from '../types';
import { fetchWgerExercise, searchWger, WgerHit } from '../wger';
import { Button, Chip } from './ui';

export function ExercisePicker({
  visible,
  onClose,
  onPick,
  title = 'Add exercise',
  replacing = null,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (e: Exercise) => void;
  title?: string;
  /** When swapping: exercises for the same muscles come first. */
  replacing?: Exercise | null;
}) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {visible && <Body onClose={onClose} onPick={onPick} title={title} replacing={replacing} />}
    </Modal>
  );
}

function Body({ onClose, onPick, title, replacing }: { onClose: () => void; onPick: (e: Exercise) => void; title: string; replacing: Exercise | null }) {
  const { t, library, addExercises, location } = useStore();
  const [query, setQuery] = useState('');
  const [mine, setMine] = useState(!!location);
  const [group, setGroup] = useState<string | null>(null);
  const [online, setOnline] = useState<{ state: 'idle' | 'loading' } | { state: 'done'; hits: WgerHit[] } | { state: 'error'; message: string }>({ state: 'idle' });
  const [creating, setCreating] = useState(false);
  const [muscles, setMuscles] = useState<Muscle[]>([]);
  const groupMuscles = MUSCLE_GROUPS.find((g) => g.label === group)?.muscles ?? null;
  const results = useMemo(() => {
    // Swapping with no search: the closest matches for the same muscles, best first.
    if (replacing && !query.trim() && !groupMuscles) return substitutes(replacing, library, mine ? location : null, 80);
    let base = searchExercises(query, library);
    if (!query.trim() && groupMuscles) base = library.filter((e) => e.primary.some((m) => groupMuscles.includes(m)) && e.category !== 'stretching');
    if (mine && location) base = base.filter((e) => isAvailable(e, location));
    base = groupMuscles ? base.filter((e) => e.primary.some((m) => groupMuscles.includes(m))) : base;
    if (replacing) {
      // Searching while swapping: same-muscle matches first, keeping search order within each.
      const same = (e: Exercise) => e.primary.some((m) => replacing.primary.includes(m));
      base = [...base.filter(same), ...base.filter((e) => !same(e))].filter((e) => e.id !== replacing.id);
    }
    return base.slice(0, 120);
  }, [query, library, groupMuscles, mine, location, replacing]);

  const pick = (e: Exercise) => {
    if (e.source && !library.some((x) => x.id === e.id)) addExercises([e]);
    onPick(e);
  };

  const searchOnline = async () => {
    setOnline({ state: 'loading' });
    try {
      setOnline({ state: 'done', hits: await searchWger(query.trim()) });
    } catch (err) {
      setOnline({ state: 'error', message: (err as Error).message });
    }
  };
  const pickOnline = async (hit: WgerHit) => {
    setOnline({ state: 'loading' });
    try {
      const ex = await fetchWgerExercise(hit);
      if (!ex) throw new Error('That exercise had no details.');
      addExercises([ex]);
      onPick(ex);
    } catch (err) {
      setOnline({ state: 'error', message: (err as Error).message });
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={styles.header}>
        <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={t.text} />
        </Pressable>
        <Text style={{ color: t.text, fontSize: 18, fontWeight: '800', flex: 1 }}>{title}</Text>
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <View style={[styles.search, { backgroundColor: t.card }]}>
          <Ionicons name="search" size={18} color={t.faint} />
          <TextInput
            value={query}
            onChangeText={(v) => {
              setQuery(v);
              setOnline({ state: 'idle' });
            }}
            placeholder="Search 870+ exercises"
            placeholderTextColor={t.faint}
            autoFocus
            style={{ flex: 1, color: t.text, fontSize: 16, paddingVertical: 11 }}
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 12 }} keyboardShouldPersistTaps="handled">
          {location && <Chip t={t} label={`📍 ${location.name} only`} on={mine} onPress={() => setMine(!mine)} />}
          <Chip t={t} label="All" on={!group} onPress={() => setGroup(null)} />
          {MUSCLE_GROUPS.map((g) => (
            <Chip key={g.label} t={t} label={g.label} on={group === g.label} onPress={() => setGroup(group === g.label ? null : g.label)} />
          ))}
        </ScrollView>
      </View>
      {replacing && !query.trim() && !group && (
        <Text style={{ color: t.muted, fontSize: 13, paddingHorizontal: 16, marginBottom: 4 }}>
          Closest swaps for {replacing.name}: also {replacing.primary.map((m) => MUSCLE_LABEL[m].toLowerCase()).join(' & ')}
          {mine && location ? `, with what's at ${location.name}` : ''}.
        </Text>
      )}
      <FlatList
        data={results}
        keyExtractor={(e) => e.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
        renderItem={({ item }) => <ExerciseRow t={t} e={item} onPress={() => pick(item)} />}
        ListFooterComponent={
          query.trim().length >= 3 ? (
            <View style={[styles.footer, { borderColor: t.border }]}>
              <Text style={{ color: t.muted, marginBottom: 10 }}>Not what you're looking for?</Text>
              {online.state === 'idle' && <Button t={t} kind="secondary" icon="globe-outline" label={`Search wger.de for “${query.trim()}”`} onPress={searchOnline} />}
              {online.state === 'loading' && <ActivityIndicator color={t.accent} />}
              {online.state === 'error' && <Text style={{ color: t.error }}>{online.message}</Text>}
              {online.state === 'done' && !online.hits.length && <Text style={{ color: t.muted }}>Nothing on wger either.</Text>}
              {online.state === 'done' &&
                online.hits.slice(0, 8).map((h) => (
                  <Pressable key={h.baseId} onPress={() => pickOnline(h)} style={[styles.row, { borderColor: t.border }]}>
                    {h.image ? <Image source={{ uri: h.image }} style={styles.thumb} /> : <View style={[styles.thumb, { backgroundColor: t.inputBg }]} />}
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: t.text, fontWeight: '600' }}>{h.name}</Text>
                      <Text style={{ color: t.muted, fontSize: 12.5 }}>{h.category ?? 'wger'} · online</Text>
                    </View>
                    <Ionicons name="cloud-download-outline" size={20} color={t.accent} />
                  </Pressable>
                ))}
              {!creating ? (
                <Button t={t} kind="ghost" icon="add-circle-outline" label={`Create “${query.trim()}” myself`} onPress={() => setCreating(true)} style={{ marginTop: 6 }} />
              ) : (
                <View style={{ marginTop: 12 }}>
                  <Text style={{ color: t.text, fontWeight: '700', marginBottom: 8 }}>Which muscles does it mainly work?</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {(Object.keys(MUSCLE_LABEL) as Muscle[]).map((m) => (
                      <Chip key={m} t={t} label={MUSCLE_LABEL[m]} on={muscles.includes(m)} onPress={() => setMuscles(muscles.includes(m) ? muscles.filter((x) => x !== m) : [...muscles, m])} />
                    ))}
                  </View>
                  <Button t={t} label="Create exercise" icon="checkmark" onPress={() => pick(customExercise(query, muscles))} style={{ marginTop: 12 }} />
                </View>
              )}
            </View>
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

export function ExerciseRow({ t, e, onPress, right }: { t: Theme; e: Exercise; onPress: () => void; right?: React.ReactNode }) {
  const img = imageUrls(e)[0];
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, { borderColor: t.border, opacity: pressed ? 0.6 : 1 }]}>
      {img ? (
        <Image source={{ uri: img }} style={[styles.thumb, { backgroundColor: t.inputBg }]} />
      ) : (
        <View style={[styles.thumb, { backgroundColor: t.accentSoft, alignItems: 'center', justifyContent: 'center' }]}>
          <Ionicons name="barbell-outline" size={22} color={t.accent} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontWeight: '600', fontSize: 15 }} numberOfLines={2}>
          {e.name}
        </Text>
        <Text style={{ color: t.muted, fontSize: 12.5 }} numberOfLines={1}>
          {[e.primary.map((m) => MUSCLE_LABEL[m]).join(', '), e.equipment, e.source === 'custom' ? 'yours' : e.source === 'wger' ? 'wger' : null].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {right ?? <Ionicons name="chevron-forward" size={18} color={t.faint} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, paddingHorizontal: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  thumb: { width: 52, height: 52, borderRadius: 10 },
  footer: { paddingTop: 18, marginTop: 6 },
});
