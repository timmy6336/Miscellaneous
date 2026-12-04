// Settings: appearance, daily goals, units, categories, backup.

import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Share, StyleSheet, Switch, Text, View } from 'react-native';
import { Button, Field, IconButton, Sheet } from '../components/ui';
import { Segmented } from '../components/visual';
import { CREDIT_OPTIONS } from '../link';
import { checkSpoonacularKey } from '../recipeImport';
import { GOAL_PRESETS, goalsFromSplit } from '../log';
import { useStore } from '../store';
import { AppData, makeBackup, mergeBackup, readBackup } from '../storage';
import { shadow, Theme } from '../theme';
import { Macros } from '../types';

export function SettingsScreen({ onBack, onManageCategories, onProfile }: { onBack: () => void; onManageCategories: () => void; onProfile: () => void }) {
  const store = useStore();
  const { t, settings, updateSettings, recipes, log } = store;
  const tracking = settings.tracking !== false;
  const [spoonKey, setSpoonKey] = useState(settings.spoonacularKey ?? '');
  const [showKey, setShowKey] = useState(false);
  const [goals, setGoals] = useState(() => toText(settings.goals));
  const [importing, setImporting] = useState(false);
  const [backupText, setBackupText] = useState('');

  const parsed = fromText(goals);
  const changed = parsed && JSON.stringify(parsed) !== JSON.stringify(settings.goals);
  const macroKcal = parsed ? parsed.protein * 4 + parsed.carbs * 4 + parsed.fat * 9 : 0;

  const doImport = (replace: boolean) => {
    try {
      const backup = readBackup(backupText);
      const current = snapshot(store);
      // Restoring never replaces the API key saved on this phone.
      store.replaceAll(replace ? { ...backup, recipes: backup.recipes, settings: { ...backup.settings, spoonacularKey: settings.spoonacularKey } } : mergeBackup(current, backup));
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
        <Card t={t} title="Track what I eat" icon="pie-chart-outline">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, flex: 1 }}>
              {tracking
                ? 'On: the Today and Progress tabs, meal logging, calorie and macro goals, barcode scanning and your weight trend.'
                : 'Off: just your recipes, meal plan and shopping list. Your log and profile are kept if you turn it back on.'}
            </Text>
            <Switch value={tracking} onValueChange={(on) => updateSettings({ tracking: on })} trackColor={{ true: t.accent }} />
          </View>
        </Card>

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

        {tracking && (
          <>
        <Card t={t} title="Daily goals" icon="flag-outline">
          {store.profile?.autoGoals && store.plan ? (
            <View>
              <Text style={{ color: t.text, fontSize: 15, lineHeight: 21 }}>
                Set from your profile: <Text style={{ fontWeight: '800' }}>{store.plan.goals.kcal} kcal</Text> · P {store.plan.goals.protein} · C {store.plan.goals.carbs} · F {store.plan.goals.fat} g
              </Text>
              <Text style={{ color: t.muted, fontSize: 12.5, marginTop: 4 }}>They update as your weight and logs change.</Text>
              <View style={[styles.row, { marginTop: 12 }]}>
                <Button t={t} kind="secondary" icon="person-outline" label="Profile" onPress={onProfile} style={{ flex: 1 }} />
                <Button
                  t={t}
                  kind="ghost"
                  label="Use my own numbers"
                  onPress={() => {
                    setGoals(toText(store.plan!.goals));
                    store.setProfile({ ...store.profile!, autoGoals: false });
                  }}
                  style={{ flex: 1.3 }}
                />
              </View>
            </View>
          ) : (
          <>
          {store.profile ? (
            <Button t={t} kind="secondary" icon="sparkles-outline" label="Use goals from my profile" onPress={() => store.setProfile({ ...store.profile!, autoGoals: true })} style={{ marginBottom: 12 }} />
          ) : (
            <Button t={t} kind="secondary" icon="person-add-outline" label="Work them out for me (set up profile)" onPress={onProfile} style={{ marginBottom: 12 }} />
          )}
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
          </>
          )}
        </Card>
          </>
        )}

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

        {tracking && (
          <>
        <Card t={t} title="Workouts from Rep Log" icon="barbell-outline">
          <Text style={{ color: t.muted, fontSize: 12.5, marginBottom: 8, lineHeight: 18 }}>
            Finished workouts in the Rep Log app can be sent here and show on Today. Should their calories raise that day’s goal?
          </Text>
          <Segmented
            t={t}
            value={String(settings.exerciseCredit) as '0' | '0.5' | '1'}
            onChange={(v) => updateSettings({ exerciseCredit: Number(v) as 0 | 0.5 | 1 })}
            options={CREDIT_OPTIONS.map((o) => ({ value: String(o.value) as '0' | '0.5' | '1', label: o.label }))}
          />
          <Text style={{ color: t.muted, fontSize: 12.5, marginTop: 8 }}>{CREDIT_OPTIONS.find((o) => o.value === settings.exerciseCredit)?.detail}</Text>
        </Card>
          </>
        )}

        <Card t={t} title="Recipe search" icon="globe-outline">
          <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginBottom: 8 }}>
            Optional: a free Spoonacular API key adds thousands more recipes to Find recipes (about 30 searches a day on the free plan), and can read recipe pages that block apps or don’t share their data. It stays on this phone and isn’t included in backups.
          </Text>
          <Field t={t} label="Spoonacular API key" value={spoonKey} onChangeText={setSpoonKey} autoCapitalize="none" autoCorrect={false} secureTextEntry={!showKey} placeholder="Paste your key" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button t={t} kind="secondary" icon={showKey ? 'eye-off-outline' : 'eye-outline'} label={showKey ? 'Hide' : 'Show'} onPress={() => setShowKey(!showKey)} style={{ flex: 1 }} />
            <Button
              t={t}
              icon="checkmark"
              label={spoonKey.trim() === settings.spoonacularKey ? 'Test' : 'Save & test'}
              disabled={!spoonKey.trim()}
              style={{ flex: 1 }}
              onPress={async () => {
                updateSettings({ spoonacularKey: spoonKey.trim() });
                try {
                  const left = await checkSpoonacularKey(spoonKey.trim());
                  Alert.alert('Key works', left != null ? `About ${Math.floor(left / 1.5)} searches left today.` : 'Find recipes will use Spoonacular.');
                } catch (e) {
                  Alert.alert('Key didn’t work', (e as Error).message);
                }
              }}
            />
          </View>
          {!!settings.spoonacularKey && (
            <Pressable onPress={() => (updateSettings({ spoonacularKey: '' }), setSpoonKey(''))} style={{ marginTop: 8 }}>
              <Text style={{ color: t.error, fontSize: 13 }}>Remove key</Text>
            </Pressable>
          )}
          <Pressable onPress={() => Linking.openURL('https://spoonacular.com/food-api/console#Profile')} style={{ marginTop: 6 }}>
            <Text style={{ color: t.accent, fontSize: 13 }}>Get a free key at spoonacular.com</Text>
          </Pressable>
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
              onPress={() => Share.share({ title: 'Recipe Book backup', message: makeBackup(snapshot(store)) })}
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

const snapshot = (s: AppData): AppData => ({
  recipes: s.recipes,
  categories: s.categories,
  settings: s.settings,
  log: s.log,
  shopping: s.shopping,
  profile: s.profile,
  weights: s.weights,
  foods: s.foods,
  workouts: s.workouts,
});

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
