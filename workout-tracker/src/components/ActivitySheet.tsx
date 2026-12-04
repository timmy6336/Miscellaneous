// Log or edit a hike, run, ride… by hand, or from a GPX file (AllTrails,
// Strava, Garmin and most apps can export one).

import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Activity, ActivityGroup, ACTIVITY_KINDS, ActivityKind, activityCalories, activityLoad, activitySummary, parseGpx } from '../activities';
import { addDays, dateKey, fromKey, shortDate } from '../dates';
import { MUSCLE_LABEL } from '../exercises';
import { useStore } from '../store';
import { Muscle, newId } from '../types';
import { Button, Chip, Field, Sheet } from './ui';

const KM_PER_MI = 1.609344;
const M_PER_FT = 0.3048;
const num = (s: string) => {
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export function ActivitySheet({ visible, onClose, editing }: { visible: boolean; onClose: () => void; editing?: Activity | null }) {
  const { t, profile, today, saveActivities, deleteActivity } = useStore();
  const imperial = profile.units === 'imperial';
  const [kind, setKind] = useState<ActivityKind>('hike');
  const [name, setName] = useState('');
  const [date, setDate] = useState(today);
  const [minutes, setMinutes] = useState('');
  const [distance, setDistance] = useState('');
  const [climb, setClimb] = useState('');
  const [effort, setEffort] = useState<number | null>(null);
  const [times, setTimes] = useState<{ start: number; end: number } | null>(null);
  const [fromGpx, setFromGpx] = useState(false);

  // Fill in when opened (fresh, or with the activity being edited).
  useEffect(() => {
    if (!visible) return;
    const a = editing;
    setKind(a?.kind ?? 'hike');
    setName(a?.name ?? '');
    setDate(a?.date ?? today);
    setMinutes(a ? String(Math.round((a.endedAt - a.startedAt) / 60000)) : '');
    setDistance(a?.distanceKm != null ? String(Math.round((imperial ? a.distanceKm / KM_PER_MI : a.distanceKm) * 100) / 100) : '');
    setClimb(a?.elevationM != null ? String(Math.round(imperial ? a.elevationM / M_PER_FT : a.elevationM)) : '');
    setEffort(a?.effort ?? null);
    setTimes(a ? { start: a.startedAt, end: a.endedAt } : null);
    setFromGpx(a?.source === 'gpx');
  }, [visible, editing, today, imperial]);

  const build = (): Activity | null => {
    const min = num(minutes);
    if (!min) return null;
    const dist = num(distance);
    const up = num(climb);
    // Keep real times from a file or sync; otherwise end "now-ish" on that day.
    const end = times && date === dateKey(new Date(times.start)) ? times.end : Math.min(Date.now(), fromKey(date).getTime() + 18 * 3_600_000);
    const start = times && date === dateKey(new Date(times.start)) ? times.start : end - min * 60000;
    const base: Activity = {
      id: editing?.id ?? newId(),
      date,
      startedAt: start,
      endedAt: times && date === dateKey(new Date(times.start)) ? end : start + min * 60000,
      kind,
      name: name.trim(),
      distanceKm: dist != null ? (imperial ? dist * KM_PER_MI : dist) : null,
      elevationM: up != null ? (imperial ? up * M_PER_FT : up) : null,
      kcal: editing?.source === 'health' ? editing.kcal : null,
      avgHr: editing?.avgHr ?? null,
      steps: editing?.steps ?? null,
      effort,
      notes: editing?.notes ?? '',
      source: editing?.source ?? (fromGpx ? 'gpx' : 'manual'),
      externalId: editing?.externalId ?? null,
      app: editing?.app ?? null,
    };
    return { ...base, kcal: activityCalories(base, profile) };
  };

  const preview = build();
  const load = preview ? (Object.entries(activityLoad(preview)) as [Muscle, number][]).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]) : [];

  const importGpx = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['application/gpx+xml', 'application/xml', 'text/xml', '*/*'], copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const xml = Platform.OS === 'web' ? await (await fetch(asset.uri)).text() : await FileSystem.readAsStringAsync(asset.uri);
      const tr = parseGpx(xml);
      setFromGpx(true);
      if (tr.name) setName(tr.name);
      setDistance(String(Math.round((imperial ? tr.distanceKm / KM_PER_MI : tr.distanceKm) * 100) / 100));
      if (tr.elevationM != null) setClimb(String(Math.round(imperial ? tr.elevationM / M_PER_FT : tr.elevationM)));
      if (tr.startedAt && tr.endedAt && tr.endedAt > tr.startedAt) {
        setTimes({ start: tr.startedAt, end: tr.endedAt });
        setDate(dateKey(new Date(tr.startedAt)));
        setMinutes(String(Math.round((tr.endedAt - tr.startedAt) / 60000)));
      } else Alert.alert('No times in that file', 'It looks like a planned route rather than a recording. Enter how long it took.');
    } catch (e) {
      Alert.alert('Couldn’t read that file', (e as Error).message);
    }
  };

  const save = () => {
    const a = build();
    if (!a) return Alert.alert('How long did it take?', 'Enter the time in minutes.');
    saveActivities([a]);
    onClose();
  };

  const distLabel = imperial ? 'mi' : 'km';
  const climbLabel = imperial ? 'ft' : 'm';
  return (
    <Sheet t={t} visible={visible} onClose={onClose} title={editing ? 'Edit activity' : 'Log an activity'} footer={<Button t={t} icon="checkmark" label={editing ? 'Save' : 'Log it'} onPress={save} style={{ marginTop: 10 }} />}>
      {!editing && (
        <Pressable onPress={importGpx} style={[styles.gpx, { borderColor: t.border }]} accessibilityRole="button">
          <Text style={{ fontSize: 20 }}>🗺️</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '700' }}>Import a GPX file</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>From AllTrails (website → your activity → Export), Strava, Garmin… Fills in distance, climb and time.</Text>
          </View>
        </Pressable>
      )}
      {editing?.app && <Text style={{ color: t.muted, fontSize: 12.5, marginBottom: 8 }}>Synced from {editing.app} via Health Connect.</Text>}
      <View style={styles.chips}>
        {(Object.keys(ACTIVITY_KINDS) as ActivityKind[]).map((k) => (
          <Chip key={k} t={t} label={`${ACTIVITY_KINDS[k].emoji} ${ACTIVITY_KINDS[k].label}`} on={kind === k} onPress={() => setKind(k)} />
        ))}
      </View>
      <Field t={t} label="Name (optional)" value={name} onChangeText={setName} placeholder={kind === 'hike' ? 'e.g. Mt. Si Trail' : ''} />
      <Text style={[styles.label, { color: t.muted }]}>WHEN</Text>
      <View style={styles.chips}>
        {[0, -1, -2, -3].map((d) => {
          const day = addDays(today, d);
          return <Chip key={day} t={t} label={d === 0 ? 'Today' : d === -1 ? 'Yesterday' : shortDate(day, today)} on={date === day} onPress={() => setDate(day)} />;
        })}
        {![0, -1, -2, -3].map((d) => addDays(today, d)).includes(date) && <Chip t={t} label={shortDate(date, today)} on onPress={() => {}} />}
      </View>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Field t={t} label="Minutes" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" placeholder="90" />
        </View>
        {ACTIVITY_KINDS[kind].distance && (
          <View style={{ flex: 1 }}>
            <Field t={t} label={`Distance (${distLabel})`} value={distance} onChangeText={setDistance} keyboardType="decimal-pad" placeholder="optional" />
          </View>
        )}
        {(kind === 'hike' || kind === 'run' || kind === 'cycle' || kind === 'walk') && (
          <View style={{ flex: 1 }}>
            <Field t={t} label={`Climb (${climbLabel})`} value={climb} onChangeText={setClimb} keyboardType="number-pad" placeholder="optional" />
          </View>
        )}
      </View>
      <Text style={[styles.label, { color: t.muted }]}>HOW HARD WAS IT? (OPTIONAL)</Text>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
          <Pressable key={n} onPress={() => setEffort(effort === n ? null : n)} style={[styles.effort, { backgroundColor: effort === n ? t.accent : t.inputBg }]} accessibilityLabel={`Effort ${n}`}>
            <Text style={{ color: effort === n ? '#fff' : t.text, fontWeight: '700' }}>{n}</Text>
          </Pressable>
        ))}
      </View>
      {preview && (
        <View style={[styles.summary, { backgroundColor: t.inputBg }]}>
          <Text style={{ color: t.text, fontWeight: '700' }}>{preview.kcal ? `~${preview.kcal} kcal` : 'Calories need your weight in Profile'}</Text>
          <Text style={{ color: t.muted, fontSize: 12.5, marginTop: 2 }}>
            {load.length ? `Counts towards recovery: ${load.slice(0, 4).map(([m]) => MUSCLE_LABEL[m]).join(', ')}. Workouts will go easier on these for a day or two.` : 'Light on the muscles: doesn’t change recovery.'}
          </Text>
        </View>
      )}
      {editing && (
        <Pressable
          onPress={() =>
            Alert.alert('Delete this activity?', editing.source === 'health' ? 'It may come back on the next sync unless you delete it in the other app too.' : undefined, [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: () => (deleteActivity(editing.id), onClose()) },
            ])
          }
          style={{ alignSelf: 'center', padding: 10, marginTop: 6 }}
        >
          <Text style={{ color: t.error }}>Delete activity</Text>
        </Pressable>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  gpx: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, padding: 12, marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, marginTop: 4, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 8 },
  effort: { flex: 1, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  summary: { borderRadius: 12, padding: 12, marginTop: 12 },
  part: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth },
});

/** The separate records behind a combined entry ("3 walks"); tap one to edit or delete it. */
export function ActivityPartsSheet({ group, onClose, onOpen }: { group: ActivityGroup | null; onClose: () => void; onOpen: (a: Activity) => void }) {
  const { t, profile } = useStore();
  return (
    <Sheet t={t} visible={!!group} onClose={onClose} title={group ? `${group.label} · ${shortDate(group.date, dateKey(new Date()))}` : ''}>
      {group && (
        <>
          <Text style={{ color: t.muted, marginBottom: 8 }}>Total: {activitySummary(group.total, profile.units)}</Text>
          {group.items.map((a) => (
            <Pressable key={a.id} onPress={() => onOpen(a)} style={[styles.part, { borderColor: t.border }]} accessibilityRole="button">
              <Text style={{ color: t.text, fontWeight: '700', width: 64 }}>{new Date(a.startedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text>
              <Text style={{ color: t.muted, flex: 1 }} numberOfLines={1}>
                {activitySummary(a, profile.units)}
              </Text>
            </Pressable>
          ))}
        </>
      )}
    </Sheet>
  );
}
