// Where you train and what's there.

import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Field, IconButton } from '../components/ui';
import { EQUIPMENT, Equipment, isAvailable, Location } from '../equipment';
import { useStore } from '../store';
import { shadow, Theme } from '../theme';
import { newId } from '../types';
import { formatWeight, fromShown, unitLabel } from '../units';

export function EquipmentScreen({ onBack }: { onBack: () => void }) {
  const { t, settings, updateSettings, profile, library } = useStore();
  const u = profile.units;
  const [editing, setEditing] = useState<string | null>(settings.locationId);
  const locations = settings.locations;
  const save = (list: Location[], locationId = settings.locationId) => updateSettings({ locations: list, locationId });
  const update = (id: string, patch: Partial<Location>) => save(locations.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <IconButton t={t} icon="arrow-back" label="Back" color={t.text} onPress={onBack} />
        <Text style={{ color: t.text, fontSize: 20, fontWeight: '800', flex: 1 }}>Where you train</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: t.muted, lineHeight: 20, marginBottom: 6 }}>
          Pick where you are now. Workouts are built only from exercises you can do there, swaps suggest things you have, and weight suggestions stop at your heaviest dumbbell.
        </Text>
        <Pressable onPress={() => updateSettings({ locationId: null })} style={[styles.anywhere, { borderColor: settings.locationId == null ? t.accent : t.border }]}>
          <Ionicons name={settings.locationId == null ? 'radio-button-on' : 'radio-button-off'} size={22} color={settings.locationId == null ? t.accent : t.faint} />
          <Text style={{ color: t.text, fontWeight: '600', flex: 1 }}>Anywhere (no equipment limits)</Text>
        </Pressable>
        {locations.map((l) => {
          const active = settings.locationId === l.id;
          const open = editing === l.id;
          const count = library.filter((e) => e.category !== 'stretching' && isAvailable(e, l)).length;
          return (
            <View key={l.id} style={[styles.card, { backgroundColor: t.card, borderColor: active ? t.accent : 'transparent' }, shadow(t)]}>
              <View style={styles.row}>
                <Pressable onPress={() => updateSettings({ locationId: l.id })} hitSlop={8} accessibilityLabel={`Train at ${l.name}`}>
                  <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={24} color={active ? t.accent : t.faint} />
                </Pressable>
                <Pressable style={{ flex: 1 }} onPress={() => setEditing(open ? null : l.id)}>
                  <Text style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>{l.name || 'Unnamed'}</Text>
                  <Text style={{ color: t.muted, fontSize: 12.5 }} numberOfLines={2}>
                    {l.equipment.length ? l.equipment.map((k) => EQUIPMENT.find((x) => x.key === k)?.label).join(', ') : 'Bodyweight only'}
                    {l.maxDumbbellKg && l.equipment.includes('dumbbells') ? ` · dumbbells to ${formatWeight(l.maxDumbbellKg, u)} ${unitLabel(u)}` : ''} · {count} exercises
                  </Text>
                </Pressable>
                <IconButton t={t} icon={open ? 'chevron-up' : 'create-outline'} label={open ? 'Close' : 'Edit'} onPress={() => setEditing(open ? null : l.id)} />
              </View>
              {open && <LocationEditor t={t} l={l} units={u} onChange={(p) => update(l.id, p)} onDelete={() => Alert.alert(`Delete ${l.name}?`, undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => save(locations.filter((x) => x.id !== l.id), active ? null : settings.locationId) }])} />}
            </View>
          );
        })}
        <Button
          t={t}
          kind="secondary"
          icon="add"
          label="Add a place"
          onPress={() => {
            const l: Location = { id: newId(), name: 'New place', equipment: [], maxDumbbellKg: null, maxKettlebellKg: null };
            save([...locations, l], l.id);
            setEditing(l.id);
          }}
          style={{ marginTop: 14 }}
        />
      </ScrollView>
    </View>
  );
}

function LocationEditor({ t, l, units, onChange, onDelete }: { t: Theme; l: Location; units: 'imperial' | 'metric'; onChange: (p: Partial<Location>) => void; onDelete: () => void }) {
  const [db, setDb] = useState(l.maxDumbbellKg ? formatWeight(l.maxDumbbellKg, units) : '');
  const [kb, setKb] = useState(l.maxKettlebellKg ? formatWeight(l.maxKettlebellKg, units) : '');
  const toggle = (k: Equipment) => onChange({ equipment: l.equipment.includes(k) ? l.equipment.filter((x) => x !== k) : [...l.equipment, k] });
  const weight = (v: string) => {
    const n = parseFloat(v.replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? fromShown(n, units) : null;
  };
  return (
    <View style={{ marginTop: 14 }}>
      <Field t={t} label="Name" value={l.name} onChangeText={(name) => onChange({ name })} />
      <Text style={[styles.label, { color: t.muted }]}>EQUIPMENT HERE</Text>
      <View style={styles.grid}>
        {EQUIPMENT.map((e) => {
          const on = l.equipment.includes(e.key);
          return (
            <Pressable key={e.key} onPress={() => toggle(e.key)} style={[styles.item, { backgroundColor: on ? t.accentSoft : t.inputBg, borderColor: on ? t.accent : 'transparent' }]} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
              <Text style={{ fontSize: 18 }}>{e.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontWeight: on ? '700' : '500', fontSize: 13.5 }}>{e.label}</Text>
                {e.detail && <Text style={{ color: t.muted, fontSize: 11 }}>{e.detail}</Text>}
              </View>
              {on && <Ionicons name="checkmark-circle" size={18} color={t.accent} />}
            </Pressable>
          );
        })}
      </View>
      <Text style={{ color: t.faint, fontSize: 12, marginBottom: 10 }}>Bodyweight exercises are always included.</Text>
      {(l.equipment.includes('dumbbells') || l.equipment.includes('kettlebells')) && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {l.equipment.includes('dumbbells') && (
            <View style={{ flex: 1 }}>
              <Field t={t} label={`Heaviest dumbbell (${unitLabel(units)})`} value={db} onChangeText={(v) => (setDb(v), onChange({ maxDumbbellKg: weight(v) }))} keyboardType="decimal-pad" placeholder="no limit" />
            </View>
          )}
          {l.equipment.includes('kettlebells') && (
            <View style={{ flex: 1 }}>
              <Field t={t} label={`Heaviest kettlebell (${unitLabel(units)})`} value={kb} onChangeText={(v) => (setKb(v), onChange({ maxKettlebellKg: weight(v) }))} keyboardType="decimal-pad" placeholder="no limit" />
            </View>
          )}
        </View>
      )}
      <Button t={t} kind="danger" icon="trash-outline" label="Delete this place" onPress={onDelete} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  anywhere: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderRadius: 14, padding: 12, marginTop: 10 },
  card: { borderRadius: 18, padding: 14, marginTop: 12, borderWidth: 1.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, width: '48.8%', borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 10, paddingVertical: 8 },
});
