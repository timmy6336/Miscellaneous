// Body composition scans: add one from a report (PDF/photo, read on the phone)
// or by hand, see progress between scans, and muscle balance.

import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { BodyScan, balanceNotes, LB, parseScanText, scanChange, SCAN_FIELDS } from '../bodyScan';
import { Button, Field, IconButton, Sheet } from '../components/ui';
import { shortDate } from '../dates';
import { ocrAvailable, readFileText } from '../ocr';
import { useStore } from '../store';
import { shadow, Theme } from '../theme';
import { newId } from '../types';

type Units = 'imperial' | 'metric';
const showMass = (kg: number | null | undefined, u: Units) => (kg == null ? '—' : `${Math.round((u === 'imperial' ? kg / LB : kg) * 10) / 10} ${u === 'imperial' ? 'lb' : 'kg'}`);
const signed = (n: number, unit: string) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n)}${unit}`;

export function BodyScans({ onBack }: { onBack: () => void }) {
  const { t, scans, profile, today, deleteScan } = useStore();
  const u = profile.units;
  const [editing, setEditing] = useState<Partial<BodyScan> | null>(null);
  const [reading, setReading] = useState(false);
  const sorted = useMemo(() => [...scans].sort((a, b) => b.date.localeCompare(a.date)), [scans]);
  const latest = sorted[0] ?? null;
  const change = scanChange(scans, 'previous');
  const overall = scans.length > 2 ? scanChange(scans, 'first') : null;
  const notes = balanceNotes(latest);

  const readReport = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]) return;
      setReading(true);
      const text = await readFileText(res.assets[0].uri, res.assets[0].mimeType);
      const r = parseScanText(text);
      setReading(false);
      if (r.found < 2) {
        Alert.alert('Couldn’t read that report', 'Enter the numbers yourself instead; it only takes a minute.');
        setEditing({ date: today, source: 'manual' });
        return;
      }
      setEditing({ ...r.scan, date: r.date ?? today, from: r.from, source: 'report' });
    } catch (e) {
      setReading(false);
      Alert.alert('Couldn’t read that file', (e as Error).message);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <IconButton t={t} icon="arrow-back" label="Back" color={t.text} onPress={onBack} />
        <Text style={{ color: t.text, fontSize: 20, fontWeight: '800', flex: 1 }}>Body scans</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
        <Text style={{ color: t.muted, lineHeight: 20 }}>
          Add the report from a smart scale or body scan (Fit Profile, InBody…). Your weight, body fat and measured resting burn update, so calorie estimates get more accurate, and you can see what each block of training did.
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
          {ocrAvailable && (
            <Button t={t} icon={reading ? undefined : 'document-text-outline'} label={reading ? 'Reading…' : 'Read a report'} onPress={readReport} disabled={reading} style={{ flex: 1 }} />
          )}
          <Button t={t} kind="secondary" icon="create-outline" label="Type it in" onPress={() => setEditing({ date: today, source: 'manual' })} style={{ flex: 1 }} />
        </View>
        {reading && <ActivityIndicator color={t.accent} style={{ marginTop: 10 }} />}
        {ocrAvailable && <Text style={{ color: t.faint, fontSize: 12, marginTop: 6 }}>PDF or a screenshot. It’s read on your phone; you check the numbers before saving.</Text>}

        {latest && (
          <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>
              Latest · {shortDate(latest.date, today)}
              {latest.from ? ` · ${latest.from}` : ''}
            </Text>
            <View style={styles.big}>
              <Big t={t} value={showMass(latest.weightKg, u)} label="weight" />
              <Big t={t} value={latest.bodyFatPct != null ? `${latest.bodyFatPct}%` : '—'} label="body fat" />
              <Big t={t} value={showMass(latest.skeletalMuscleKg, u)} label="skeletal muscle" />
            </View>
            {change && (
              <View style={[styles.change, { backgroundColor: t.inputBg }]}>
                <Text style={{ color: t.text, fontWeight: '700' }}>Since {shortDate(change.from, today)}</Text>
                <ChangeLine t={t} change={change} u={u} />
              </View>
            )}
            {overall && (
              <View style={[styles.change, { backgroundColor: t.goodSoft }]}>
                <Text style={{ color: t.text, fontWeight: '700' }}>Since your first scan ({shortDate(overall.from, today)})</Text>
                <ChangeLine t={t} change={overall} u={u} />
              </View>
            )}
          </View>
        )}

        {scans.length >= 2 && (
          <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
            <Text style={[styles.h2, { color: t.text }]}>Trends</Text>
            <Trend t={t} label="Skeletal muscle" color={t.good} values={[...sorted].reverse().map((s) => s.skeletalMuscleKg)} fmt={(v) => showMass(v, u)} />
            <Trend t={t} label="Body fat" color={t.warn} values={[...sorted].reverse().map((s) => s.bodyFatPct)} fmt={(v) => `${v}%`} />
            <Trend t={t} label="Weight" color={t.accent} values={[...sorted].reverse().map((s) => s.weightKg)} fmt={(v) => showMass(v, u)} />
          </View>
        )}

        {latest?.lean && (
          <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
            <Text style={[styles.h2, { color: t.text }]}>Muscle balance</Text>
            <Row t={t} k="Arms (left · right)" v={`${showMass(latest.lean.armL, u)} · ${showMass(latest.lean.armR, u)}`} />
            <Row t={t} k="Legs (left · right)" v={`${showMass(latest.lean.legL, u)} · ${showMass(latest.lean.legR, u)}`} />
            <Row t={t} k="Trunk" v={showMass(latest.lean.trunk, u)} />
            {notes.length ? (
              notes.map((n, i) => (
                <View key={i} style={[styles.note, { backgroundColor: t.warnSoft }]}>
                  <Ionicons name="git-compare-outline" size={18} color={t.warn} />
                  <Text style={{ color: t.text, flex: 1, fontSize: 13.5, lineHeight: 19 }}>{n}</Text>
                </View>
              ))
            ) : (
              <Text style={{ color: t.good, marginTop: 8 }}>Left and right are within 5% of each other. Nicely balanced.</Text>
            )}
          </View>
        )}

        {sorted.length > 0 && <Text style={[styles.section, { color: t.muted }]}>All scans</Text>}
        {sorted.map((s) => (
          <Pressable key={s.id} onPress={() => setEditing(s)} style={[styles.row, { backgroundColor: t.card }, shadow(t)]} accessibilityRole="button">
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontWeight: '700' }}>{shortDate(s.date, today)}</Text>
              <Text style={{ color: t.muted, fontSize: 12.5 }}>
                {[showMass(s.weightKg, u), s.bodyFatPct != null ? `${s.bodyFatPct}% fat` : null, s.skeletalMuscleKg ? `${showMass(s.skeletalMuscleKg, u)} muscle` : null].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={t.faint} />
          </Pressable>
        ))}
        {!!scans.length && <Text style={{ color: t.faint, fontSize: 12, marginTop: 12, lineHeight: 17 }}>Home scales estimate body fat and muscle from electrical resistance; single readings swing with water and food. Compare scans taken the same way (same time of day, before eating) and watch the trend.</Text>}
      </ScrollView>

      <ScanSheet
        scan={editing}
        onClose={() => setEditing(null)}
        onDelete={(id) =>
          Alert.alert('Delete this scan?', undefined, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => (deleteScan(id), setEditing(null)) },
          ])
        }
      />
    </View>
  );
}

function ScanSheet({ scan, onClose, onDelete }: { scan: Partial<BodyScan> | null; onClose: () => void; onDelete: (id: string) => void }) {
  const { t, profile, today, saveScan } = useStore();
  const u = profile.units;
  const imperial = u === 'imperial';
  const [vals, setVals] = useState<Record<string, string>>({});
  const [date, setDate] = useState(today);
  const [key, setKey] = useState<string | null>(null);
  // Fill the form when a scan is opened.
  const id = scan ? (scan.id ?? 'new') + (scan.date ?? '') + (scan.weightKg ?? '') : null;
  if (scan && id !== key) {
    setKey(id);
    setDate(scan.date ?? today);
    const v: Record<string, string> = {};
    for (const f of SCAN_FIELDS) {
      const x = scan[f.key] as number | null | undefined;
      if (x != null) v[f.key] = String(f.unit === 'mass' ? Math.round((imperial ? x / LB : x) * 10) / 10 : x);
    }
    for (const k of ['armL', 'armR', 'trunk', 'legL', 'legR'] as const) {
      const x = scan.lean?.[k];
      if (x != null) v[k] = String(Math.round((imperial ? x / LB : x) * 10) / 10);
    }
    setVals(v);
  }
  if (!scan && key) setKey(null);

  const num = (k: string) => {
    const n = parseFloat((vals[k] ?? '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  };
  const kg = (k: string) => {
    const n = num(k);
    return n == null ? null : Math.round((imperial ? n * LB : n) * 100) / 100;
  };
  const save = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return Alert.alert('Check the date', 'Use the format YYYY-MM-DD.');
    const out: BodyScan = {
      id: scan?.id ?? newId(),
      date,
      weightKg: kg('weightKg'),
      bodyFatPct: num('bodyFatPct'),
      fatMassKg: kg('fatMassKg'),
      skeletalMuscleKg: kg('skeletalMuscleKg'),
      leanMassKg: kg('leanMassKg'),
      bmr: num('bmr'),
      visceralFat: num('visceralFat'),
      waterPct: num('waterPct'),
      metabolicAge: num('metabolicAge'),
      waistHip: num('waistHip'),
      lean: ['armL', 'armR', 'trunk', 'legL', 'legR'].some((k) => num(k) != null) ? { armL: kg('armL'), armR: kg('armR'), trunk: kg('trunk'), legL: kg('legL'), legR: kg('legR') } : null,
      source: scan?.source ?? 'manual',
      from: scan?.from ?? null,
    };
    const bad = SCAN_FIELDS.filter((f) => {
      const v = out[f.key] as number | null;
      return v != null && (v < f.min || v > f.max);
    });
    if (bad.length) return Alert.alert('Check these numbers', bad.map((f) => f.label).join(', ') + ' look out of range.');
    if (!out.weightKg && !out.bodyFatPct) return Alert.alert('Add at least weight or body fat');
    saveScan(out);
    onClose();
  };
  const unit = (f: (typeof SCAN_FIELDS)[number]) => (f.unit === 'mass' ? (imperial ? ' (lb)' : ' (kg)') : f.unit === '%' ? ' (%)' : f.unit === 'kcal' ? ' (kcal)' : '');
  const field = (k: string, label: string) => (
    <View key={k} style={{ width: '48%' }}>
      <Field t={t} label={label} value={vals[k] ?? ''} onChangeText={(v) => setVals({ ...vals, [k]: v })} keyboardType="decimal-pad" />
    </View>
  );
  return (
    <Sheet t={t} visible={!!scan} onClose={onClose} title={scan?.id ? 'Edit scan' : scan?.source === 'report' ? 'Check the numbers' : 'Add a scan'} footer={<Button t={t} icon="checkmark" label="Save scan" onPress={save} style={{ marginTop: 10 }} />}>
      {scan?.source === 'report' && !scan.id && (
        <Text style={{ color: t.muted, fontSize: 13, marginBottom: 10, lineHeight: 18 }}>
          Read from your {scan.from ?? 'report'}. Compare with the report and fix anything that’s off; blanks weren’t found.
        </Text>
      )}
      <Field t={t} label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} autoCapitalize="none" />
      <View style={styles.grid}>{SCAN_FIELDS.map((f) => field(f.key, f.label + unit(f)))}</View>
      <Text style={[styles.section, { color: t.muted, marginTop: 4 }]}>Muscle by body part (optional){imperial ? ' · lb' : ' · kg'}</Text>
      <View style={styles.grid}>
        {field('armL', 'Left arm')}
        {field('armR', 'Right arm')}
        {field('legL', 'Left leg')}
        {field('legR', 'Right leg')}
        {field('trunk', 'Trunk')}
      </View>
      {!!scan?.id && (
        <Pressable onPress={() => onDelete(scan.id!)} style={{ alignSelf: 'center', padding: 10 }}>
          <Text style={{ color: t.error }}>Delete scan</Text>
        </Pressable>
      )}
    </Sheet>
  );
}

function ChangeLine({ t, change, u }: { t: Theme; change: NonNullable<ReturnType<typeof scanChange>>; u: Units }) {
  const m = (kg: number | null) => (kg == null ? null : Math.round((u === 'imperial' ? kg / LB : kg) * 10) / 10);
  const parts = [
    change.muscle != null ? `Muscle ${signed(m(change.muscle)!, u === 'imperial' ? ' lb' : ' kg')}` : null,
    change.fat != null ? `Fat ${signed(m(change.fat)!, u === 'imperial' ? ' lb' : ' kg')}` : null,
    change.bodyFat != null ? `Body fat ${signed(change.bodyFat, ' pts')}` : null,
    change.weight != null ? `Weight ${signed(m(change.weight)!, u === 'imperial' ? ' lb' : ' kg')}` : null,
  ].filter(Boolean);
  const good = (change.muscle ?? 0) >= 0 && (change.fat ?? 0) <= 0 && (change.muscle || change.fat);
  return (
    <Text style={{ color: t.text, marginTop: 2, lineHeight: 20 }}>
      {parts.join(' · ')}
      {good ? '  💪' : ''}
    </Text>
  );
}

function Trend({ t, label, color, values, fmt }: { t: Theme; label: string; color: string; values: (number | null)[]; fmt: (v: number) => string }) {
  const pts = values.map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => p.v != null);
  if (pts.length < 2) return null;
  const w = 220;
  const h = 44;
  const min = Math.min(...pts.map((p) => p.v));
  const max = Math.max(...pts.map((p) => p.v));
  const x = (i: number) => (i / Math.max(1, values.length - 1)) * (w - 8) + 4;
  const y = (v: number) => (max === min ? h / 2 : h - 4 - ((v - min) / (max - min)) * (h - 8));
  const d = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i)},${y(p.v)}`).join(' ');
  const last = pts[pts.length - 1];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
      <View style={{ width: 96 }}>
        <Text style={{ color: t.muted, fontSize: 12.5 }}>{label}</Text>
        <Text style={{ color: t.text, fontWeight: '800' }}>{fmt(last.v)}</Text>
      </View>
      <Svg width={w} height={h}>
        <Path d={d} stroke={color} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
        <Circle cx={x(last.i)} cy={y(last.v)} r={4} fill={color} />
      </Svg>
    </View>
  );
}

function Big({ t, value, label }: { t: Theme; value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ color: t.text, fontSize: 19, fontWeight: '800' }}>{value}</Text>
      <Text style={{ color: t.muted, fontSize: 12 }}>{label}</Text>
    </View>
  );
}

function Row({ t, k, v }: { t: Theme; k: string; v: string }) {
  return (
    <View style={{ flexDirection: 'row', paddingVertical: 5 }}>
      <Text style={{ color: t.muted, flex: 1 }}>{k}</Text>
      <Text style={{ color: t.text, fontWeight: '700' }}>{v}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  card: { borderRadius: 18, padding: 16, marginTop: 14 },
  big: { flexDirection: 'row', marginTop: 10 },
  change: { borderRadius: 12, padding: 10, marginTop: 12 },
  h2: { fontSize: 17, fontWeight: '800' },
  note: { flexDirection: 'row', gap: 8, borderRadius: 12, padding: 10, marginTop: 10 },
  section: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 18, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, padding: 12, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
});
