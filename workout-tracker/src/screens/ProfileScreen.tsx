// Profile: body stats for calorie estimates, training goal, preferences, backup.

import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Switch, Text, View } from 'react-native';
import { connectHealth, healthStatus, openHealthSettings, readActivities, readHealth } from '../health';
import { Button, Chip, Field, IconButton, Sheet } from '../components/ui';
import { DAY } from '../dates';
import { MINUTE_OPTIONS, starterStage } from '../habits';
import { askPermission } from '../notify';
import { Segmented } from '../components/visual';
import { useStore } from '../store';
import { makeBackup, readBackup } from '../storage';
import { checkYouTubeKey } from '../youtube';
import { GOALS, restingKcal } from '../training';
import { shadow, Theme } from '../theme';
import { Experience, Goal, Profile } from '../types';
import { kgToLb, lbToKg } from '../units';

const num = (s: string) => {
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

export function ProfileScreen({ onEquipment, onScans }: { onEquipment: () => void; onScans: () => void }) {
  const store = useStore();
  const { t, profile, settings, updateSettings, today } = store;
  const imperial = profile.units === 'imperial';
  const ftIn = profile.heightCm ? { ft: Math.floor(profile.heightCm / 2.54 / 12), inch: Math.round(profile.heightCm / 2.54 - Math.floor(profile.heightCm / 2.54 / 12) * 12) } : null;
  const [f, setF] = useState({
    name: profile.name,
    age: profile.birthYear ? String(Number(today.slice(0, 4)) - profile.birthYear) : '',
    cm: profile.heightCm ? String(Math.round(profile.heightCm)) : '',
    ft: ftIn ? String(ftIn.ft) : '',
    inch: ftIn ? String(ftIn.inch) : '',
    weight: profile.weightKg ? String(Math.round((imperial ? kgToLb(profile.weightKg) : profile.weightKg) * 10) / 10) : '',
    bodyFat: profile.bodyFatPct ? String(profile.bodyFatPct) : '',
    rhr: profile.restingHr ? String(profile.restingHr) : '',
    notes: profile.healthNotes,
  });
  const [restoring, setRestoring] = useState(false);
  const [backup, setBackup] = useState('');
  const [ytKey, setYtKey] = useState(settings.youtubeKey ?? '');
  const [showKey, setShowKey] = useState(false);

  const set = (patch: Partial<Profile>) => store.setProfile({ ...profile, ...patch });
  const stage = starterStage(settings.starter, today);

  // Body fields save as you type when valid.
  const commit = (next: typeof f, units = profile.units) => {
    setF(next);
    const age = num(next.age);
    const h = units === 'imperial' ? (num(next.ft) != null ? ((num(next.ft) ?? 0) * 12 + (num(next.inch) ?? 0)) * 2.54 : null) : num(next.cm);
    const w = num(next.weight);
    const kg = w != null ? (units === 'imperial' ? lbToKg(w) : w) : null;
    const bf = num(next.bodyFat);
    const rhr = num(next.rhr);
    const patch: Partial<Profile> = {
      name: next.name.trim(),
      healthNotes: next.notes,
      birthYear: age && age >= 10 && age <= 100 ? Number(today.slice(0, 4)) - Math.round(age) : null,
      heightCm: h && h >= 100 && h <= 240 ? h : null,
      weightKg: kg && kg >= 30 && kg <= 350 ? kg : null,
      bodyFatPct: bf && bf >= 3 && bf <= 60 ? bf : null,
      restingHr: rhr && rhr >= 30 && rhr <= 120 ? Math.round(rhr) : null,
    };
    store.setProfile({ ...profile, ...patch, units });
    if (patch.weightKg && Math.abs((profile.weightKg ?? 0) - patch.weightKg) > 0.05) store.logBodyWeight(today, patch.weightKg);
  };

  const switchUnits = (u: Profile['units']) => {
    if (u === profile.units) return;
    const w = num(f.weight);
    const next = { ...f, weight: w != null ? String(Math.round((u === 'imperial' ? kgToLb(w) : lbToKg(w)) * 10) / 10) : '' };
    if (u === 'metric' && num(f.ft) != null) next.cm = String(Math.round(((num(f.ft) ?? 0) * 12 + (num(f.inch) ?? 0)) * 2.54));
    if (u === 'imperial' && num(f.cm) != null) {
      const inches = num(f.cm)! / 2.54;
      next.ft = String(Math.floor(inches / 12));
      next.inch = String(Math.round(inches - Math.floor(inches / 12) * 12));
    }
    commit(next, u);
  };

  const rmr = restingKcal(profile, today);
  const bmi = profile.heightCm && profile.weightKg ? profile.weightKg / (profile.heightCm / 100) ** 2 : null;
  const activity = profile.daysPerWeek >= 6 ? 1.725 : profile.daysPerWeek >= 4 ? 1.55 : profile.daysPerWeek >= 2 ? 1.375 : 1.2;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Text style={[styles.h1, { color: t.text }]}>Profile</Text>

      <Card t={t} title="Your goal" icon="flag-outline">
        <View style={styles.goals}>
          {(Object.keys(GOALS) as Goal[]).map((g) => {
            const on = profile.goal === g;
            return (
              <Pressable key={g} onPress={() => set({ goal: g })} style={[styles.goal, { borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accentSoft : 'transparent' }]}>
                <Text style={{ fontSize: 22 }}>{GOALS[g].emoji}</Text>
                <Text style={{ color: t.text, fontWeight: '700', marginTop: 4 }}>{GOALS[g].label}</Text>
                <Text style={{ color: t.muted, fontSize: 12, marginTop: 2 }}>{GOALS[g].detail}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginTop: 10 }}>{GOALS[profile.goal].why}</Text>
        <Text style={[styles.label, { color: t.muted, marginTop: 14 }]}>EXPERIENCE</Text>
        <Segmented<Experience>
          t={t}
          value={profile.experience}
          onChange={(experience) => set({ experience })}
          options={[
            { value: 'beginner', label: 'Beginner' },
            { value: 'intermediate', label: 'Intermediate' },
            { value: 'advanced', label: 'Advanced' },
          ]}
        />
      </Card>

      <Card t={t} title="Plan & reminders" icon="calendar-outline">
        <View style={[styles.row, { marginBottom: 14 }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '700' }}>Habit coach</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>
              {settings.coach
                ? 'On: sessions sized to your time, streaks and milestones, feel buttons, gentle nudges after a missed day.'
                : 'Off: your routines as written, tracking and recommendations, no streaks or nudges.'}
            </Text>
          </View>
          <Switch value={settings.coach} onValueChange={(coach) => updateSettings(coach ? { coach } : { coach, starter: null, sessionMinutes: store.routines.length ? 0 : settings.sessionMinutes })} trackColor={{ true: t.good }} />
        </View>
        <Text style={[styles.label, { color: t.muted }]}>TRAINING DAYS</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => {
            const on = settings.planDays.includes(d);
            return (
              <Pressable
                key={d}
                onPress={() => {
                  const planDays = on ? settings.planDays.filter((x) => x !== d) : [...settings.planDays, d];
                  if (!planDays.length) return;
                  updateSettings({ planDays });
                  set({ daysPerWeek: planDays.length });
                }}
                style={[styles.day, { backgroundColor: on ? t.accent : t.inputBg }]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={DAY[d]}
              >
                <Text style={{ color: on ? '#fff' : t.text, fontWeight: '700' }}>{DAY[d].slice(0, 2)}</Text>
              </Pressable>
            );
          })}
        </View>
        {settings.coach && <Text style={{ color: t.faint, fontSize: 12, marginTop: 6 }}>Miss one and the week reshuffles onto your free days.</Text>}
        <Text style={[styles.label, { color: t.muted, marginTop: 14 }]}>USUAL SESSION LENGTH</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {[...MINUTE_OPTIONS, 0].map((m) => (
            <Chip key={m} t={t} label={m ? `${m} min` : 'Full routine'} on={settings.sessionMinutes === m} onPress={() => updateSettings({ sessionMinutes: m })} />
          ))}
        </View>
        <View style={[styles.row, { marginTop: 16 }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '600' }}>Workout reminders</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>{settings.coach ? 'On training days, plus a gentle nudge the day after a miss' : 'On your training days'}</Text>
          </View>
          <Switch value={settings.reminders} onValueChange={async (on) => updateSettings({ reminders: on ? await askPermission() : false })} trackColor={{ true: t.accent }} />
        </View>
        {settings.reminders && <TimeField t={t} value={settings.reminderTime} onChange={(reminderTime) => updateSettings({ reminderTime })} />}
        <View style={[styles.row, { marginTop: 14 }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '600' }}>Daily 2-minute stretch</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>Tap the reminder and it starts. Counts as showing up.</Text>
          </View>
          <Switch value={settings.stretchReminder} onValueChange={async (on) => updateSettings({ stretchReminder: on ? await askPermission() : false })} trackColor={{ true: t.accent }} />
        </View>
        {settings.stretchReminder && <TimeField t={t} value={settings.stretchTime} onChange={(stretchTime) => updateSettings({ stretchTime })} />}
        {(settings.reminders || settings.stretchReminder) && <Text style={{ color: t.faint, fontSize: 12, marginTop: 6 }}>If reminders don’t arrive, allow notifications for Rep Log in your phone’s settings.</Text>}
        {settings.coach && (
        <View style={[styles.row, { marginTop: 14 }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '600' }}>4-week starter plan</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>
              {stage && !stage.finished ? `Week ${stage.week} of 4: ${stage.sessions} × ${stage.minutes} min full body` : stage?.finished ? 'Finished. Nice work!' : 'Short full-body sessions that build up gradually. Great for getting started.'}
            </Text>
          </View>
          <Switch value={!!settings.starter && !stage?.finished} onValueChange={(on) => updateSettings({ starter: on ? { startedOn: today } : null })} trackColor={{ true: t.good }} />
          </View>
        )}
      </Card>

      <Card t={t} title="Workout builder" icon="sparkles-outline">
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '600' }}>Mix up exercises</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>
              {settings.mixUpDays > 0
                ? `Built workouts avoid exercises you did in the last ${settings.mixUpDays === 7 ? 'week' : `${settings.mixUpDays / 7} weeks`} when there’s another option.`
                : 'Off: built workouts lean towards exercises you already know.'}
            </Text>
          </View>
          <Switch value={settings.mixUpDays > 0} onValueChange={(on) => updateSettings({ mixUpDays: on ? 14 : 0 })} trackColor={{ true: t.accent }} />
        </View>
        {settings.mixUpDays > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {[7, 14, 21, 28].map((d) => (
              <Chip key={d} t={t} label={d === 7 ? '1 week' : `${d / 7} weeks`} on={settings.mixUpDays === d} onPress={() => updateSettings({ mixUpDays: d })} />
            ))}
          </View>
        )}
        <View style={[styles.row, { marginTop: 14 }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '600' }}>Supersets</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>
              {settings.supersets !== false
                ? 'Built workouts pair moves that don’t compete (push with pull, legs with upper body), resting after each pair. More gets done in a short session.'
                : 'Off: one exercise at a time, resting after every set.'}
            </Text>
          </View>
          <Switch value={settings.supersets !== false} onValueChange={(supersets) => updateSettings({ supersets })} trackColor={{ true: t.accent }} />
        </View>
        <View style={[styles.row, { marginTop: 14 }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '600' }}>Warm-up sets</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>
              {settings.warmupSets !== false
                ? 'Lighter ramp-up sets (marked W) before the working weight: more for heavy barbell lifts, fewer once a muscle is already warm. They don’t count towards progress.'
                : 'Off: straight to the working sets.'}
            </Text>
          </View>
          <Switch value={settings.warmupSets !== false} onValueChange={(warmupSets) => updateSettings({ warmupSets })} trackColor={{ true: t.accent }} />
        </View>
      </Card>

      <Card t={t} title="Where you train" icon="location-outline">
        <Pressable onPress={onEquipment} style={[styles.row, { gap: 10 }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '700' }}>{store.location ? `Now: ${store.location.name}` : 'Anywhere (no limits)'}</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>{settings.locations.map((l) => l.name).join(' · ')} · set the equipment you have at each place</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={t.faint} />
        </Pressable>
      </Card>

      <Card t={t} title="Body scans" icon="body-outline">
        <Pressable onPress={onScans} style={[styles.row, { gap: 10 }]} accessibilityRole="button">
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '700' }}>
              {store.scans.length ? `${store.scans.length} scan${store.scans.length === 1 ? '' : 's'} · latest ${[...store.scans].sort((a, b) => b.date.localeCompare(a.date))[0].date}` : 'Add a smart scale or body scan report'}
            </Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>Body fat, muscle, measured BMR and left/right balance; tracks progress between scans</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={t.faint} />
        </Pressable>
      </Card>

      <Card t={t} title="About you" icon="person-outline">
        <Field t={t} label="Name (optional)" value={f.name} onChangeText={(name) => commit({ ...f, name })} />
        <Segmented<Profile['units']> t={t} value={profile.units} onChange={switchUnits} options={[{ value: 'imperial', label: 'lb · ft/in' }, { value: 'metric', label: 'kg · cm' }]} />
        <View style={{ height: 10 }} />
        <Segmented<Profile['sex']> t={t} value={profile.sex} onChange={(sex) => set({ sex })} options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }]} />
        <View style={[styles.row, { marginTop: 12, gap: 8 }]}>
          <View style={{ flex: 1 }}>
            <Field t={t} label="Age" value={f.age} onChangeText={(age) => commit({ ...f, age })} keyboardType="number-pad" placeholder="30" />
          </View>
          {imperial ? (
            <>
              <View style={{ flex: 1 }}>
                <Field t={t} label="Height ft" value={f.ft} onChangeText={(ft) => commit({ ...f, ft })} keyboardType="number-pad" placeholder="5" />
              </View>
              <View style={{ flex: 1 }}>
                <Field t={t} label="in" value={f.inch} onChangeText={(inch) => commit({ ...f, inch })} keyboardType="number-pad" placeholder="10" />
              </View>
            </>
          ) : (
            <View style={{ flex: 1.5 }}>
              <Field t={t} label="Height cm" value={f.cm} onChangeText={(cm) => commit({ ...f, cm })} keyboardType="number-pad" placeholder="178" />
            </View>
          )}
        </View>
        <View style={[styles.row, { gap: 8 }]}>
          <View style={{ flex: 1 }}>
            <Field t={t} label={`Weight ${imperial ? 'lb' : 'kg'}`} value={f.weight} onChangeText={(weight) => commit({ ...f, weight })} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Field t={t} label="Body fat %" value={f.bodyFat} onChangeText={(bodyFat) => commit({ ...f, bodyFat })} keyboardType="decimal-pad" placeholder="optional" />
          </View>
          <View style={{ flex: 1 }}>
            <Field t={t} label="Resting HR" value={f.rhr} onChangeText={(rhr) => commit({ ...f, rhr })} keyboardType="number-pad" placeholder="bpm" />
          </View>
        </View>
        <Field t={t} label="Health notes (injuries, things to avoid)" value={f.notes} onChangeText={(notes) => commit({ ...f, notes })} multiline placeholder="e.g. Left shoulder: no overhead pressing" style={{ minHeight: 60 }} />
        {(rmr || bmi) && (
          <View style={[styles.calc, { backgroundColor: t.inputBg }]}>
            {rmr && <Line t={t} k={`Resting burn (${profile.measuredBmr ? 'from your body scan' : profile.bodyFatPct ? 'Katch-McArdle' : 'Mifflin-St Jeor'})`} v={`${Math.round(rmr)} kcal/day`} />}
            {rmr && <Line t={t} k={`Daily burn at ${profile.daysPerWeek} workouts/week`} v={`~${Math.round((rmr * activity) / 10) * 10} kcal`} />}
            {bmi && <Line t={t} k="BMI" v={bmi.toFixed(1)} />}
            <Text style={{ color: t.faint, fontSize: 11.5, marginTop: 6 }}>Workout calories use these plus how dense the session was, or your heart rate if you enter it when finishing.</Text>
          </View>
        )}
      </Card>

      {Platform.OS === 'android' && (
        <Card t={t} title="Health Connect" icon="heart-outline">
          <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginBottom: 10 }}>
            Uses your scale and watch: weight and resting heart rate fill in here, heart rate during workouts makes calorie estimates more accurate, and finished workouts are saved to Health Connect.
          </Text>
          <View style={styles.row}>
            <Text style={{ color: t.text, flex: 1, fontWeight: '600' }}>Connect to Health Connect</Text>
            <Switch
              value={settings.health}
              trackColor={{ true: t.accent }}
              onValueChange={async (on) => {
                if (!on) return updateSettings({ health: false });
                const status = await healthStatus();
                if (status !== 'ready') return Alert.alert('Health Connect isn’t available', status === 'needs-update' ? 'Update Health Connect from the Play Store, then try again.' : 'Install Health Connect from the Play Store (built in from Android 14).');
                const ok = await connectHealth();
                updateSettings({ health: ok });
                if (!ok) Alert.alert('No access given', 'You can allow it any time in Health Connect.', [{ text: 'OK' }, { text: 'Open Health Connect', onPress: openHealthSettings }]);
                else {
                  const h = await readHealth();
                  if (h?.weightKg || h?.restingHr) {
                    store.setProfile({ ...store.profile, weightKg: h.weightKg ?? store.profile.weightKg, restingHr: h.restingHr ?? store.profile.restingHr });
                    if (h.weightKg) store.logBodyWeight(today, h.weightKg);
                  }
                  Alert.alert('Connected', [h?.weightKg ? 'Weight updated.' : null, h?.restingHr ? 'Resting heart rate updated.' : null, h?.stepsToday != null ? `${h.stepsToday.toLocaleString()} steps today.` : null].filter(Boolean).join(' ') || 'Workouts will be saved to Health Connect.');
                }
              }}
            />
          </View>
          {settings.health && (
            <View style={{ marginTop: 12 }}>
              <Text style={{ color: t.muted, fontSize: 12.5, lineHeight: 18, marginBottom: 8 }}>
                Hikes, runs and rides other apps save to Health Connect (AllTrails, Strava, Garmin, Samsung Health…) come in automatically each day and count towards recovery. In AllTrails: Profile → Settings → Health Connect.
              </Text>
              <Button
                t={t}
                kind="secondary"
                icon="sync-outline"
                label="Sync activities now"
                onPress={async () => {
                  let list = await readActivities(30);
                  // Connected before activities were added: ask for the extra access.
                  if (list === null && (await connectHealth())) list = await readActivities(30);
                  if (list === null) return Alert.alert('No access to activities', 'Allow Rep Log to read exercise, distance and elevation in Health Connect.', [{ text: 'OK' }, { text: 'Open Health Connect', onPress: openHealthSettings }]);
                  const added = store.saveActivities(list);
                  Alert.alert('Synced', list.length ? `${list.length} activit${list.length === 1 ? 'y' : 'ies'} from the last 30 days${added ? `, ${added} new` : ''}.` : 'No activities from other apps in the last 30 days.');
                }}
              />
            </View>
          )}
        </Card>
      )}

      <Card t={t} title="Recipe Book" icon="restaurant-outline">
        <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginBottom: 10 }}>If you use the Recipe Book food app, the two can share: workout calories go there, your body stats come here.</Text>
        <View style={styles.row}>
          <Text style={{ color: t.text, flex: 1, fontWeight: '600' }}>Offer to send workouts to Recipe Book</Text>
          <Switch value={settings.recipeBook} onValueChange={(recipeBook) => updateSettings({ recipeBook })} trackColor={{ true: t.accent }} />
        </View>
        <Button
          t={t}
          kind="secondary"
          icon="download-outline"
          label="Get height, weight and age from Recipe Book"
          style={{ marginTop: 10 }}
          onPress={() => Linking.openURL('recipebook://profile-request').catch(() => Alert.alert('Recipe Book isn’t installed', 'Install the Recipe Book app, set up your profile there, then try again.'))}
        />
      </Card>

      <Card t={t} title="Demo videos" icon="logo-youtube">
        <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginBottom: 8 }}>
          Optional: with a free YouTube Data API key, each exercise and stretch finds a short demo video by itself and plays it right on its page (about 100 new exercises a day; found videos are kept). It stays on this phone and isn’t included in backups.
        </Text>
        <Field t={t} label="YouTube API key" value={ytKey} onChangeText={setYtKey} autoCapitalize="none" autoCorrect={false} secureTextEntry={!showKey} placeholder="Paste your key" />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button t={t} kind="secondary" icon={showKey ? 'eye-off-outline' : 'eye-outline'} label={showKey ? 'Hide' : 'Show'} onPress={() => setShowKey(!showKey)} style={{ flex: 1 }} />
          <Button
            t={t}
            icon="checkmark"
            label={ytKey.trim() === settings.youtubeKey ? 'Test' : 'Save & test'}
            disabled={!ytKey.trim()}
            style={{ flex: 1 }}
            onPress={async () => {
              updateSettings({ youtubeKey: ytKey.trim() });
              try {
                await checkYouTubeKey(ytKey.trim());
                Alert.alert('Key works', 'Open any exercise to see its demo video.');
              } catch (e) {
                Alert.alert('Key didn’t work', (e as Error).message);
              }
            }}
          />
        </View>
        {!!settings.youtubeKey && (
          <Pressable onPress={() => (updateSettings({ youtubeKey: undefined }), setYtKey(''))} style={{ marginTop: 8 }}>
            <Text style={{ color: t.error, fontSize: 13 }}>Remove key</Text>
          </Pressable>
        )}
        <Pressable onPress={() => Linking.openURL('https://console.cloud.google.com/apis/library/youtube.googleapis.com')} style={{ marginTop: 6 }}>
          <Text style={{ color: t.accent, fontSize: 13 }}>Get a free key from Google Cloud (enable “YouTube Data API v3”, then Credentials → API key)</Text>
        </Pressable>
      </Card>

      <Card t={t} title="App" icon="settings-outline">
        <Segmented
          t={t}
          value={settings.themeMode}
          onChange={(themeMode) => updateSettings({ themeMode })}
          options={[
            { value: 'system', label: 'System', icon: 'phone-portrait-outline' },
            { value: 'light', label: 'Light', icon: 'sunny-outline' },
            { value: 'dark', label: 'Dark', icon: 'moon-outline' },
          ]}
        />
        <View style={[styles.row, { marginTop: 14 }]}>
          <Text style={{ color: t.text, flex: 1, fontWeight: '600' }}>Rest timer after each set</Text>
          <Switch value={settings.restTimer} onValueChange={(restTimer) => updateSettings({ restTimer })} trackColor={{ true: t.accent }} />
        </View>
      </Card>

      <Card t={t} title="Backup" icon="cloud-upload-outline">
        <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginBottom: 10 }}>Everything is stored on this phone. Export a backup to keep it safe or move to a new phone.</Text>
        <View style={[styles.row, { gap: 8 }]}>
          <Button
            t={t}
            kind="secondary"
            icon="share-outline"
            label="Export"
            style={{ flex: 1 }}
            onPress={() => Share.share({ title: 'Rep Log backup', message: makeBackup({ routines: store.routines, workouts: store.workouts, exercises: store.exercises, profile, body: store.body, settings, stretches: store.stretches, stretchLogs: store.stretchLogs, activities: store.activities, scans: store.scans }) })}
          />
          <Button t={t} kind="secondary" icon="download-outline" label="Restore" style={{ flex: 1 }} onPress={() => setRestoring(true)} />
        </View>
        <Text style={{ color: t.faint, fontSize: 12, marginTop: 8 }}>
          {store.routines.length} routines · {store.workouts.filter((w) => w.endedAt).length} workouts · {store.exercises.length} custom exercises
        </Text>
      </Card>

      <Sheet t={t} visible={restoring} onClose={() => setRestoring(false)} title="Restore a backup">
        <Field t={t} value={backup} onChangeText={setBackup} multiline placeholder="Paste the backup text" style={{ minHeight: 140, fontSize: 12 }} />
        <Button
          t={t}
          kind="danger"
          icon="refresh"
          label="Replace everything with this backup"
          disabled={!backup.trim()}
          onPress={() => {
            try {
              const d = readBackup(backup);
              Alert.alert('Replace everything?', `${d.workouts.length} workouts and ${d.routines.length} routines will replace what's here.`, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Replace', style: 'destructive', onPress: () => (store.replaceAll({ ...d, settings: { ...d.settings, youtubeKey: settings.youtubeKey } }), setRestoring(false), setBackup('')) },
              ]);
            } catch (e) {
              Alert.alert('Couldn’t restore', (e as Error).message);
            }
          }}
        />
      </Sheet>
    </ScrollView>
  );
}

function Card({ t, title, icon, children }: { t: Theme; title: string; icon: React.ComponentProps<typeof Ionicons>['name']; children: React.ReactNode }) {
  return (
    <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
      <View style={styles.cardHead}>
        <Ionicons name={icon} size={18} color={t.accent} />
        <Text style={{ color: t.text, fontSize: 16, fontWeight: '800' }}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function Line({ t, k, v }: { t: Theme; k: string; v: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
      <Text style={{ color: t.muted, flex: 1 }}>{k}</Text>
      <Text style={{ color: t.text, fontWeight: '700' }}>{v}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 30, fontWeight: '800', marginTop: 4, marginBottom: 12 },
  card: { borderRadius: 18, padding: 16, marginBottom: 14 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  goals: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  goal: { width: '48.5%', borderWidth: 1.5, borderRadius: 14, padding: 10 },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center' },
  day: { flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  calc: { borderRadius: 12, padding: 12, marginTop: 4 },
});

/** "5:30 PM" with 15-minute steps. */
function TimeField({ t, value, onChange }: { t: Theme; value: string; onChange: (v: string) => void }) {
  const [h, m] = value.split(':').map(Number);
  const total = h * 60 + m;
  const shift = (d: number) => {
    const n = (total + d + 1440) % 1440;
    onChange(`${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`);
  };
  const label = `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  return (
    <View style={[styles.row, { marginTop: 6, justifyContent: 'flex-end' }]}>
      <IconButton t={t} icon="remove-circle-outline" label="Earlier" color={t.accent} size={26} onPress={() => shift(-15)} />
      <Text style={{ color: t.text, fontWeight: '800', fontSize: 16, minWidth: 84, textAlign: 'center' }}>{label}</Text>
      <IconButton t={t} icon="add-circle-outline" label="Later" color={t.accent} size={26} onPress={() => shift(15)} />
    </View>
  );
}
