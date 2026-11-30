// Progress: weight trend vs goal, the daily plan, and coaching tips.

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line as SvgLine, Path, Text as SvgText } from 'react-native-svg';
import { formatRate, formatWeight, GOALS, kgToLb, Profile, TrendPoint, weeklyRate, weightTrend } from '../body';
import { goalBlurb, progressTips, Tip } from '../coach';
import { IconButton } from '../components/ui';
import { Segmented } from '../components/visual';
import { WeightSheet } from '../components/WeightSheet';
import { addDays, daysBetween, relative, shortDate } from '../dates';
import { useStore } from '../store';
import { shadow, Theme } from '../theme';
import { Card } from './ProfileScreen';

type Range = '30' | '90' | 'all';

export function ProgressScreen({ onProfile }: { onProfile: () => void }) {
  const { t, profile, plan, weights, today, removeWeight } = useStore();
  const [range, setRange] = useState<Range>('30');
  const [weighing, setWeighing] = useState(false);
  const trend = useMemo(() => weightTrend(weights), [weights]);
  const rate = useMemo(() => weeklyRate(trend, today), [trend, today]);

  if (!profile || !plan) {
    return (
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text style={[styles.h1, { color: t.text, marginTop: 8 }]}>Progress</Text>
        <View style={[styles.hero, { backgroundColor: t.card }, shadow(t)]}>
          <Text style={{ fontSize: 54 }}>🎯</Text>
          <Text style={{ color: t.text, fontSize: 21, fontWeight: '800', textAlign: 'center', marginTop: 8 }}>Get a plan made for you</Text>
          <Text style={{ color: t.muted, textAlign: 'center', lineHeight: 21, marginTop: 8 }}>
            Tell the app your height, weight, age, how active you are and your goal (lose, cut, maintain, recomp or bulk). It works out how much to eat and your macros, tracks your weight trend, and adjusts as it learns from your logs.
          </Text>
          <Pressable onPress={onProfile} style={[styles.cta, { backgroundColor: t.accent }]}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>Set up my profile</Text>
            <Ionicons name="arrow-forward" size={20} color="#fff" />
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  const u = profile.units;
  const current = plan.currentKg;
  const todays = weights.find((w) => w.date === today);
  const first = weights[0];
  const target = profile.goal !== 'maintain' ? profile.targetKg ?? null : null;
  const tips = progressTips(plan, profile, rate, weights.length);
  const start = range === 'all' ? trend[0]?.date ?? today : addDays(today, -Number(range));
  const shown = trend.filter((p) => p.date >= start);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 110 }}>
        <View style={styles.header}>
          <Text style={[styles.h1, { color: t.text, flex: 1 }]}>Progress</Text>
          <IconButton t={t} icon="person-circle-outline" size={28} label="Edit profile" color={t.text} onPress={onProfile} />
        </View>

        {/* Weight summary */}
        <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 }}>TREND WEIGHT</Text>
              <Text style={{ color: t.text, fontSize: 34, fontWeight: '800' }}>{formatWeight(current, u)}</Text>
              <Text style={{ color: t.muted, fontSize: 13 }}>
                {todays ? `Scale today: ${formatWeight(todays.kg, u)}` : weights.length ? `Last weigh-in ${relative(weights[weights.length - 1].date, today)}` : 'No weigh-ins yet'}
              </Text>
            </View>
            <View style={[styles.goalBadge, { backgroundColor: t.accentSoft }]}>
              <Text style={{ fontSize: 16 }}>{GOALS[profile.goal].emoji}</Text>
              <Text style={{ color: t.accent, fontWeight: '700' }}>{GOALS[profile.goal].label}</Text>
            </View>
          </View>
          <View style={styles.stats}>
            <Stat t={t} label="Per week" value={rate == null ? '—' : formatRate(rate, u).replace('/week', '')} />
            <Stat t={t} label="Since start" value={first && weights.length > 1 ? signed(current - first.kg, u) : '—'} />
            {target != null ? <Stat t={t} label="To go" value={Math.abs(target - current) < 0.3 ? 'There! 🎉' : signed(target - current, u)} /> : <Stat t={t} label="Plan" value={Math.abs(plan.plannedRate) < 0.03 ? 'Hold' : formatRate(plan.plannedRate, u).replace('/week', '/wk')} />}
          </View>
          {target != null && plan.projectedDate && (
            <Text style={{ color: t.muted, fontSize: 13, marginTop: 10 }}>
              At the planned pace you'll reach <Text style={{ color: t.text, fontWeight: '700' }}>{formatWeight(target, u)}</Text> around{' '}
              <Text style={{ color: t.text, fontWeight: '700' }}>{shortDate(plan.projectedDate, today)}</Text>
              {profile.targetDate ? (plan.projectedDate <= profile.targetDate ? ', on time for your goal date. ' : `, after your goal date (${shortDate(profile.targetDate, today)}).`) : '.'}
            </Text>
          )}
          <Pressable onPress={() => setWeighing(true)} style={[styles.weighBtn, { backgroundColor: todays ? t.inputBg : t.accent }]}>
            <Ionicons name="scale-outline" size={20} color={todays ? t.text : '#fff'} />
            <Text style={{ color: todays ? t.text : '#fff', fontWeight: '700', fontSize: 16 }}>{todays ? 'Update today’s weight' : 'Log today’s weight'}</Text>
          </Pressable>
        </View>

        {/* Chart */}
        <View style={[styles.card, { backgroundColor: t.card, marginTop: 14 }, shadow(t)]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <Text style={{ color: t.text, fontSize: 17, fontWeight: '700' }}>Weight</Text>
            <View style={{ width: 190 }}>
              <Segmented t={t} value={range} onChange={setRange} options={[{ value: '30', label: '1M' }, { value: '90', label: '3M' }, { value: 'all', label: 'All' }]} />
            </View>
          </View>
          {shown.length >= 2 ? (
            <WeightChart t={t} points={shown} target={target} units={u} start={start} end={today} />
          ) : (
            <Text style={{ color: t.muted, lineHeight: 20 }}>Weigh in on a few days and your chart appears here: the dots are scale readings, the line is your trend.</Text>
          )}
          <View style={styles.legend}>
            <LegendDot color={t.faint} label="Scale" />
            <LegendDot color={t.accent} label="Trend" line />
            {target != null && <LegendDot color={t.made} label="Goal" line dashed />}
          </View>
        </View>

        {/* Tips */}
        {tips.map((tip) => (
          <TipCard key={tip.id} t={t} tip={tip} />
        ))}

        {/* Plan */}
        <View style={{ marginTop: 14 }}>
          <Card t={t} title="Your daily plan" icon="sparkles-outline" right={<IconButton t={t} icon="create-outline" label="Edit profile" onPress={onProfile} />}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
              <Text style={{ color: t.accent, fontSize: 30, fontWeight: '800' }}>{plan.goals.kcal}</Text>
              <Text style={{ color: t.muted }}>kcal</Text>
              <Text style={{ color: t.protein, fontWeight: '700', marginLeft: 8 }}>P {plan.goals.protein}g</Text>
              <Text style={{ color: t.carbs, fontWeight: '700' }}>C {plan.goals.carbs}g</Text>
              <Text style={{ color: t.fat, fontWeight: '700' }}>F {plan.goals.fat}g</Text>
            </View>
            <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginTop: 6 }}>{goalBlurb(profile.goal)}</Text>
            <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginTop: 6 }}>
              Maintenance {Math.round(plan.maintenance / 10) * 10} kcal
              {plan.measured ? ` (formula ${Math.round(plan.formula / 10) * 10}, your data ${Math.round(plan.measured.kcal / 10) * 10})` : ' (formula estimate; it adjusts once you have ~2 weeks of weigh-ins and food logs)'}.
              {!profile.autoGoals && ' Your own goals are in use; switch in Settings.'}
            </Text>
            {plan.notes.map((n, i) => (
              <Text key={i} style={{ color: t.muted, fontSize: 12.5, lineHeight: 18, marginTop: 4 }}>
                • {n}
              </Text>
            ))}
          </Card>
        </View>

        {/* History */}
        {weights.length > 0 && (
          <Card t={t} title="Weigh-ins" icon="list-outline">
            {[...trend].reverse().slice(0, 14).map((p) => (
              <Pressable
                key={p.date}
                onLongPress={() =>
                  Alert.alert('Delete weigh-in?', shortDate(p.date, today), [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => removeWeight(p.date) },
                  ])
                }
                style={[styles.histRow, { borderColor: t.border }]}
              >
                <Text style={{ color: t.text, flex: 1 }}>{shortDate(p.date, today)}</Text>
                <Text style={{ color: t.text, fontWeight: '600', width: 90, textAlign: 'right' }}>{formatWeight(p.kg, u)}</Text>
                <Text style={{ color: t.muted, fontSize: 12.5, width: 100, textAlign: 'right' }}>trend {formatWeight(p.trend, u)}</Text>
              </Pressable>
            ))}
            <Text style={{ color: t.faint, fontSize: 12, marginTop: 6 }}>Long-press a weigh-in to delete it.</Text>
          </Card>
        )}
      </ScrollView>
      <WeightSheet visible={weighing} onClose={() => setWeighing(false)} date={today} />
    </View>
  );
}

const signed = (kg: number, u: Profile['units']) => `${kg > 0 ? '+' : kg < 0 ? '−' : ''}${formatWeight(Math.abs(kg), u)}`;

export function TipCard({ t, tip }: { t: Theme; tip: Tip }) {
  const color = tip.tone === 'good' ? t.made : tip.tone === 'warn' ? t.accent : t.planned;
  const bg = tip.tone === 'good' ? t.madeSoft : tip.tone === 'warn' ? t.accentSoft : t.plannedSoft;
  return (
    <View style={[styles.tip, { backgroundColor: bg }]}>
      <Ionicons name={tip.icon as never} size={22} color={color} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>{tip.title}</Text>
        {!!tip.body && <Text style={{ color: t.text, opacity: 0.8, fontSize: 13.5, lineHeight: 19, marginTop: 2 }}>{tip.body}</Text>}
      </View>
    </View>
  );
}

function Stat({ t, label, value }: { t: Theme; label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: t.muted, fontSize: 12 }}>{label}</Text>
      <Text style={{ color: t.text, fontSize: 15, fontWeight: '700', marginTop: 2 }}>{value}</Text>
    </View>
  );
}

function LegendDot({ color, label, line, dashed }: { color: string; label: string; line?: boolean; dashed?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {line ? (
        <View style={{ width: 16, height: 0, borderTopWidth: 2.5, borderColor: color, borderStyle: dashed ? 'dashed' : 'solid' }} />
      ) : (
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      )}
      <Text style={{ color, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

const W = 320;
const H = 180;
const PAD = { l: 38, r: 8, t: 10, b: 22 };

function WeightChart({ t, points, target, units, start, end }: { t: Theme; points: TrendPoint[]; target: number | null; units: Profile['units']; start: string; end: string }) {
  const [width, setWidth] = useState(W);
  const conv = (kg: number) => (units === 'imperial' ? kgToLb(kg) : kg);
  const ys = points.flatMap((p) => [conv(p.kg), conv(p.trend)]);
  let lo = Math.min(...ys);
  let hi = Math.max(...ys);
  // Show the goal line if it's reasonably close to the data.
  const tgt = target != null ? conv(target) : null;
  const showTarget = tgt != null && tgt > lo - (hi - lo + 2) * 1.5 && tgt < hi + (hi - lo + 2) * 1.5;
  if (showTarget) {
    lo = Math.min(lo, tgt!);
    hi = Math.max(hi, tgt!);
  }
  const padY = Math.max(0.5, (hi - lo) * 0.12);
  lo -= padY;
  hi += padY;
  const days = Math.max(1, daysBetween(start, end));
  const x = (d: string) => PAD.l + (daysBetween(start, d) / days) * (width - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  const trendPath = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(conv(p.trend)).toFixed(1)}`).join(' ');
  const ticks = [0, 1, 2, 3].map((i) => lo + ((hi - lo) * i) / 3);
  const labelDates = [start, addDays(start, Math.round(days / 2)), end];

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Svg width={width} height={H}>
        {ticks.map((v, i) => (
          <SvgLine key={i} x1={PAD.l} x2={width - PAD.r} y1={y(v)} y2={y(v)} stroke={t.border} strokeWidth={1} />
        ))}
        {ticks.map((v, i) => (
          <SvgText key={'l' + i} x={PAD.l - 6} y={y(v) + 4} fontSize={10} fill={t.muted} textAnchor="end">
            {v.toFixed(hi - lo < 4 ? 1 : 0)}
          </SvgText>
        ))}
        {labelDates.map((d, i) => (
          <SvgText key={d + i} x={x(d)} y={H - 6} fontSize={10} fill={t.muted} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>
            {shortDate(d, d).replace(/^\w+, /, '')}
          </SvgText>
        ))}
        {showTarget && <SvgLine x1={PAD.l} x2={width - PAD.r} y1={y(tgt!)} y2={y(tgt!)} stroke={t.made} strokeWidth={2} strokeDasharray="6 5" />}
        {points.map((p) => (
          <Circle key={p.date} cx={x(p.date)} cy={y(conv(p.kg))} r={3} fill={t.faint} />
        ))}
        <Path d={trendPath} stroke={t.accent} strokeWidth={3} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 8, paddingBottom: 14 },
  h1: { fontSize: 30, fontWeight: '800' },
  hero: { borderRadius: 22, padding: 24, alignItems: 'center', marginTop: 16 },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, paddingHorizontal: 22, paddingVertical: 14, marginTop: 20 },
  card: { borderRadius: 20, padding: 16 },
  goalBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  stats: { flexDirection: 'row', marginTop: 14, gap: 8 },
  weighBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, paddingVertical: 13, marginTop: 14 },
  legend: { flexDirection: 'row', gap: 16, marginTop: 8 },
  tip: { flexDirection: 'row', gap: 12, borderRadius: 16, padding: 14, marginTop: 12 },
  histRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
});
