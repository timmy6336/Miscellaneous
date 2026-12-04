import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Chip, IconButton, Sheet } from '../components/ui';
import { Cover, Stars } from '../components/visual';
import { relative, shortDate } from '../dates';
import { formatCalories, formatGrams, recipeNutrition } from '../nutrition';
import { categoryCounts, FAVORITES, formatMinutes, lastMade, nextPlanned, pickRecipe, SortMode, sortRecipes } from '../recipes';
import { useStore } from '../store';
import { shadow, Theme } from '../theme';
import { Recipe } from '../types';

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Late-night snack?' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export function RecipeList({ onOpen, onNew, onManageCategories, onSettings, onFind }: { onOpen: (id: string) => void; onNew: () => void; onManageCategories: () => void; onSettings: () => void; onFind: () => void }) {
  const { t, recipes, today, categories } = useStore();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortMode>('recent');
  const [category, setCategory] = useState<string | null>(null);
  const [pick, setPick] = useState<Recipe | null>(null);
  // A deleted category can't stay selected.
  const activeCategory = category && (category === FAVORITES || categories.includes(category)) ? category : null;
  const shown = useMemo(() => sortRecipes(recipes, sort, query, activeCategory), [recipes, sort, query, activeCategory]);
  const counts = useMemo(() => categoryCounts(recipes), [recipes]);
  const favCount = recipes.filter((r) => r.favorite).length;

  const surprise = () => setPick(pickRecipe(shown.length ? shown : recipes, today));

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.top}>
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.muted, fontSize: 14, fontWeight: '600' }}>{greeting()}</Text>
            <Text style={[styles.h1, { color: t.text }]}>Your recipes</Text>
          </View>
          {recipes.length > 1 && <RoundIcon t={t} icon="dice-outline" label="What should I cook?" onPress={surprise} />}
          <RoundIcon t={t} icon="globe-outline" label="Find recipes" onPress={onFind} />
          <RoundIcon t={t} icon="settings-outline" label="Settings" onPress={onSettings} />
        </View>
        <View style={[styles.search, { backgroundColor: t.card }, shadow(t)]}>
          <Ionicons name="search" size={18} color={t.faint} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search recipes or ingredients"
            placeholderTextColor={t.faint}
            style={[styles.searchInput, { color: t.text }]}
            accessibilityLabel="Search recipes"
          />
          {!!query && <IconButton t={t} icon="close-circle" size={18} label="Clear search" onPress={() => setQuery('')} />}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow} keyboardShouldPersistTaps="handled">
          <Chip t={t} label={`All ${recipes.length}`} on={!activeCategory} onPress={() => setCategory(null)} />
          {favCount > 0 && <Chip t={t} label={`${FAVORITES} ${favCount}`} on={activeCategory === FAVORITES} onPress={() => setCategory(activeCategory === FAVORITES ? null : FAVORITES)} />}
          {categories.map((c) => (
            <Chip key={c} t={t} label={counts[c] ? `${c} ${counts[c]}` : c} on={activeCategory === c} onPress={() => setCategory(activeCategory === c ? null : c)} />
          ))}
          <Pressable onPress={onManageCategories} style={[styles.manage, { borderColor: t.border }]} accessibilityRole="button" accessibilityLabel="Manage categories">
            <Ionicons name="options-outline" size={16} color={t.accent} />
            <Text style={{ color: t.accent, fontWeight: '600' }}>Edit</Text>
          </Pressable>
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Text style={{ color: t.muted, fontSize: 13, alignSelf: 'center' }}>Sort</Text>
          <Chip t={t} label="Recent" on={sort === 'recent'} onPress={() => setSort('recent')} />
          <Chip t={t} label="Last made" on={sort === 'lastMade'} onPress={() => setSort('lastMade')} />
          <Chip t={t} label="Top rated" on={sort === 'rating'} onPress={() => setSort('rating')} />
          <Chip t={t} label="A–Z" on={sort === 'name'} onPress={() => setSort('name')} />
        </ScrollView>
      </View>

      <FlatList
        data={shown}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 110 }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={{ fontSize: 48 }}>{recipes.length ? '🔍' : '👩‍🍳'}</Text>
            <Text style={[styles.emptyTitle, { color: t.text }]}>
              {!recipes.length ? 'No recipes yet' : activeCategory && !query.trim() ? `Nothing in ${activeCategory.toLowerCase()} yet` : 'No matches'}
            </Text>
            {!recipes.length && (
              <Text style={[styles.emptyText, { color: t.muted }]}>Tap + to add one. You can paste a whole recipe and it'll be split into ingredients and steps.</Text>
            )}
            <Pressable onPress={onFind} style={[styles.findBtn, { backgroundColor: t.accentSoft }]} accessibilityRole="button">
              <Ionicons name="globe-outline" size={18} color={t.accent} />
              <Text style={{ color: t.accent, fontWeight: '700' }}>{query.trim() ? `Find “${query.trim()}” recipes online` : 'Find recipes online'}</Text>
            </Pressable>
          </View>
        }
        renderItem={({ item: r }) => <RecipeCard t={t} r={r} today={today} onPress={() => onOpen(r.id)} />}
      />

      <Pressable onPress={onNew} style={[styles.fab, { backgroundColor: t.accent }, shadow(t, 3)]} accessibilityRole="button" accessibilityLabel="New recipe">
        <Ionicons name="add" size={30} color="#fff" />
      </Pressable>

      <Sheet t={t} visible={!!pick} onClose={() => setPick(null)} title="How about…">
        {pick && (
          <View>
            <Cover recipe={pick} height={150} radius={18} />
            <Text style={{ color: t.text, fontSize: 22, fontWeight: '800', marginTop: 12 }}>{pick.name}</Text>
            <Text style={{ color: t.muted, marginTop: 4 }}>
              {lastMade(pick) ? `Last made ${relative(lastMade(pick)!, today)}` : 'You haven’t made this yet'}
              {pick.rating ? ` · ${'★'.repeat(pick.rating)}` : ''}
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <Button t={t} kind="secondary" icon="dice-outline" label="Another" onPress={surprise} style={{ flex: 1 }} />
              <Button
                t={t}
                icon="arrow-forward"
                label="Let's cook"
                onPress={() => {
                  const id = pick.id;
                  setPick(null);
                  onOpen(id);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        )}
      </Sheet>
    </View>
  );
}

function RecipeCard({ t, r, today, onPress }: { t: Theme; r: Recipe; today: string; onPress: () => void }) {
  const last = lastMade(r);
  const next = nextPlanned(r, today);
  const nut = recipeNutrition(r.ingredients, r.servings);
  const time = (r.prepMinutes ?? 0) + (r.cookMinutes ?? 0);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, { backgroundColor: t.card, transform: [{ scale: pressed ? 0.985 : 1 }] }, shadow(t)]}
      accessibilityRole="button"
      accessibilityLabel={r.name}
    >
      <Cover recipe={r} size={88} radius={14} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
          <Text style={[styles.name, { color: t.text }]} numberOfLines={2}>
            {r.name || 'Untitled recipe'}
          </Text>
          {r.favorite && <Ionicons name="heart" size={16} color={t.accent} style={{ marginTop: 2 }} />}
        </View>
        {(!!r.rating || time > 0 || r.categories.length > 0) && (
          <View style={styles.subRow}>
            {!!r.rating && <Stars t={t} value={r.rating} size={12} />}
            {time > 0 && (
              <Text style={{ color: t.muted, fontSize: 12.5 }}>
                <Ionicons name="time-outline" size={12} color={t.muted} /> {formatMinutes(time)}
              </Text>
            )}
            {r.categories.slice(0, 2).map((c) => (
              <Text key={c} style={[styles.cat, { color: t.accent, backgroundColor: t.accentSoft }]}>
                {c}
              </Text>
            ))}
          </View>
        )}
        <View style={styles.meta}>
          <Tag t={t} icon="checkmark-circle" color={last ? t.made : t.faint} text={last ? `Made ${relative(last, today)}${r.made.length > 1 ? ` · ${r.made.length}×` : ''}` : 'Never made'} />
          {next && <Tag t={t} icon="calendar" color={t.planned} text={shortDate(next, today)} />}
        </View>
        {nut.counted > 0 && (
          <Text style={{ color: t.muted, fontSize: 12.5, marginTop: 4 }} numberOfLines={1}>
            <Text style={{ color: t.text, fontWeight: '700' }}>{formatCalories(nut.perServing.kcal)} kcal</Text>
            <Text style={{ color: t.protein }}> · P {formatGrams(nut.perServing.protein)}</Text>
            <Text style={{ color: t.carbs }}> · C {formatGrams(nut.perServing.carbs)}</Text>
            <Text style={{ color: t.fat }}> · F {formatGrams(nut.perServing.fat)}</Text>
            <Text> per serving</Text>
          </Text>
        )}
      </View>
    </Pressable>
  );
}

function RoundIcon({ t, icon, label, onPress }: { t: Theme; icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} accessibilityRole="button" style={({ pressed }) => [styles.round, { backgroundColor: t.card, opacity: pressed ? 0.6 : 1 }, shadow(t)]}>
      <Ionicons name={icon} size={21} color={t.text} />
    </Pressable>
  );
}

function Tag({ t, icon, color, text }: { t: Theme; icon: React.ComponentProps<typeof Ionicons>['name']; color: string; text: string }) {
  return (
    <View style={styles.tag}>
      <Ionicons name={icon} size={14} color={color} />
      <Text style={[styles.tagText, { color: t.muted, flexShrink: 1 }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 16, paddingTop: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  h1: { fontSize: 30, fontWeight: '800' },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, paddingHorizontal: 12 },
  searchInput: { flex: 1, paddingVertical: 11, fontSize: 16 },
  catRow: { gap: 8, paddingTop: 14, paddingRight: 16 },
  manage: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, borderWidth: 1 },
  chips: { gap: 8, marginTop: 10, marginBottom: 14, paddingRight: 16 },
  card: { flexDirection: 'row', gap: 14, borderRadius: 20, padding: 10, marginBottom: 12, alignItems: 'center' },
  name: { fontSize: 17, fontWeight: '700', flexShrink: 1 },
  subRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 5 },
  cat: { fontSize: 11.5, fontWeight: '700', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, overflow: 'hidden' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2, marginTop: 6 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' },
  tagText: { fontSize: 12.5 },
  empty: { alignItems: 'center', paddingTop: 50, gap: 8, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  emptyText: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  findBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 11, marginTop: 16 },
  fab: { position: 'absolute', right: 20, bottom: 24, width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
});
