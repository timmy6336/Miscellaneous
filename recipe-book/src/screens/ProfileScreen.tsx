// Profile: body stats, activity, goal and optional goal weight/date, with a live preview of the plan.

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { ACTIVITY, Activity, cmToFtIn, formatRate, ftInToCm, Goal, GOALS, kgToLb, lbToKg, makePlan, Profile, Sex } from '../body';
import { goalBlurb } from '../coach';
import { Button, DatePickerSheet, Field, IconButton } from '../components/ui';
import { Segmented } from '../components/visual';
import { addDays, shortDate } from '../dates';
import { profileLink } from '../link';
import { useStore } from '../store';
import { shadow, Theme } from '../theme';

const num = (s: string) => {
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};

export function ProfileScreen({ onBack }: { onBack: () => void }) {
  const { t, profile, setProfile, weights, log, today, logWeight } = useStore();
  const latestKg = weights[weights.length - 1]?.kg ?? profile?.weightKg ?? null;
  const [units, setUnits] = useState<Profile['units']>(profile?.units ?? 'imperial');
  const [sex, setSex] = useState<Sex>(profile?.sex ?? 'male');
  const [age, setAge] = useState(profile ? String(Number(today.slice(0, 4)) - profile.birthYear) : '');
  const initFt = profile ? cmToFtIn(profile.heightCm) : null;
  const [cm, setCm] = useState(profile ? String(Math.round(profile.heightCm)) : '');
  const [ft, setFt] = useState(initFt ? String(initFt.ft) : '');
  const [inch, setInch] = useState(initFt ? String(initFt.inch) : '');
  const shownW = (kg: number | null | undefined) => (kg == null ? '' : (units === 'imperial' ? kgToLb(kg) : kg).toFixed(1).replace(/\.0$/, ''));
  const [weight, setWeight] = useState(shownW(latestKg));
  const [activity, setActivity] = useState<Activity>(profile?.activity ?? 'moderate');
  const [goal, setGoal] = useState<Goal>(profile?.goal ?? 'lose');
  const [target, setTarget] = useState(shownW(profile?.targetKg));
  const [targetDate, setTargetDate] = useState<string | null>(profile?.targetDate ?? null);
  const [autoGoals, setAutoGoals] = useState(profile?.autoGoals ?? true);
  const [picking, setPicking] = useState(false);

  // Switching units converts what's typed.
  const switchUnits = (u: Profile['units']) => {
    if (u === units) return;
    const conv = (s: string) => {
      const v = num(s);
      if (!Number.isFinite(v)) return s;
      return (u === 'imperial' ? kgToLb(v) : lbToKg(v)).toFixed(1).replace(/\.0$/, '');
    };
    setWeight(conv(weight));
    setTarget(conv(target));
    if (u === 'imperial' && Number.isFinite(num(cm))) {
      const x = cmToFtIn(num(cm));
      setFt(String(x.ft));
      setInch(String(x.inch));
    } else if (u === 'metric' && Number.isFinite(num(ft))) setCm(String(Math.round(ftInToCm(num(ft), num(inch) || 0))));
    setUnits(u);
  };

  const toKg = (s: string) => {
    const v = num(s);
    return Number.isFinite(v) ? (units === 'imperial' ? lbToKg(v) : v) : NaN;
  };
  const heightCm = units === 'imperial' ? ftInToCm(num(ft), num(inch) || 0) : num(cm);
  const weightKg = toKg(weight);
  const targetKg = target.trim() ? toKg(target) : null;
  const ageN = Math.round(num(age));
  const problems: string[] = [];
  if (!(ageN >= 14 && ageN <= 100)) problems.push('age (14–100)');
  if (!(heightCm >= 120 && heightCm <= 230)) problems.push('height');
  if (!(weightKg >= 30 && weightKg <= 350)) problems.push('weight');
  if (targetKg != null && !(targetKg >= 30 && targetKg <= 350)) problems.push('goal weight');

  const draft: Profile | null = problems.length
    ? null
    : {
        sex,
        birthYear: Number(today.slice(0, 4)) - ageN,
        heightCm,
        weightKg,
        activity,
        goal,
        targetKg: goal === 'maintain' ? null : targetKg,
        targetDate: goal === 'maintain' || targetKg == null ? null : targetDate,
        units,
        autoGoals,
      };
  // Preview uses the typed weight as today's weigh-in.
  const previewWeights = useMemo(() => (draft ? [...weights.filter((w) => w.date !== today), { date: today, kg: draft.weightKg }] : weights), [draft?.weightKg, weights, today]);
  const plan = draft ? makePlan(draft, previewWeights, log, today) : null;

  const save = () => {
    if (!draft) {
      Alert.alert('Check your details', `Please fill in: ${problems.join(', ')}.`);
      return;
    }
    if (latestKg == null || Math.abs(latestKg - draft.weightKg) > 0.05) logWeight(today, Math.round(draft.weightKg * 100) / 100);
    setProfile(draft);
    onBack();
  };

  const wUnit = units === 'imperial' ? 'lb' : 'kg';
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <IconButton t={t} icon="arrow-back" label="Back" color={t.text} onPress={onBack} />
        <Text style={[styles.h1, { color: t.text }]}>{profile ? 'Your profile' : 'Set up your profile'}</Text>
        <Button t={t} label="Save" onPress={save} style={{ paddingVertical: 8 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        {profile && latestKg != null && (
          <Button
            t={t}
            kind="secondary"
            icon="barbell-outline"
            label="Send height, weight and age to Rep Log"
            onPress={() => Linking.openURL(profileLink(profile, latestKg)).catch(() => Alert.alert('Rep Log isn’t installed', 'Install the Rep Log workout app to use your profile there.'))}
            style={{ marginBottom: 12 }}
          />
        )}
        <Card t={t} title="About you" icon="person-outline">
          <Segmented t={t} value={units} onChange={switchUnits} options={[{ value: 'imperial', label: 'lb · ft/in' }, { value: 'metric', label: 'kg · cm' }]} />
          <View style={{ height: 12 }} />
          <Segmented t={t} value={sex} onChange={setSex} options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }]} />
          <Text style={{ color: t.faint, fontSize: 12, marginTop: 6, marginBottom: 10 }}>Used for the energy formula (body composition differs on average).</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Field t={t} label="Age" value={age} onChangeText={setAge} keyboardType="number-pad" placeholder="30" />
            </View>
            {units === 'imperial' ? (
              <>
                <View style={{ flex: 1 }}>
                  <Field t={t} label="Height ft" value={ft} onChangeText={setFt} keyboardType="number-pad" placeholder="5" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field t={t} label="in" value={inch} onChangeText={setInch} keyboardType="number-pad" placeholder="10" />
                </View>
              </>
            ) : (
              <View style={{ flex: 1 }}>
                <Field t={t} label="Height cm" value={cm} onChangeText={setCm} keyboardType="number-pad" placeholder="178" />
              </View>
            )}
            <View style={{ flex: 1.2 }}>
              <Field t={t} label={`Weight ${wUnit}`} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder={units === 'imperial' ? '180' : '80'} />
            </View>
          </View>
        </Card>

        <Card t={t} title="How active are you?" icon="walk-outline">
          {(Object.keys(ACTIVITY) as Activity[]).map((k) => (
            <Option key={k} t={t} on={activity === k} title={ACTIVITY[k].label} detail={ACTIVITY[k].detail} onPress={() => setActivity(k)} />
          ))}
        </Card>

        <Card t={t} title="Your goal" icon="flag-outline">
          <View style={styles.goalGrid}>
            {(Object.keys(GOALS) as Goal[]).map((k) => {
              const on = goal === k;
              return (
                <Pressable key={k} onPress={() => setGoal(k)} style={[styles.goal, { borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accentSoft : 'transparent' }]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                  <Text style={{ fontSize: 22 }}>{GOALS[k].emoji}</Text>
                  <Text style={{ color: t.text, fontWeight: '700', marginTop: 4 }}>{GOALS[k].label}</Text>
                  <Text style={{ color: t.muted, fontSize: 12, marginTop: 2 }}>{GOALS[k].detail}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginTop: 10 }}>{goalBlurb(goal)}</Text>

          {goal !== 'maintain' && (
            <View style={{ marginTop: 14 }}>
              <Text style={[styles.sub, { color: t.text }]}>Goal weight (optional)</Text>
              <View style={[styles.row, { alignItems: 'flex-end' }]}>
                <View style={{ flex: 1 }}>
                  <Field t={t} label={`Goal ${wUnit}`} value={target} onChangeText={setTarget} keyboardType="decimal-pad" placeholder="—" />
                </View>
                <View style={{ flex: 1.4, marginBottom: 12 }}>
                  <Text style={[styles.label, { color: t.muted }]}>By</Text>
                  <Pressable onPress={() => setPicking(true)} style={[styles.dateBtn, { backgroundColor: t.inputBg }]} disabled={!target.trim()}>
                    <Ionicons name="calendar-outline" size={18} color={target.trim() ? t.accent : t.faint} />
                    <Text style={{ color: targetDate ? t.text : t.faint, fontSize: 16 }}>{targetDate ? shortDate(targetDate, today) : 'No date'}</Text>
                    {targetDate && <IconButton t={t} icon="close-circle" size={16} label="Clear date" onPress={() => setTargetDate(null)} />}
                  </Pressable>
                </View>
              </View>
              <Text style={{ color: t.faint, fontSize: 12 }}>With a date, your calories are set to get there on time, within safe limits.</Text>
            </View>
          )}
        </Card>

        {plan && draft && (
          <Card t={t} title="Your plan" icon="sparkles-outline">
            <View style={styles.planTop}>
              <View>
                <Text style={{ color: t.muted, fontSize: 12 }}>EAT ABOUT</Text>
                <Text style={{ color: t.accent, fontSize: 34, fontWeight: '800' }}>{plan.goals.kcal}</Text>
                <Text style={{ color: t.muted, fontSize: 12 }}>kcal a day</Text>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <MacroRow t={t} color={t.protein} label="Protein" g={plan.goals.protein} kcal={plan.goals.kcal} f={4} />
                <MacroRow t={t} color={t.carbs} label="Carbs" g={plan.goals.carbs} kcal={plan.goals.kcal} f={4} />
                <MacroRow t={t} color={t.fat} label="Fat" g={plan.goals.fat} kcal={plan.goals.kcal} f={9} />
              </View>
            </View>
            <Line t={t} k="Maintenance" v={`${Math.round(plan.maintenance / 10) * 10} kcal`} />
            <Line t={t} k="Expected change" v={Math.abs(plan.plannedRate) < 0.03 ? 'Hold steady' : formatRate(plan.plannedRate, units)} />
            {draft.targetKg != null && (
              <Line
                t={t}
                k="Reach goal weight"
                v={plan.projectedDate ? `${shortDate(plan.projectedDate, today)}${draft.targetDate && plan.projectedDate > draft.targetDate ? ' (later than you asked)' : ''}` : '—'}
              />
            )}
            {plan.notes.map((n, i) => (
              <Text key={i} style={{ color: t.muted, fontSize: 12.5, lineHeight: 18, marginTop: 6 }}>
                • {n}
              </Text>
            ))}
            <View style={[styles.switchRow, { borderColor: t.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontWeight: '600' }}>Use as my daily goals</Text>
                <Text style={{ color: t.muted, fontSize: 12.5 }}>Updates automatically as you log weight and food.</Text>
              </View>
              <Switch value={autoGoals} onValueChange={setAutoGoals} trackColor={{ true: t.accent }} />
            </View>
          </Card>
        )}
        {!plan && <Text style={{ color: t.muted, textAlign: 'center', marginTop: 4 }}>Fill in your details to see your plan.</Text>}

        <Text style={{ color: t.faint, fontSize: 11.5, lineHeight: 16, marginTop: 8 }}>
          Estimates use the Mifflin-St Jeor formula and get more accurate as you log. This isn't medical advice. If you're pregnant, under 18, or have a health condition, check with a professional first.
        </Text>
      </ScrollView>

      <DatePickerSheet
        t={t}
        visible={picking}
        title="Reach my goal by…"
        today={today}
        initial={targetDate ?? addDays(today, 84)}
        onClose={() => setPicking(false)}
        onPick={(d) => {
          if (d <= today) {
            Alert.alert('Pick a future date');
            return;
          }
          setTargetDate(d);
          setPicking(false);
        }}
      />
    </View>
  );
}

function Option({ t, on, title, detail, onPress }: { t: Theme; on: boolean; title: string; detail: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.option} accessibilityRole="radio" accessibilityState={{ selected: on }}>
      <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? t.accent : t.faint} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontWeight: '600' }}>{title}</Text>
        <Text style={{ color: t.muted, fontSize: 12.5 }}>{detail}</Text>
      </View>
    </Pressable>
  );
}

function MacroRow({ t, color, label, g, kcal, f }: { t: Theme; color: string; label: string; g: number; kcal: number; f: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      <Text style={{ color: t.text, flex: 1 }}>{label}</Text>
      <Text style={{ color: t.text, fontWeight: '700' }}>{g} g</Text>
      <Text style={{ color: t.faint, fontSize: 12, width: 34, textAlign: 'right' }}>{Math.round(((g * f) / kcal) * 100)}%</Text>
    </View>
  );
}

function Line({ t, k, v }: { t: Theme; k: string; v: string }) {
  return (
    <View style={[styles.line, { borderColor: t.border }]}>
      <Text style={{ color: t.muted }}>{k}</Text>
      <Text style={{ color: t.text, fontWeight: '600', flexShrink: 1, textAlign: 'right' }}>{v}</Text>
    </View>
  );
}

export function Card({ t, title, icon, children, right }: { t: Theme; title: string; icon: React.ComponentProps<typeof Ionicons>['name']; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
      <View style={styles.cardHead}>
        <Ionicons name={icon} size={18} color={t.accent} />
        <Text style={{ color: t.text, fontSize: 16, fontWeight: '700', flex: 1 }}>{title}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  h1: { fontSize: 20, fontWeight: '800', flex: 1 },
  card: { borderRadius: 18, padding: 16, marginBottom: 14 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  row: { flexDirection: 'row', gap: 8 },
  sub: { fontWeight: '700', marginBottom: 8 },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginBottom: 6, textTransform: 'uppercase' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  goalGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  goal: { width: '48.5%', borderWidth: 1.5, borderRadius: 14, padding: 10 },
  dateBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, paddingHorizontal: 12, height: 44 },
  planTop: { flexDirection: 'row', alignItems: 'center', gap: 18, marginBottom: 10 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, marginTop: 8 },
});
