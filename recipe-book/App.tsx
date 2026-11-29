import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { dateKey } from './src/dates';
import { ManageCategoriesSheet } from './src/components/Categories';
import { addCategory, categoryCounts, emptyRecipe, normalizeCategory, removeCategory } from './src/recipes';
import { CalendarScreen } from './src/screens/CalendarScreen';
import { RecipeDetail } from './src/screens/RecipeDetail';
import { RecipeEditor } from './src/screens/RecipeEditor';
import { RecipeList } from './src/screens/RecipeList';
import { loadCategories, loadRecipes, saveCategories, saveRecipes } from './src/storage';
import { Theme, useTheme } from './src/theme';
import { Recipe } from './src/types';

type Tab = 'recipes' | 'calendar';
type Route = { name: 'detail'; id: string } | { name: 'edit'; recipe: Recipe; isNew: boolean };

export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}

function Main() {
  const t = useTheme();
  const [ready, setReady] = useState(false);
  const [recipes, setRecipesState] = useState<Recipe[]>([]);
  const [tab, setTab] = useState<Tab>('recipes');
  const [stack, setStack] = useState<Route[]>([]);
  const [today, setToday] = useState(() => dateKey(new Date()));
  const recipesRef = useRef(recipes);
  const [categories, setCategoriesState] = useState<string[]>([]);
  const categoriesRef = useRef(categories);
  const [managing, setManaging] = useState(false);

  useEffect(() => {
    Promise.all([loadRecipes(), loadCategories()]).then(([r, c]) => {
      recipesRef.current = r;
      categoriesRef.current = c;
      setRecipesState(r);
      setCategoriesState(c);
      setReady(true);
    });
  }, []);

  const setCategories = useCallback((next: string[]) => {
    categoriesRef.current = next;
    setCategoriesState(next);
    saveCategories(next);
  }, []);

  /** Adds a category (if new) and returns its name as stored. */
  const createCategory = useCallback(
    (name: string): string | null => {
      const n = normalizeCategory(name);
      if (!n) return null;
      const existing = categoriesRef.current.find((c) => c.toLowerCase() === n.toLowerCase());
      if (existing) return existing;
      setCategories(addCategory(categoriesRef.current, n));
      return n;
    },
    [setCategories],
  );

  // Keep "today" right if the app stays open past midnight.
  useEffect(() => {
    const refresh = () => setToday(dateKey(new Date()));
    const tick = setInterval(refresh, 60_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      clearInterval(tick);
      sub.remove();
    };
  }, []);

  const setRecipes = useCallback((next: Recipe[]) => {
    recipesRef.current = next;
    setRecipesState(next);
    saveRecipes(next);
  }, []);

  const upsert = useCallback(
    (r: Recipe) => {
      const list = recipesRef.current;
      setRecipes(list.some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? r : x)) : [r, ...list]);
    },
    [setRecipes],
  );

  const push = (route: Route) => setStack((s) => [...s, route]);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);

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
      if (stack[stack.length - 1].name === 'edit') return false; // let the editor's own close button handle it
      pop();
      return true;
    });
    return () => sub.remove();
  }, [stack, tab, pop]);

  if (!ready) {
    return (
      <View style={[styles.center, { backgroundColor: t.bg }]}>
        <ActivityIndicator color={t.accent} />
      </View>
    );
  }

  const top = stack[stack.length - 1];
  let screen: React.ReactNode;
  if (top?.name === 'edit') {
    screen = (
      <RecipeEditor
        t={t}
        initial={top.recipe}
        isNew={top.isNew}
        categories={categories}
        onCreateCategory={createCategory}
        onCancel={pop}
        onSave={(r) => {
          upsert(r);
          // After creating, show the new recipe instead of the editor.
          setStack((s) => [...s.slice(0, -1), ...(top.isNew ? [{ name: 'detail' as const, id: r.id }] : [])]);
        }}
      />
    );
  } else if (top?.name === 'detail') {
    const recipe = recipes.find((r) => r.id === top.id);
    screen = recipe ? (
      <RecipeDetail
        key={recipe.id}
        t={t}
        recipe={recipe}
        today={today}
        onBack={pop}
        onEdit={() => push({ name: 'edit', recipe, isNew: false })}
        onDelete={() => {
          setRecipes(recipesRef.current.filter((r) => r.id !== recipe.id));
          pop();
        }}
        onChange={upsert}
      />
    ) : null;
  } else if (tab === 'calendar') {
    screen = <CalendarScreen t={t} recipes={recipes} today={today} onOpen={(id) => push({ name: 'detail', id })} onChange={upsert} />;
  } else {
    screen = (
      <RecipeList
        t={t}
        recipes={recipes}
        today={today}
        onOpen={(id) => push({ name: 'detail', id })}
        onNew={() => push({ name: 'edit', recipe: emptyRecipe(), isNew: true })}
        categories={categories}
        onManageCategories={() => setManaging(true)}
      />
    );
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: t.bg }]} edges={['top', 'left', 'right']}>
      <StatusBar style="auto" />
      <View style={styles.flex}>{screen}</View>
      {!top && <TabBar t={t} tab={tab} onTab={setTab} />}
      <ManageCategoriesSheet
        t={t}
        visible={managing}
        categories={categories}
        counts={categoryCounts(recipes)}
        onClose={() => setManaging(false)}
        onAdd={createCategory}
        onDelete={(name) => {
          const out = removeCategory(categoriesRef.current, recipesRef.current, name);
          setCategories(out.list);
          setRecipes(out.recipes);
        }}
      />
    </SafeAreaView>
  );
}

function TabBar({ t, tab, onTab }: { t: Theme; tab: Tab; onTab: (t: Tab) => void }) {
  const insets = useSafeAreaInsets();
  const item = (key: Tab, icon: 'book' | 'calendar', label: string) => {
    const on = tab === key;
    return (
      <Pressable key={key} onPress={() => onTab(key)} style={styles.tab} accessibilityRole="tab" accessibilityState={{ selected: on }}>
        <Ionicons name={on ? icon : (`${icon}-outline` as const)} size={24} color={on ? t.accent : t.muted} />
        <Text style={{ color: on ? t.accent : t.muted, fontSize: 12, fontWeight: '600' }}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <View style={[styles.tabBar, { backgroundColor: t.card, borderColor: t.border, paddingBottom: insets.bottom + 6 }]}>
      {item('recipes', 'book', 'Recipes')}
      {item('calendar', 'calendar', 'Calendar')}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabBar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
});
