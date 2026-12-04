import { Ionicons } from '@expo/vector-icons';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { parseLink, profileLink } from './src/link';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ManageCategoriesSheet } from './src/components/Categories';
import { Sheet } from './src/components/ui';
import { categoryCounts, emptyRecipe, removeCategory } from './src/recipes';
import { CalendarScreen } from './src/screens/CalendarScreen';
import { FindRecipes } from './src/screens/FindRecipes';
import { BatchScreen } from './src/screens/BatchScreen';
import { RecipeDetail } from './src/screens/RecipeDetail';
import { RecipeEditor } from './src/screens/RecipeEditor';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { ProgressScreen } from './src/screens/ProgressScreen';
import { RecipeList } from './src/screens/RecipeList';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { ShoppingScreen } from './src/screens/ShoppingScreen';
import { TodayScreen } from './src/screens/TodayScreen';
import { StoreProvider, useStore } from './src/store';
import { Theme } from './src/theme';
import { Recipe } from './src/types';

SplashScreen.preventAutoHideAsync().catch(() => {});

type Tab = 'recipes' | 'today' | 'progress' | 'plan' | 'shopping';
type Route = { name: 'detail'; id: string } | { name: 'batch'; id: string } | { name: 'edit'; recipe: Recipe; isNew: boolean } | { name: 'settings' } | { name: 'profile' } | { name: 'find' };

export default function App() {
  return (
    <SafeAreaProvider>
      <StoreProvider fallback={(t) => <View style={{ flex: 1, backgroundColor: t.bg }} />}>
        <Main />
      </StoreProvider>
    </SafeAreaProvider>
  );
}

function Main() {
  const store = useStore();
  const storeRef = useRef(store);
  storeRef.current = store;
  const { t, recipes, today, categories } = store;
  const [tab, setTab] = useState<Tab>('recipes');
  const [stack, setStack] = useState<Route[]>([]);
  const [managing, setManaging] = useState(false);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  const push = (route: Route) => setStack((s) => [...s, route]);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const openRecipe = (id: string) => push({ name: 'detail', id });

  // Links from Rep Log: a finished workout, or a request for your profile.
  useEffect(() => {
    const handle = (url: string | null | undefined) => {
      const link = parseLink(url);
      if (!link) return;
      const s = storeRef.current;
      if (link.kind === 'workout') {
        const isNew = !s.workouts.some((w) => w.id === link.workout.id);
        s.addWorkout(link.workout);
        setStack([]);
        if (s.settings.tracking !== false) setTab('today');
        Alert.alert(
          isNew ? 'Workout added' : 'Workout updated',
          s.settings.tracking === false
            ? `${link.workout.name}: ~${link.workout.kcal} kcal burned. Turn on “Track what I eat” in Settings to see workouts next to your food.`
            : `${link.workout.name}: ~${link.workout.kcal} kcal burned.${s.settings.exerciseCredit ? ` ${Math.round(link.workout.kcal * s.settings.exerciseCredit)} kcal added to that day’s goal.` : ' Your activity level already counts training (change this in Settings).'}`,
        );
      } else if (link.kind === 'profile-request') {
        const kg = s.weights[s.weights.length - 1]?.kg ?? s.profile?.weightKg;
        if (!s.profile || kg == null) {
          setStack([{ name: 'profile' }]);
          Alert.alert('No profile yet', 'Set up your profile here, then tap “Send to Rep Log”.');
          return;
        }
        Linking.openURL(profileLink(s.profile, kg)).catch(() => {});
      }
    };
    Linking.getInitialURL().then(handle).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => handle(e.url));
    return () => sub.remove();
  }, []);

  // Android back button: close the top screen (the editor asks itself).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!stack.length) {
        if (tab !== 'recipes') {
          setTab('recipes');
          return true;
        }
        return false;
      }
      if (stack[stack.length - 1].name === 'edit') return false; // the editor handles it
      pop();
      return true;
    });
    return () => sub.remove();
  }, [stack, tab, pop]);

  const tracking = store.settings.tracking !== false;
  // Food tracking off: the Today and Progress tabs go away.
  useEffect(() => {
    if (!tracking && (tab === 'today' || tab === 'progress')) setTab('recipes');
  }, [tracking, tab]);

  const top = stack[stack.length - 1];
  let screen: React.ReactNode;
  if (top?.name === 'edit') {
    screen = (
      <RecipeEditor
        t={t}
        initial={top.recipe}
        isNew={top.isNew}
        categories={categories}
        onCreateCategory={store.createCategory}
        onCancel={pop}
        onSave={(r) => {
          store.upsertRecipe(r);
          // After creating, show the new recipe instead of the editor.
          setStack((s) => [...s.slice(0, -1), ...(top.isNew ? [{ name: 'detail' as const, id: r.id }] : [])]);
        }}
      />
    );
  } else if (top?.name === 'detail') {
    const recipe = recipes.find((r) => r.id === top.id);
    screen = recipe ? <RecipeDetail key={recipe.id} recipe={recipe} onBack={pop} onEdit={() => push({ name: 'edit', recipe, isNew: false })} onOpen={(id) => setStack((s) => [...s.slice(0, -1), { name: 'detail', id }])} onBatch={() => push({ name: 'batch', id: recipe.id })} /> : null;
  } else if (top?.name === 'batch') {
    const recipe = recipes.find((r) => r.id === top.id);
    screen = recipe ? <BatchScreen recipe={recipe} onBack={pop} /> : null;
  } else if (top?.name === 'find') {
    screen = <FindRecipes onBack={pop} onOpen={(id) => setStack((s) => [...s.slice(0, -1), { name: 'detail', id }])} />;
  } else if (top?.name === 'settings') {
    screen = <SettingsScreen onBack={pop} onManageCategories={() => setManaging(true)} onProfile={() => push({ name: 'profile' })} />;
  } else if (top?.name === 'profile') {
    screen = <ProfileScreen onBack={pop} />;
  } else if (tab === 'progress') {
    screen = <ProgressScreen onProfile={() => push({ name: 'profile' })} />;
  } else if (tab === 'today') {
    screen = <TodayScreen onOpenRecipe={openRecipe} onSettings={() => push({ name: 'settings' })} onProfile={() => push({ name: 'profile' })} />;
  } else if (tab === 'plan') {
    screen = <CalendarScreen t={t} recipes={recipes} today={today} onOpen={openRecipe} onChange={store.upsertRecipe} />;
  } else if (tab === 'shopping') {
    screen = <ShoppingScreen />;
  } else {
    screen = (
      <RecipeList
        onOpen={openRecipe}
        onNew={() => push({ name: 'edit', recipe: emptyRecipe(), isNew: true })}
        onManageCategories={() => setManaging(true)}
        onSettings={() => push({ name: 'settings' })}
        onFind={() => push({ name: 'find' })}
      />
    );
  }

  const unchecked = store.shopping.filter((i) => !i.checked).length;
  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: t.bg }]} edges={['top', 'left', 'right']}>
      <StatusBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
      <View style={styles.flex}>{screen}</View>
      {!top && <TabBar t={t} tab={tab} onTab={setTab} badge={unchecked} tracking={tracking} />}
      <ModeSheet
        t={t}
        visible={store.settings.tracking === null && !store.recipes.length && !store.log.length}
        onPick={(on) => {
          store.updateSettings({ tracking: on });
          if (on) setTab('today');
        }}
      />
      <ManageCategoriesSheet
        t={t}
        visible={managing}
        categories={categories}
        counts={categoryCounts(recipes)}
        onClose={() => setManaging(false)}
        onAdd={store.createCategory}
        onDelete={(name) => {
          const out = removeCategory(categories, recipes, name);
          store.setCategories(out.list);
          store.setRecipes(out.recipes);
        }}
      />
    </SafeAreaView>
  );
}

const TABS: { key: Tab; icon: 'book' | 'pie-chart' | 'trending-up' | 'calendar' | 'cart'; label: string }[] = [
  { key: 'recipes', icon: 'book', label: 'Recipes' },
  { key: 'today', icon: 'pie-chart', label: 'Today' },
  { key: 'progress', icon: 'trending-up', label: 'Progress' },
  { key: 'plan', icon: 'calendar', label: 'Plan' },
  { key: 'shopping', icon: 'cart', label: 'Shopping' },
];

/** First launch: recipe book only, or recipes plus food tracking? */
function ModeSheet({ t, visible, onPick }: { t: Theme; visible: boolean; onPick: (tracking: boolean) => void }) {
  const option = (on: boolean, emoji: string, title: string, sub: string) => (
    <Pressable onPress={() => onPick(on)} style={[styles.mode, { backgroundColor: t.inputBg }]} accessibilityRole="button">
      <Text style={{ fontSize: 28 }}>{emoji}</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontWeight: '800', fontSize: 16 }}>{title}</Text>
        <Text style={{ color: t.muted, fontSize: 13, lineHeight: 18 }}>{sub}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={t.faint} />
    </Pressable>
  );
  return (
    <Sheet t={t} visible={visible} onClose={() => onPick(true)} title="How will you use Recipe Book?">
      {option(false, '📖', 'Just my recipes', 'Save and cook recipes, plan meals, make shopping lists.')}
      {option(true, '📊', 'Recipes and tracking what I eat', 'Also log meals, hit calorie and protein goals, scan barcodes and follow your weight trend.')}
      <Text style={{ color: t.faint, fontSize: 12.5, marginTop: 8 }}>You can switch any time in Settings.</Text>
    </Sheet>
  );
}

function TabBar({ t, tab, onTab, badge, tracking }: { t: Theme; tab: Tab; onTab: (t: Tab) => void; badge: number; tracking: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabBar, { backgroundColor: t.card, borderColor: t.border, paddingBottom: insets.bottom + 6 }]}>
      {TABS.filter((x) => tracking || (x.key !== 'today' && x.key !== 'progress')).map(({ key, icon, label }) => {
        const on = tab === key;
        return (
          <Pressable key={key} onPress={() => onTab(key)} style={styles.tab} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label}>
            <View style={[styles.tabPill, on && { backgroundColor: t.accentSoft }]}>
              <Ionicons name={on ? icon : (`${icon}-outline` as const)} size={22} color={on ? t.accent : t.muted} />
              {key === 'shopping' && badge > 0 && (
                <View style={[styles.badge, { backgroundColor: t.accent, borderColor: t.card }]}>
                  <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
                </View>
              )}
            </View>
            <Text style={{ color: on ? t.accent : t.muted, fontSize: 11.5, fontWeight: on ? '700' : '500' }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tabBar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 3 },
  tabPill: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: 14 },
  badge: { position: 'absolute', top: -4, right: 4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  mode: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 16, padding: 14, marginBottom: 10 },
});
