import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Chip } from '../components/ui';
import { relative, shortDate } from '../dates';
import { formatCalories, formatGrams, recipeNutrition } from '../nutrition';
import { categoryCounts, lastMade, nextPlanned, SortMode, sortRecipes } from '../recipes';
import { Theme } from '../theme';
import { Recipe } from '../types';

export function RecipeList({
  t,
  recipes,
  today,
  onOpen,
  onNew,
  categories,
  onManageCategories,
}: {
  t: Theme;
  recipes: Recipe[];
  today: string;
  onOpen: (id: string) => void;
  onNew: () => void;
  categories: string[];
  onManageCategories: () => void;
}) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortMode>('recent');
  const [category, setCategory] = useState<string | null>(null);
  // A deleted category can't stay selected.
  const activeCategory = category && categories.includes(category) ? category : null;
  const shown = useMemo(() => sortRecipes(recipes, sort, query, activeCategory), [recipes, sort, query, activeCategory]);
  const counts = useMemo(() => categoryCounts(recipes), [recipes]);

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.top}>
        <Text style={[styles.h1, { color: t.text }]}>Recipes</Text>
        <View style={[styles.search, { backgroundColor: t.inputBg }]}>
          <Ionicons name="search" size={18} color={t.faint} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search recipes or ingredients"
            placeholderTextColor={t.faint}
            style={[styles.searchInput, { color: t.text }]}
            accessibilityLabel="Search recipes"
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow} keyboardShouldPersistTaps="handled">
          <Chip t={t} label={`All ${recipes.length}`} on={!activeCategory} onPress={() => setCategory(null)} />
          {categories.map((c) => (
            <Chip key={c} t={t} label={counts[c] ? `${c} ${counts[c]}` : c} on={activeCategory === c} onPress={() => setCategory(activeCategory === c ? null : c)} />
          ))}
          <Pressable onPress={onManageCategories} style={[styles.manage, { borderColor: t.border }]} accessibilityRole="button" accessibilityLabel="Manage categories">
            <Ionicons name="options-outline" size={16} color={t.accent} />
            <Text style={{ color: t.accent, fontWeight: '600' }}>Edit</Text>
          </Pressable>
        </ScrollView>
        <View style={styles.chips}>
          <Text style={{ color: t.muted, fontSize: 13, alignSelf: 'center' }}>Sort</Text>
          <Chip t={t} label="Recent" on={sort === 'recent'} onPress={() => setSort('recent')} />
          <Chip t={t} label="Last made" on={sort === 'lastMade'} onPress={() => setSort('lastMade')} />
          <Chip t={t} label="A–Z" on={sort === 'name'} onPress={() => setSort('name')} />
        </View>
      </View>

      <FlatList
        data={shown}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 110 }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="restaurant-outline" size={34} color={t.faint} />
            <Text style={[styles.emptyTitle, { color: t.text }]}>
              {!recipes.length ? 'No recipes yet' : activeCategory && !query.trim() ? `No ${activeCategory.toLowerCase()} recipes yet` : 'No matches'}
            </Text>
            {!recipes.length && (
              <Text style={[styles.emptyText, { color: t.muted }]}>Tap + to add one. You can paste a whole recipe and it'll be split into ingredients and steps.</Text>
            )}
          </View>
        }
        renderItem={({ item: r }) => {
          const last = lastMade(r);
          const next = nextPlanned(r, today);
          const nut = recipeNutrition(r.ingredients, r.servings);
          return (
            <Pressable
              onPress={() => onOpen(r.id)}
              style={({ pressed }) => [styles.card, { backgroundColor: t.card, borderColor: t.border, opacity: pressed ? 0.8 : 1 }]}
              accessibilityRole="button"
              accessibilityLabel={r.name}
            >
              <Text style={[styles.name, { color: t.text }]} numberOfLines={2}>
                {r.name || 'Untitled recipe'}
              </Text>
              {!!r.description && (
                <Text style={[styles.desc, { color: t.muted }]} numberOfLines={1}>
                  {r.description}
                </Text>
              )}
              {r.categories.length > 0 && (
                <View style={styles.cats}>
                  {r.categories.map((c) => (
                    <Text key={c} style={[styles.cat, { color: t.accent, backgroundColor: t.accentSoft }]}>
                      {c}
                    </Text>
                  ))}
                </View>
              )}
              <View style={styles.meta}>
                <Tag t={t} icon="checkmark-circle" color={last ? t.made : t.faint} text={last ? `Made ${relative(last, today)}${r.made.length > 1 ? ` · ${r.made.length}×` : ''}` : 'Never made'} />
                {next && <Tag t={t} icon="calendar" color={t.planned} text={`Planned ${shortDate(next, today)}`} />}
                {nut.counted > 0 && (
                  <Tag
                    t={t}
                    icon="flame-outline"
                    color={t.muted}
                    text={`${formatCalories(nut.perServing.kcal)} kcal · P ${formatGrams(nut.perServing.protein)} · C ${formatGrams(nut.perServing.carbs)} · F ${formatGrams(nut.perServing.fat)} g per serving`}
                  />
                )}
              </View>
            </Pressable>
          );
        }}
      />

      <Pressable onPress={onNew} style={[styles.fab, { backgroundColor: t.accent }]} accessibilityRole="button" accessibilityLabel="New recipe">
        <Ionicons name="add" size={30} color="#fff" />
      </Pressable>
    </View>
  );
}

function Tag({ t, icon, color, text }: { t: Theme; icon: React.ComponentProps<typeof Ionicons>['name']; color: string; text: string }) {
  return (
    <View style={styles.tag}>
      <Ionicons name={icon} size={14} color={color} />
      <Text style={[styles.tagText, { color: t.muted, flexShrink: 1 }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 16, paddingTop: 8 },
  h1: { fontSize: 28, fontWeight: '800', marginBottom: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 12 },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 16 },
  catRow: { gap: 8, paddingTop: 12, paddingRight: 16 },
  manage: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, borderWidth: 1 },
  chips: { flexDirection: 'row', gap: 8, marginTop: 10, marginBottom: 12 },
  cats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  cat: { fontSize: 12, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, overflow: 'hidden' },
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 14, marginBottom: 10 },
  name: { fontSize: 17, fontWeight: '700' },
  desc: { fontSize: 14, marginTop: 3 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4, marginTop: 10 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' },
  tagText: { fontSize: 13 },
  empty: { alignItems: 'center', paddingTop: 60, gap: 8, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 17, fontWeight: '600' },
  emptyText: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
});
