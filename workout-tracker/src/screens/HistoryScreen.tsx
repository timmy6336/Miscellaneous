// History: calendar of training days, list of past workouts, and a workout's details.

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { activeDays, consistency, effectivePlanDays } from '../habits';
import { Activity, ActivityGroup, ACTIVITY_KINDS, activitySummary, groupActivities, hoursOf } from '../activities';
import { ActivityPartsSheet, ActivitySheet } from '../components/ActivitySheet';
import { sendToRecipeBook } from '../sendWorkout';
import { Button, IconButton, MonthCalendar } from '../components/ui';
import { relative, shortDate } from '../dates';
import { MUSCLE_LABEL } from '../exercises';
import { KIND_LABEL } from '../stretching';
import { useStore } from '../store';
import { activeMinutes, newRecords, volumeOf } from '../training';
import { routineColor, shadow, Theme } from '../theme';
import { Muscle, Workout } from '../types';
import { formatVolume, formatWeight, unitLabel } from '../units';

export function HistoryScreen({ onOpen }: { onOpen: (id: string) => void }) {
  const { t, workouts, today, profile, stretchLogs, deleteStretchLog, settings, activities } = useStore();
  const cons = useMemo(() => consistency(activeDays(workouts, stretchLogs), effectivePlanDays(settings, today).length, today), [workouts, stretchLogs, settings, today]);
  const [month, setMonth] = useState(today);
  const [day, setDay] = useState<string | null>(null);
  const finished = useMemo(() => workouts.filter((w) => w.endedAt).sort((a, b) => b.startedAt - a.startedAt), [workouts]);
  const marks = useMemo(() => {
    const m: Record<string, string[]> = {};
    for (const w of finished) (m[w.date] ??= []).push(routineColor(w.name));
    // Stretch-only days get a green dot.
    for (const l of stretchLogs) if (!(m[l.date] ?? []).includes(t.good)) (m[l.date] ??= []).push(t.good);
    // Hikes, runs… get an amber dot.
    for (const a of activities) if (!(m[a.date] ?? []).includes(t.warn)) (m[a.date] ??= []).push(t.warn);
    return m;
  }, [finished, stretchLogs, activities, t.good, t.warn]);
  const [editing, setEditing] = useState<Activity | null>(null);
  const activityShown = activities.filter((a) => (day ? a.date === day : a.date.slice(0, 7) === month.slice(0, 7)));
  // Same-type activities on a day shown as one ("3 walks").
  const groups = useMemo(() => groupActivities(activityShown), [activityShown]);
  const [parts, setParts] = useState<ActivityGroup | null>(null);
  const stretchShown = stretchLogs.filter((l) => (day ? l.date === day : l.date.slice(0, 7) === month.slice(0, 7))).sort((a, b) => b.startedAt - a.startedAt);
  const shown = day ? finished.filter((w) => w.date === day) : finished.filter((w) => w.date.slice(0, 7) === month.slice(0, 7));
  const monthCount = finished.filter((w) => w.date.slice(0, 7) === month.slice(0, 7)).length;
  const monthMin = finished.filter((w) => w.date.slice(0, 7) === month.slice(0, 7)).reduce((a, w) => a + activeMinutes(w), 0);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <Text style={[styles.h1, { color: t.text }]}>History</Text>
      {settings.coach && (
        <View style={[styles.card, styles.consistency, { backgroundColor: t.card }, shadow(t)]}>
          <Big t={t} value={String(cons.days)} label="days you showed up" />
          <Big t={t} value={cons.streak ? `🔥 ${cons.streak}` : '0'} label="week streak" />
          <Big t={t} value={String(cons.best)} label="best streak" />
        </View>
      )}
      <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
        <MonthCalendar t={t} month={month} onMonth={(m) => (setMonth(m), setDay(null))} selected={day} onSelect={(d) => setDay(day === d ? null : d)} today={today} marks={marks} />
        <Text style={{ color: t.muted, textAlign: 'center', marginTop: 8, fontSize: 13 }}>
          {monthCount} workout{monthCount === 1 ? '' : 's'}
          {groups.length && !day ? ` + ${groups.length} activit${groups.length === 1 ? 'y' : 'ies'}` : ''} this month · {Math.round((monthMin + (day ? 0 : activityShown.reduce((s, a) => s + hoursOf(a) * 60, 0))) / 6) / 10} hours
        </Text>
      </View>

      <Text style={[styles.section, { color: t.muted }]}>{day ? `${shortDate(day, today)} · ${relative(day, today)}` : 'This month'}</Text>
      {groups.map(({ key, total: a, items, label }) => (
        <Pressable key={key} onPress={() => (items.length === 1 ? setEditing(a) : setParts(groups.find((g) => g.key === key)!))} style={[styles.card, { backgroundColor: t.card, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, paddingVertical: 12 }, shadow(t)]} accessibilityRole="button">
          <Text style={{ fontSize: 22 }}>{ACTIVITY_KINDS[a.kind].emoji}</Text>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row' }}>
              <Text style={{ color: t.text, fontWeight: '800', flex: 1 }} numberOfLines={1}>
                {label}
              </Text>
              <Text style={{ color: t.muted, fontSize: 13 }}>{shortDate(a.date, today)}</Text>
            </View>
            <Text style={{ color: t.muted, fontSize: 13 }} numberOfLines={1}>
              {activitySummary(a, profile.units)}
              {a.app ? ` · ${a.app}` : a.source === 'gpx' ? ' · GPX' : ''}
            </Text>
          </View>
        </Pressable>
      ))}
      <ActivitySheet visible={!!editing} editing={editing} onClose={() => setEditing(null)} />
      <ActivityPartsSheet group={parts} onClose={() => setParts(null)} onOpen={(a) => (setParts(null), setEditing(a))} />
      {!shown.length && !stretchShown.length && !activityShown.length && <Text style={{ color: t.faint }}>{day ? 'Rest day.' : 'No workouts this month yet.'}</Text>}
      {shown.map((w) => (
        <WorkoutCard key={w.id} t={t} w={w} units={profile.units} today={today} onPress={() => onOpen(w.id)} />
      ))}
      {stretchShown.length > 0 && (
        <View style={[styles.card, { backgroundColor: t.card, marginTop: 12 }, shadow(t)]}>
          <Text style={{ color: t.text, fontWeight: '800', marginBottom: 4 }}>Stretching</Text>
          {stretchShown.map((l) => (
            <Pressable
              key={l.id}
              onLongPress={() => Alert.alert('Delete this stretch session?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => deleteStretchLog(l.id) }])}
              style={[styles.setRow, { borderColor: t.border, alignItems: 'center' }]}
            >
              <Text style={{ fontSize: 16, marginRight: 8 }}>{KIND_LABEL[l.kind].emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontWeight: '600' }} numberOfLines={1}>
                  {l.name}
                </Text>
                <Text style={{ color: t.muted, fontSize: 12.5 }}>
                  {shortDate(l.date, today)} · {Math.max(1, Math.round((l.endedAt - l.startedAt) / 60000))} min · {l.completed} of {l.items.length} stretches
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function WorkoutCard({ t, w, units, today, onPress }: { t: Theme; w: Workout; units: 'imperial' | 'metric'; today: string; onPress: () => void }) {
  const sets = w.exercises.reduce((a, e) => a + e.sets.filter((s) => !s.warmup).length, 0);
  const vol = w.exercises.reduce((a, e) => a + volumeOf(e.sets), 0);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.wCard, { backgroundColor: t.card, opacity: pressed ? 0.8 : 1 }, shadow(t)]}>
      <View style={[styles.stripe, { backgroundColor: routineColor(w.name) }]} />
      <View style={{ flex: 1, padding: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: t.text, fontWeight: '800', fontSize: 16 }}>{w.name}</Text>
          <Text style={{ color: t.muted, fontSize: 13 }}>{shortDate(w.date, today)}</Text>
        </View>
        <Text style={{ color: t.muted, fontSize: 13, marginTop: 2 }}>
          {Math.round(activeMinutes(w))} min · {sets} set{sets === 1 ? '' : 's'} · {formatVolume(vol, units)} {unitLabel(units)}
          {w.kcal ? ` · ~${w.kcal} kcal` : ''}
        </Text>
        <Text style={{ color: t.text, fontSize: 13, marginTop: 6 }} numberOfLines={2}>
          {w.exercises.map((e) => e.name).join(' · ')}
        </Text>
      </View>
    </Pressable>
  );
}

export function WorkoutDetail({ workout: w, onBack, onOpenExercise, onRepeat }: { workout: Workout; onBack: () => void; onOpenExercise: (id: string) => void; onRepeat: () => void }) {
  const { t, profile, workouts, byId, deleteWorkout, today, active, settings, upsertWorkout } = useStore();
  const u = profile.units;
  const prs = newRecords(w, workouts.filter((x) => x.id !== w.id));
  const vol = w.exercises.reduce((a, e) => a + volumeOf(e.sets), 0);
  const muscles = new Map<Muscle, number>();
  for (const e of w.exercises) for (const m of byId.get(e.exerciseId)?.primary ?? []) muscles.set(m, (muscles.get(m) ?? 0) + e.sets.filter((s) => !s.warmup).length);
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <IconButton t={t} icon="arrow-back" label="Back" color={t.text} onPress={onBack} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontSize: 18, fontWeight: '800' }}>{w.name}</Text>
          <Text style={{ color: t.muted, fontSize: 13 }}>
            {shortDate(w.date, today)} · {new Date(w.startedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
          </Text>
        </View>
        <IconButton
          t={t}
          icon="share-social-outline"
          label="Share workout"
          onPress={() =>
            Share.share({
              message: [
                `${w.name} · ${shortDate(w.date, today)}`,
                ...w.exercises.map((e) => {
                  const done = e.sets.filter((s) => s.done && !s.warmup);
                  const top = done.reduce<typeof done[number] | null>((b, s) => (!b || (s.weight ?? 0) * (s.reps ?? 0) > (b.weight ?? 0) * (b.reps ?? 0) ? s : b), null);
                  return `• ${e.name}: ${done.length} × ${top ? (top.weight != null ? `${top.reps} @ ${formatWeight(top.weight, u)} ${unitLabel(u)}` : `${top.reps} reps`) : ''}`;
                }),
                prs.length ? `🏆 ${prs.length} new PR${prs.length > 1 ? 's' : ''}` : '',
                'Logged with Rep Log 💪',
              ]
                .filter(Boolean)
                .join('\n'),
            }).catch(() => {})
          }
        />
        <IconButton
          t={t}
          icon="trash-outline"
          label="Delete workout"
          color={t.error}
          onPress={() =>
            Alert.alert('Delete this workout?', 'It will be removed from your history and suggestions.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: () => (deleteWorkout(w.id), onBack()) },
            ])
          }
        />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <View style={[styles.stats, { backgroundColor: t.card }, shadow(t)]}>
          <Stat t={t} label="Time" value={`${Math.round(activeMinutes(w))} min`} />
          <Stat t={t} label="Volume" value={`${formatVolume(vol, u)} ${unitLabel(u)}`} />
          <Stat t={t} label="Calories" value={w.kcal ? `~${w.kcal}` : '—'} />
          <Stat t={t} label="Effort" value={w.effort ? `${w.effort}/10` : '—'} />
        </View>
        {prs.length > 0 && (
          <View style={[styles.pr, { backgroundColor: t.energySoft }]}>
            <Text style={{ color: t.energy, fontWeight: '800' }}>🏆 {prs.length} personal record{prs.length > 1 ? 's' : ''}</Text>
            {prs.map((p) => (
              <Text key={p.exerciseId} style={{ color: t.text }}>
                {byId.get(p.exerciseId)?.name}: {p.set.weight != null ? `${formatWeight(p.set.weight, u)} ${unitLabel(u)} × ${p.set.reps}` : `${p.set.reps} reps`}
              </Text>
            ))}
          </View>
        )}
        <View style={styles.tags}>
          {[...muscles.entries()]
            .sort((a, b) => b[1] - a[1])
            .map(([m, n]) => (
              <View key={m} style={[styles.tag, { backgroundColor: t.accentSoft }]}>
                <Text style={{ color: t.accent, fontWeight: '700', fontSize: 12.5 }}>
                  {MUSCLE_LABEL[m]} · {n}
                </Text>
              </View>
            ))}
        </View>
        {w.exercises.map((e) => (
          <View key={e.id} style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
            <Pressable onPress={() => onOpenExercise(e.exerciseId)} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ color: t.text, fontWeight: '800', fontSize: 15, flex: 1 }}>{e.name}</Text>
              <Ionicons name="chevron-forward" size={16} color={t.faint} />
            </Pressable>
            {e.sets.map((s, i) => (
              <View key={s.id} style={[styles.setRow, { borderColor: t.border }]}>
                <Text style={{ color: t.muted, width: 50 }}>Set {i + 1}</Text>
                <Text style={{ color: t.text, fontWeight: '600', flex: 1 }}>{s.weight != null ? `${formatWeight(s.weight, u)} ${unitLabel(u)} × ${s.reps}` : `${s.reps} reps`}</Text>
              </View>
            ))}
          </View>
        ))}
        {!!w.notes && <Text style={{ color: t.text, marginTop: 12 }}>{w.notes}</Text>}
        {!active && <Button t={t} kind="secondary" icon="repeat" label="Do this workout again" onPress={onRepeat} style={{ marginTop: 16 }} />}
        {settings.recipeBook && !!w.kcal && (
          <Button t={t} kind="ghost" icon="restaurant-outline" label={w.sentToRecipeBook ? 'Sent to Recipe Book ✓ (send again)' : `Add ~${w.kcal} kcal to Recipe Book`} onPress={() => sendToRecipeBook(w, upsertWorkout)} style={{ marginTop: 4 }} />
        )}
      </ScrollView>
    </View>
  );
}

function Stat({ t, label, value }: { t: Theme; label: string; value: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ color: t.text, fontWeight: '800', fontSize: 16 }}>{value}</Text>
      <Text style={{ color: t.muted, fontSize: 12 }}>{label}</Text>
    </View>
  );
}

function Big({ t, value, label }: { t: Theme; value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ color: t.text, fontSize: 22, fontWeight: '800' }}>{value}</Text>
      <Text style={{ color: t.muted, fontSize: 12 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  consistency: { flexDirection: 'row', marginBottom: 12, paddingVertical: 14 },
  h1: { fontSize: 30, fontWeight: '800', marginTop: 4, marginBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  card: { borderRadius: 18, padding: 14, marginTop: 12 },
  section: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', marginTop: 20, marginBottom: 4 },
  wCard: { flexDirection: 'row', borderRadius: 16, overflow: 'hidden', marginTop: 10 },
  stripe: { width: 6 },
  stats: { flexDirection: 'row', borderRadius: 16, paddingVertical: 14 },
  pr: { borderRadius: 14, padding: 12, marginTop: 12, gap: 2 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  tag: { borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4 },
  setRow: { flexDirection: 'row', paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, marginTop: 4 },
});
