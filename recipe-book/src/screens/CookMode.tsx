// Cook mode: one big step at a time, screen kept on, tap a time in a step to start a timer.

import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, Vibration, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { findTimers, formatClock } from '../cooking';
import { useStore } from '../store';
import { Recipe } from '../types';
import { formatQty, unitLabel } from '../units';

type Timer = { id: number; label: string; step: number; total: number; endsAt: number; done: boolean; pausedLeft: number | null };

export function CookMode({ recipe: r, scale, visible, onClose, onFinished }: { recipe: Recipe; scale: number; visible: boolean; onClose: () => void; onFinished: () => void }) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {visible && <Body r={r} scale={scale} onClose={onClose} onFinished={onFinished} />}
    </Modal>
  );
}

function Body({ r, scale, onClose, onFinished }: { r: Recipe; scale: number; onClose: () => void; onFinished: () => void }) {
  useKeepAwake();
  const { t } = useStore();
  const [step, setStep] = useState(0);
  const [showIngredients, setShowIngredients] = useState(false);
  const [timers, setTimers] = useState<Timer[]>([]);
  const [now, setNow] = useState(Date.now());
  const nextId = useRef(1);
  const total = r.steps.length;
  const last = step >= total - 1;

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, []);

  // Ring when a timer finishes.
  useEffect(() => {
    const finished = timers.filter((x) => !x.done && x.pausedLeft == null && x.endsAt <= now);
    if (!finished.length) return;
    setTimers((ts) => ts.map((x) => (finished.some((f) => f.id === x.id) ? { ...x, done: true } : x)));
    Vibration.vibrate([0, 600, 300, 600, 300, 600]);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    Alert.alert('⏰ Time’s up', finished.map((f) => `Step ${f.step + 1}: ${f.label}`).join('\n'), [{ text: 'OK', onPress: () => Vibration.cancel() }]);
  }, [now, timers]);

  const start = (label: string, seconds: number) => {
    Haptics.selectionAsync().catch(() => {});
    setTimers((ts) => [...ts, { id: nextId.current++, label, step, total: seconds, endsAt: Date.now() + seconds * 1000, done: false, pausedLeft: null }]);
  };
  const left = (x: Timer) => (x.pausedLeft != null ? x.pausedLeft : Math.max(0, (x.endsAt - now) / 1000));
  const pause = (x: Timer) =>
    setTimers((ts) => ts.map((y) => (y.id !== x.id ? y : y.pausedLeft != null ? { ...y, pausedLeft: null, endsAt: Date.now() + y.pausedLeft * 1000 } : { ...y, pausedLeft: left(y) })));
  const remove = (x: Timer) => setTimers((ts) => ts.filter((y) => y.id !== x.id));

  const text = r.steps[step]?.text ?? '';
  const found = findTimers(text);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={styles.top}>
        <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close cook mode">
          <Ionicons name="close" size={28} color={t.text} />
        </Pressable>
        <Text style={{ color: t.text, fontWeight: '700', fontSize: 16, flex: 1, textAlign: 'center' }} numberOfLines={1}>
          {r.name}
        </Text>
        <Pressable onPress={() => setShowIngredients((s) => !s)} hitSlop={10} accessibilityLabel="Ingredients">
          <Ionicons name={showIngredients ? 'list' : 'list-outline'} size={26} color={showIngredients ? t.accent : t.text} />
        </Pressable>
      </View>

      {/* Progress dots */}
      <View style={styles.progress}>
        {r.steps.map((s, i) => (
          <Pressable key={s.id} onPress={() => setStep(i)} style={[styles.dash, { backgroundColor: i <= step ? t.accent : t.border }]} hitSlop={6} />
        ))}
      </View>

      {showIngredients ? (
        <ScrollView contentContainerStyle={{ padding: 22 }}>
          <Text style={[styles.kicker, { color: t.muted }]}>Ingredients{scale !== 1 ? ` (×${Math.round(scale * 100) / 100})` : ''}</Text>
          {r.ingredients.map((i) => (
            <Text key={i.id} style={{ color: t.text, fontSize: 19, lineHeight: 30 }}>
              <Text style={{ fontWeight: '700' }}>{[formatQty(i.qty, scale), unitLabel(i.unit, (i.qty?.max ?? 1) * scale)].filter(Boolean).join(' ')} </Text>
              {i.name}
              {i.note ? <Text style={{ color: t.muted }}>, {i.note}</Text> : null}
              {i.optional ? <Text style={{ color: t.accent, fontSize: 14 }}> optional</Text> : null}
            </Text>
          ))}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 22, flexGrow: 1 }}>
          {total === 0 ? (
            <Text style={{ color: t.muted, fontSize: 18 }}>This recipe has no steps yet.</Text>
          ) : (
            <>
              <Text style={[styles.kicker, { color: t.accent }]}>
                Step {step + 1} of {total}
              </Text>
              <Text style={{ color: t.text, fontSize: 26, lineHeight: 38, fontWeight: '500' }}>{text}</Text>
              {found.length > 0 && (
                <View style={styles.timerChips}>
                  {found.map((f, i) => (
                    <Pressable key={i} onPress={() => start(f.label, f.seconds)} style={({ pressed }) => [styles.timerChip, { backgroundColor: t.accentSoft, opacity: pressed ? 0.6 : 1 }]} accessibilityRole="button">
                      <Ionicons name="timer-outline" size={20} color={t.accent} />
                      <Text style={{ color: t.accent, fontWeight: '700', fontSize: 16 }}>Start {f.label} timer</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </>
          )}
        </ScrollView>
      )}

      {/* Running timers */}
      {timers.length > 0 && (
        <View style={[styles.timers, { borderColor: t.border }]}>
          {timers.map((x) => {
            const l = left(x);
            return (
              <View key={x.id} style={[styles.timerRow, { backgroundColor: x.done ? t.madeSoft : t.card }]}>
                <Ionicons name={x.done ? 'alarm' : 'timer-outline'} size={20} color={x.done ? t.made : t.accent} />
                <Text style={{ color: t.muted, flex: 1 }} numberOfLines={1}>
                  Step {x.step + 1} · {x.label}
                </Text>
                <Text style={{ color: x.done ? t.made : t.text, fontWeight: '800', fontSize: 20, fontVariant: ['tabular-nums'] }}>{x.done ? 'Done' : formatClock(l)}</Text>
                {!x.done && (
                  <Pressable onPress={() => pause(x)} hitSlop={8} accessibilityLabel={x.pausedLeft != null ? 'Resume' : 'Pause'}>
                    <Ionicons name={x.pausedLeft != null ? 'play' : 'pause'} size={20} color={t.text} />
                  </Pressable>
                )}
                <Pressable onPress={() => remove(x)} hitSlop={8} accessibilityLabel="Remove timer">
                  <Ionicons name="close" size={20} color={t.muted} />
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      <View style={styles.nav}>
        <Pressable onPress={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0} style={[styles.navBtn, { backgroundColor: t.inputBg, opacity: step === 0 ? 0.4 : 1 }]}>
          <Ionicons name="arrow-back" size={22} color={t.text} />
          <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>Back</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            if (last) {
              Alert.alert('All done! 🎉', 'Log that you made this today?', [
                { text: 'Not now', style: 'cancel', onPress: onClose },
                { text: 'Yes, log it', onPress: onFinished },
              ]);
            } else setStep((s) => s + 1);
          }}
          style={[styles.navBtn, { backgroundColor: t.accent, flex: 1.6 }]}
        >
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{last ? 'Finish' : 'Next step'}</Text>
          <Ionicons name={last ? 'checkmark' : 'arrow-forward'} size={22} color="#fff" />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 10 },
  progress: { flexDirection: 'row', gap: 4, paddingHorizontal: 18 },
  dash: { flex: 1, height: 5, borderRadius: 3 },
  kicker: { fontSize: 13, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 12 },
  timerChips: { gap: 10, marginTop: 24 },
  timerChip: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 24 },
  timers: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingTop: 10, gap: 8 },
  timerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  nav: { flexDirection: 'row', gap: 12, padding: 16 },
  navBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 56, borderRadius: 16 },
});
