// Record a weigh-in.

import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { formatWeight, kgToLb, lbToKg } from '../body';
import { shortDate } from '../dates';
import { useStore } from '../store';
import { Button, IconButton, Sheet } from './ui';

export function WeightSheet({ visible, onClose, date }: { visible: boolean; onClose: () => void; date: string }) {
  const { t } = useStore();
  return (
    <Sheet t={t} visible={visible} onClose={onClose} title="Log your weight">
      {visible && <Body date={date} onDone={onClose} />}
    </Sheet>
  );
}

function Body({ date, onDone }: { date: string; onDone: () => void }) {
  const { t, weights, profile, logWeight, today } = useStore();
  const imperial = profile?.units === 'imperial';
  const existing = weights.find((w) => w.date === date);
  const last = existing?.kg ?? weights[weights.length - 1]?.kg ?? profile?.weightKg ?? 75;
  const toShown = (kg: number) => (imperial ? kgToLb(kg) : kg);
  const [text, setText] = useState(toShown(last).toFixed(1));
  const value = parseFloat(text.replace(',', '.'));
  const kg = Number.isFinite(value) ? (imperial ? lbToKg(value) : value) : NaN;
  const valid = kg > 25 && kg < 400;
  const bump = (d: number) => setText((v) => (Math.round((parseFloat(v.replace(',', '.')) + d) * 10) / 10 || 0).toFixed(1));
  const prev = weights.filter((w) => w.date < date).slice(-1)[0];

  return (
    <View>
      <Text style={{ color: t.muted, marginBottom: 14 }}>
        {date === today ? 'Today' : shortDate(date, today)} · best first thing in the morning
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <IconButton t={t} icon="remove-circle-outline" size={36} color={t.accent} label="Less" onPress={() => bump(-0.1)} />
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          <TextInput
            value={text}
            onChangeText={setText}
            keyboardType="decimal-pad"
            selectTextOnFocus
            style={{ color: t.text, fontSize: 44, fontWeight: '800', minWidth: 120, textAlign: 'center', backgroundColor: t.inputBg, borderRadius: 14, paddingVertical: 6 }}
            accessibilityLabel="Weight"
          />
          <Text style={{ color: t.muted, fontSize: 18, fontWeight: '600' }}>{imperial ? 'lb' : 'kg'}</Text>
        </View>
        <IconButton t={t} icon="add-circle-outline" size={36} color={t.accent} label="More" onPress={() => bump(0.1)} />
      </View>
      {prev && valid && (
        <Text style={{ color: t.muted, textAlign: 'center', marginTop: 12 }}>
          Last weigh-in {formatWeight(prev.kg, profile?.units ?? 'metric')} ({kg - prev.kg >= 0 ? '+' : '−'}
          {formatWeight(Math.abs(kg - prev.kg), profile?.units ?? 'metric')}). Daily ups and downs are normal; the trend is what counts.
        </Text>
      )}
      <Button t={t} icon="checkmark" label={existing ? 'Update' : 'Save'} disabled={!valid} onPress={() => (logWeight(date, Math.round(kg * 100) / 100), onDone())} style={{ marginTop: 18 }} />
    </View>
  );
}
