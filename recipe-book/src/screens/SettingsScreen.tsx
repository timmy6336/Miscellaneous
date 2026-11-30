// Settings: appearance, daily goals, units, categories, backup.

import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Button, Field, IconButton, Sheet } from '../components/ui';
import { Segmented } from '../components/visual';
import { GOAL_PRESETS, goalsFromSplit } from '../log';
import { useStore } from '../store';
import { makeBackup, mergeBackup, readBackup } from '../storage';
import { shadow, Theme } from '../theme';
import { Macros } from '../types';

export function SettingsScreen({ onBack, onManageCategories }: { onBack: () => void; onManageCategories: () => void }) {
  const store = useStore();
  const { t, settings, updateSettings, recipes, log } = store;
  const [goals, setGoals] = useState(() => toText(settings.goals));
  const [importing, setImporting] = useState(false);
  const [backupText, setBackupText] = useState('');

  const parsed = fromText(goals);
  const changed = parsed && JSON.stringify(parsed) !== JSON.stringify(settings.goals);
  const macroKcal = parsed ? parsed.protein * 4 + parsed.carbs * 4 + parsed.fat * 9 : 0;

  const doImport = (replace: boolean) => {
    try {
      const backup = readBackup(backupText);
      const current = { recipes: store.recipes, categories: store.categories, settings: store.settings, log: store.log, shopping: store.shopping };
      store.replaceAll(replace ? { ...backup, recipes: backup.recipes } : mergeBackup(current, backup));
      setImporting(false);
      setBackupText('');
      setGoals(toText((replace ? backup : current).settings.goals));
      Alert.alert('Backup restored', `${backup.recipes.length} recipes and ${backup.log.length} log entries ${replace ? 'restored' : 'merged in'}.`);
    } catch (e) {
      Alert.alert('Couldn’t restore', (e as Error).message);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <IconButton t={t} icon="arrow-back" label="Back" color={t.text} onPress={onBack} />
        <Text style={[styles.h1, { color: t.text }]}>Settings</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Card t={t} title="Appearance" icon="color-palette-outline">
          <Segmented
            t={t}
            value={settings.themeMode}
            onChange={(v) => updateSettings({ themeMode: v })}
            options={[
              { value: 'system', label: 'System', icon: 'phone-portrait-outline' },
              { value: 'light', label: 'Light', icon: 'sunny-outline' },
              { value: 'dark', label: 'Dark', icon: 'moon-outline' },
            ]}
          />
        </Card>

        <Card t={t} title="Daily goals" icon="flag-outline">
          <View style={styles.row}>
            {(['kcal', 'protein', 'carbs', 'fat'] as const).map((k) => (
              <View key={k} style={{ flex: 1 }}>
                <Field t={t} label={k === 'kcal' ? 'Calories' : `${cap(k)} g`} value={goals[k]} onChangeText={(v) => setGoals({ ...goals, [k]: v })} keyboardType="number-pad" />
              </View>
            ))}
          </View>
          {parsed && Math.abs(macroKcal - parsed.kcal) > parsed.kcal * 0.08 && (
            <Text style={{ color: t.muted, fontSize: 12.5, marginBottom: 8 }}>
              Your macros add up to about {Math.round(macroKcal)} kcal (protein and carbs 4 kcal/g, fat 9).
            </Text>
          )}
          <Text style={{ color: t.muted, fontSize: 13, marginBottom: 8 }}>Or split your calories:</Text>
          <View style={[styles.row, { flexWrap: 'wrap' }]}>
            {GOAL_PRESETS.map((p) => (
              <Pressable
                key={p.label}
                onPress={() => setGoals(toText(goalsFromSplit(parsed?.kcal || settings.goals.kcal, p.split)))}
                style={[styles.preset, { borderColor: t.border }]}
              >
                <Text style={{ color: t.text, fontWeight: '600' }}>{p.label}</Text>
                <Text style={{ color: t.muted, fontSize: 12 }}>
                  {p.split.protein}/{p.split.carbs}/{p.split.fat}
                </Text>
              </Pressable>
            ))}
          </View>
          <Button t={t} label="Save goals" icon="checkmark" disabled={!changed} onPress={() => parsed && updateSettings({ goals: parsed })} style={{ marginTop: 12 }} />
        </Card>

        <Card t={t} title="Units on recipes" icon="swap-horizontal-outline">
          <Segmented
            t={t}
            value={settings.units}
            onChange={(v) => updateSettings({ units: v })}
            options={[
              { value: 'original', label: 'As written' },
              { value: 'us', label: 'US' },
              { value: 'metric', label: 'Metric' },
            ]}
          />
          <Text style={{ color: t.muted, fontSize: 12.5, marginTop: 8 }}>Cups, ounces and pounds ↔ ml and grams. Spoons, cloves and cans stay as they are.</Text>
        </Card>

        <Card t={t} title="Categories" icon="pricetags-outline">
          <Button t={t} kind="secondary" icon="options-outline" label={`Edit categories (${store.categories.length})`} onPress={onManageCategories} />
        </Card>

        <Card t={t} title="Backup" icon="cloud-upload-outline">
          <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginBottom: 10 }}>
            Everything lives on this phone. Export a backup to save it somewhere safe (email it to yourself, put it in Drive), and paste it back in to restore or move to a new phone. Photos aren't included.
          </Text>
          <View style={styles.row}>
            <Button
              t={t}
              kind="secondary"
              icon="share-outline"
              label="Export"
              style={{ flex: 1 }}
              onPress={() => Share.share({ title: 'Recipe Book backup', message: makeBackup({ recipes, categories: store.categories, settings, log, shopping: store.shopping }) })}
            />
            <Button t={t} kind="secondary" icon="download-outline" label="Restore" style={{ flex: 1 }} onPress={() => setImporting(true)} />
          </View>
          <Text style={{ color: t.faint, fontSize: 12, marginTop: 10 }}>
            {recipes.length} recipes · {log.length} food log entries · {store.shopping.length} shopping items
          </Text>
        </Card>
      </ScrollView>

      <Sheet t={t} visible={importing} onClose={() => setImporting(false)} title="Restore a backup">
        <Field t={t} value={backupText} onChangeText={setBackupText} multiline placeholder="Paste the backup text here" style={{ minHeight: 140, fontSize: 12 }} />
        <View style={styles.row}>
          <Button t={t} label="Merge" icon="git-merge-outline" kind="secondary" style={{ flex: 1 }} disabled={!backupText.trim()} onPress={() => doImport(false)} />
          <Button
            t={t}
            label="Replace all"
            icon="refresh"
            kind="danger"
            style={{ flex: 1 }}
            disabled={!backupText.trim()}
            onPress={() =>
              Alert.alert('Replace everything?', 'Your current recipes, log and list will be replaced by the backup.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Replace', style: 'destructive', onPress: () => doImport(true) },
              ])
            }
          />
        </View>
        <Text style={{ color: t.muted, fontSize: 12.5, marginTop: 8 }}>Merge keeps what's here and adds or updates recipes from the backup.</Text>
      </Sheet>
    </View>
  );
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
type GoalText = Record<keyof Macros, string>;
const toText = (g: Macros): GoalText => ({ kcal: String(g.kcal), protein: String(g.protein), carbs: String(g.carbs), fat: String(g.fat) });
function fromText(g: GoalText): Macros | null {
  const n = (s: string) => Math.round(parseFloat(s));
  const out = { kcal: n(g.kcal), protein: n(g.protein), carbs: n(g.carbs), fat: n(g.fat) };
  return Object.values(out).every((v) => Number.isFinite(v) && v >= 0) && out.kcal > 0 ? out : null;
}

function Card({ t, title, icon, children }: { t: Theme; title: string; icon: React.ComponentProps<typeof Ionicons>['name']; children: React.ReactNode }) {
  return (
    <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
      <View style={styles.cardHead}>
        <Ionicons name={icon} size={18} color={t.accent} />
        <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  h1: { fontSize: 22, fontWeight: '800' },
  card: { borderRadius: 18, padding: 16, marginBottom: 14 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  row: { flexDirection: 'row', gap: 8 },
  preset: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center' },
});
