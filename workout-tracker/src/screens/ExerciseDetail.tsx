// An exercise: photos (alternating to show the movement), muscles, how-to, and your history.

import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { ExerciseVideo } from '../components/ExerciseVideo';
import { IconButton } from '../components/ui';
import { guideFor, splitInstructions } from '../data/formGuide';
import { stretchType } from '../stretching';
import { shortDate } from '../dates';
import { imageUrls, MUSCLE_LABEL } from '../exercises';
import { progressSeries } from '../session';
import { useStore } from '../store';
import { shadow, Theme } from '../theme';
import { Exercise } from '../types';
import { formatWeight, formatWeightUnit, unitLabel } from '../units';

export function ExerciseDetail({ exercise: e, onBack }: { exercise: Exercise; onBack: () => void }) {
  const { t, workouts, profile, today } = useStore();
  const u = profile.units;
  const imgs = imageUrls(e);
  const [frame, setFrame] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (imgs.length < 2) return;
    const id = setInterval(() => setFrame((f) => (f + 1) % imgs.length), 1200);
    return () => clearInterval(id);
  }, [imgs.length]);
  const series = useMemo(() => progressSeries(workouts, e.id), [workouts, e.id]);
  const weighted = series.some((s) => s.topWeight);
  const best = series.length ? series.reduce((a, b) => (b.best > a.best ? b : a)) : null;
  const guide = useMemo(() => guideFor(e, stretchType(e) === 'dynamic'), [e]);
  const how = useMemo(() => splitInstructions(e.instructions.filter((s) => !s.startsWith('Benefits:'))), [e]);
  const benefits = e.instructions.find((s) => s.startsWith('Benefits:'));

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <IconButton t={t} icon="arrow-back" label="Back" color={t.text} onPress={onBack} />
        <Text style={{ color: t.text, fontSize: 17, fontWeight: '800', flex: 1 }} numberOfLines={1}>
          {e.name}
        </Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
        {imgs.length > 0 && !failed ? (
          <Pressable onPress={() => setFrame((f) => (f + 1) % imgs.length)} style={[styles.photo, { backgroundColor: '#fff' }, shadow(t)]}>
            <Image source={{ uri: imgs[frame] }} style={{ width: '100%', height: '100%' }} resizeMode="contain" onError={() => setFailed(true)} accessibilityLabel={`${e.name}, position ${frame + 1}`} />
            {imgs.length > 1 && (
              <View style={styles.frameDots}>
                {imgs.map((_, i) => (
                  <View key={i} style={[styles.frameDot, { backgroundColor: i === frame ? t.accent : '#ccc' }]} />
                ))}
              </View>
            )}
          </Pressable>
        ) : (
          <View style={[styles.photo, styles.noPhoto, { backgroundColor: t.accentSoft }]}>
            <Ionicons name="barbell" size={56} color={t.accent} />
            {failed && <Text style={{ color: t.muted, marginTop: 6 }}>Photos need an internet connection</Text>}
          </View>
        )}

        <Text style={{ color: t.text, fontSize: 24, fontWeight: '800', marginTop: 16 }}>{e.name}</Text>
        <View style={styles.tags}>
          {e.primary.map((m) => (
            <Tag key={m} t={t} text={MUSCLE_LABEL[m]} strong />
          ))}
          {e.secondary.map((m) => (
            <Tag key={m} t={t} text={MUSCLE_LABEL[m]} />
          ))}
        </View>
        <View style={[styles.facts, { backgroundColor: t.card }, shadow(t)]}>
          <Fact t={t} label="Equipment" value={e.equipment ?? '—'} />
          <Fact t={t} label="Level" value={e.level} />
          <Fact t={t} label="Type" value={e.mechanic ?? e.category} />
          <Fact t={t} label="Force" value={e.force ?? '—'} />
        </View>

        <ExerciseVideo exercise={e} />

        {guide && (
          <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
            <Text style={[styles.h2, { color: t.text }]}>Form tips</Text>
            {guide.general && <Text style={{ color: t.faint, fontSize: 12, marginTop: -4, marginBottom: 8 }}>General tips for {guide.general}</Text>}
            {guide.cues.map((c, i) => (
              <View key={i} style={styles.bullet}>
                <Ionicons name="checkmark-circle" size={18} color={t.good} />
                <Text style={{ color: t.text, flex: 1, fontSize: 15, lineHeight: 21 }}>{c}</Text>
              </View>
            ))}
            {guide.mistakes.length > 0 && <Text style={{ color: t.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.6, marginTop: 10, marginBottom: 4 }}>AVOID</Text>}
            {guide.mistakes.map((c, i) => (
              <View key={i} style={styles.bullet}>
                <Ionicons name="close-circle" size={18} color={t.bad} />
                <Text style={{ color: t.text, flex: 1, fontSize: 15, lineHeight: 21 }}>{c}</Text>
              </View>
            ))}
            {!!guide.breathe && (
              <View style={[styles.bullet, { marginTop: 6 }]}>
                <Ionicons name="leaf-outline" size={18} color={t.accent} />
                <Text style={{ color: t.muted, flex: 1, fontSize: 14, lineHeight: 20 }}>{guide.breathe}</Text>
              </View>
            )}
          </View>
        )}

        {best && (
          <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
            <Text style={[styles.h2, { color: t.text }]}>Your progress</Text>
            <Text style={{ color: t.muted, marginBottom: 8 }}>
              Best set: <Text style={{ color: t.text, fontWeight: '700' }}>{best.topWeight ? `${formatWeightUnit(best.topWeight, u)} × ${best.topReps}` : `${best.topReps} reps`}</Text>
              {weighted ? ` · est. 1-rep max ${formatWeight(best.best, u)} ${unitLabel(u)}` : ''} ({shortDate(best.date, today)})
            </Text>
            {series.length >= 2 && <Chart t={t} values={series.map((s) => s.best)} />}
            <Text style={{ color: t.faint, fontSize: 12, marginTop: 4 }}>{weighted ? 'Estimated 1-rep max per session' : 'Best reps per session'}</Text>
            {series
              .slice(-5)
              .reverse()
              .map((s, i) => (
                <View key={i} style={[styles.histRow, { borderColor: t.border }]}>
                  <Text style={{ color: t.muted, flex: 1 }}>{shortDate(s.date, today)}</Text>
                  <Text style={{ color: t.text, fontWeight: '600' }}>{s.topWeight ? `${formatWeightUnit(s.topWeight, u)} × ${s.topReps}` : `${s.topReps} reps`}</Text>
                </View>
              ))}
          </View>
        )}

        <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
          <Text style={[styles.h2, { color: t.text }]}>How to do it</Text>
          {how.steps.length ? (
            how.steps.map((s, i) => (
              <View key={i} style={styles.step}>
                <View style={[styles.num, { backgroundColor: t.accentSoft }]}>
                  <Text style={{ color: t.accent, fontWeight: '800' }}>{i + 1}</Text>
                </View>
                <Text style={{ color: t.text, flex: 1, fontSize: 15, lineHeight: 22 }}>{s}</Text>
              </View>
            ))
          ) : (
            <Text style={{ color: t.muted }}>No step-by-step for this one. The video and form tips above cover it.</Text>
          )}
          {how.tips.map((tip, i) => (
            <View key={i} style={[styles.tip, { backgroundColor: t.warnSoft }]}>
              <Ionicons name="alert-circle-outline" size={18} color={t.warn} />
              <Text style={{ color: t.text, flex: 1, fontSize: 14, lineHeight: 20 }}>{tip}</Text>
            </View>
          ))}
          {!!benefits && <Text style={{ color: t.muted, fontSize: 14, lineHeight: 20, marginTop: 8 }}>{benefits}</Text>}
        </View>
        <Text style={{ color: t.faint, fontSize: 12, marginTop: 12 }}>
          {e.source === 'wger'
            ? 'From wger.de (CC-BY-SA). '
            : e.source === 'custom'
              ? 'An exercise you added. '
              : e.origin === 'everkinetic'
                ? 'From everkinetic (CC BY-SA 4.0), illustrations by Greg Priday. '
                : e.origin === 'yoga'
                  ? 'Pose from yoga-api by Alexandre Cumplido Bou (MIT). '
                  : e.origin === 'app'
                    ? 'Instructions written for this app. '
                    : 'From the Free Exercise DB (public domain). '}
          {e.url && (
            <Text style={{ color: t.accent }} onPress={() => Linking.openURL(e.url!)}>
              View source
            </Text>
          )}
        </Text>
      </ScrollView>
    </View>
  );
}

function Chart({ t, values }: { t: Theme; values: number[] }) {
  const [w, setW] = useState(300);
  const h = 110;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const x = (i: number) => 8 + (i / (values.length - 1)) * (w - 16);
  const y = (v: number) => 8 + (1 - (v - lo) / span) * (h - 16);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Svg width={w} height={h}>
        <Path d={d} stroke={t.accent} strokeWidth={3} fill="none" strokeLinejoin="round" />
        {values.map((v, i) => (
          <Circle key={i} cx={x(i)} cy={y(v)} r={3.5} fill={t.accent} />
        ))}
      </Svg>
    </View>
  );
}

function Tag({ t, text, strong }: { t: Theme; text: string; strong?: boolean }) {
  return (
    <View style={{ backgroundColor: strong ? t.accent : t.accentSoft, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Text style={{ color: strong ? '#fff' : t.accent, fontWeight: '700', fontSize: 12.5 }}>{text}</Text>
    </View>
  );
}

function Fact({ t, label, value }: { t: Theme; label: string; value: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ color: t.muted, fontSize: 11.5 }}>{label}</Text>
      <Text style={{ color: t.text, fontWeight: '700', marginTop: 2, textTransform: 'capitalize', textAlign: 'center' }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bullet: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginBottom: 6 },
  tip: { flexDirection: 'row', gap: 8, borderRadius: 12, padding: 10, marginTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  photo: { height: 240, borderRadius: 20, overflow: 'hidden' },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  frameDots: { position: 'absolute', bottom: 10, alignSelf: 'center', flexDirection: 'row', gap: 6 },
  frameDot: { width: 8, height: 8, borderRadius: 4 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  facts: { flexDirection: 'row', borderRadius: 16, paddingVertical: 14, marginTop: 16 },
  card: { borderRadius: 18, padding: 16, marginTop: 14 },
  h2: { fontSize: 17, fontWeight: '800', marginBottom: 10 },
  step: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  histRow: { flexDirection: 'row', paddingVertical: 7, borderTopWidth: StyleSheet.hairlineWidth },
});
