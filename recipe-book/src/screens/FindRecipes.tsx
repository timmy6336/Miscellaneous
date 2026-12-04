// Find recipes to add: by the ingredients you want to use, by name, or from
// any recipe page's link. Results come from your own recipes, TheMealDB and
// the web; anything found can be previewed and saved in one tap.

import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, IconButton, Sheet } from '../components/ui';
import { Segmented } from '../components/visual';
import { extractWithSpoonacular, FoundRecipe, hostOf, importFromUrl, lookupMeal, MealHit, recipesWithAll, searchByIngredients, searchByName, searchSpoonacular, webSearchUrl } from '../recipeImport';
import { applyParsed, emptyRecipe, suggestCategories } from '../recipes';
import { useStore } from '../store';
import { shadow, Theme } from '../theme';
import { newId, Recipe } from '../types';
import { formatQty, unitLabel } from '../units';

type Mode = 'ingredients' | 'name' | 'link';
type Hit = MealHit & { found?: FoundRecipe; from: 'spoon' | 'mealdb' };

const terms = (s: string) => s.split(/[,;\n]+| and /i).map((x) => x.trim()).filter(Boolean);

/** Copies a recipe photo from the web into the app, so it works offline. */
async function savePhoto(url: string | null): Promise<string | null> {
  if (!url || !/^https?:/i.test(url)) return null;
  const dir = FileSystem.documentDirectory;
  if (!dir) return url; // web preview
  try {
    await FileSystem.makeDirectoryAsync(dir + 'photos', { intermediates: true }).catch(() => {});
    const ext = (/\.(jpe?g|png|webp)(?:\?|$)/i.exec(url)?.[1] ?? 'jpg').toLowerCase();
    const res = await FileSystem.downloadAsync(url, `${dir}photos/${newId()}.${ext}`);
    return res.status === 200 ? res.uri : null;
  } catch {
    return null;
  }
}

export function FindRecipes({ onBack, onOpen }: { onBack: () => void; onOpen: (id: string) => void }) {
  const store = useStore();
  const { t, recipes, categories, settings } = store;
  const key = settings.spoonacularKey?.trim() ?? '';
  const [note, setNote] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('ingredients');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [searched, setSearched] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<FoundRecipe | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  // Switching to "From a link" with a link on the clipboard: fill it in.
  useEffect(() => {
    if (mode !== 'link' || text) return;
    Clipboard.getStringAsync()
      .then((s) => /^https?:\/\/\S+$/i.test(s.trim()) && setText(s.trim()))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const mine = useMemo(() => (mode === 'ingredients' && searched.length ? recipesWithAll(recipes, searched) : []), [mode, searched, recipes]);

  const search = async () => {
    const q = text.trim();
    if (!q) return;
    setError(null);
    setNote(null);
    setBusy(true);
    setHits(null);
    try {
      if (mode === 'link') {
        try {
          setPreview(await importFromUrl(q));
        } catch (e) {
          // The page blocked us or doesn't publish its recipe data: Spoonacular can often still read it.
          if (!key || /should start with https/.test((e as Error).message)) throw e;
          setPreview(await extractWithSpoonacular(q, key));
        }
      } else {
        const ts = mode === 'ingredients' ? terms(q) : [];
        setSearched(ts);
        // Both sources at once; Spoonacular (if you have a key) has far more recipes.
        const [spoon, meal] = await Promise.allSettled([
          key ? searchSpoonacular(mode === 'ingredients' ? { ingredients: ts } : { name: q }, key) : Promise.resolve(null),
          mode === 'ingredients' ? searchByIngredients(ts) : searchByName(q),
        ]);
        const list: Hit[] = [];
        if (spoon.status === 'fulfilled' && spoon.value) {
          list.push(...spoon.value.hits.map((h) => ({ ...h, from: 'spoon' as const })));
          if (spoon.value.quotaLeft != null) setNote(`Spoonacular: about ${Math.max(0, Math.floor(spoon.value.quotaLeft / 1.5))} searches left today`);
        } else if (spoon.status === 'rejected') setNote((spoon.reason as Error).message);
        if (meal.status === 'fulfilled') {
          const seen = new Set(list.map((h) => h.title.toLowerCase()));
          list.push(...meal.value.filter((h) => !seen.has(h.title.toLowerCase())).map((h) => ({ ...h, from: 'mealdb' as const })));
        }
        if (spoon.status === 'rejected' && meal.status === 'rejected') throw meal.reason;
        // Recipes with all your ingredients first, whichever source.
        list.sort((a, b) => b.matched.length - a.matched.length);
        setHits(list);
      }
    } catch (e) {
      setError(mode === 'link' ? (e as Error).message : 'Couldn’t reach the recipe database. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const open = async (h: Hit) => {
    if (h.found) return setPreview(h.found);
    setOpening(h.id);
    try {
      setPreview(await lookupMeal(h.id));
    } catch (e) {
      Alert.alert('Couldn’t open it', (e as Error).message);
    } finally {
      setOpening(null);
    }
  };

  const save = async (f: FoundRecipe) => {
    const base = applyParsed(emptyRecipe(), f.parsed);
    const lower = categories.map((c) => c.toLowerCase());
    const cats = [...new Set([...f.categories.filter((c) => lower.includes(c.toLowerCase())).map((c) => categories[lower.indexOf(c.toLowerCase())]), ...suggestCategories(base.name, categories)])];
    const photo = await savePhoto(f.image);
    const r: Recipe = { ...base, name: base.name || f.title, categories: cats, photo };
    store.upsertRecipe(r);
    setPreview(null);
    onOpen(r.id);
  };

  const all = hits?.filter((h) => h.matched.length === searched.length) ?? [];
  const some = hits?.filter((h) => searched.length && h.matched.length < searched.length) ?? [];

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <IconButton t={t} icon="arrow-back" label="Back" color={t.text} onPress={onBack} />
        <Text style={[styles.h1, { color: t.text }]}>Find recipes</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Segmented<Mode>
          t={t}
          value={mode}
          onChange={(m) => (setMode(m), setHits(null), setError(null), setText(''))}
          options={[
            { value: 'ingredients', label: 'Ingredients', icon: 'nutrition-outline' },
            { value: 'name', label: 'Name', icon: 'search-outline' },
            { value: 'link', label: 'From a link', icon: 'link-outline' },
          ]}
        />
        <Text style={{ color: t.muted, fontSize: 13, marginTop: 12, marginBottom: 6 }}>
          {mode === 'ingredients' ? 'What do you want to use? Separate with commas.' : mode === 'name' ? 'A dish, like “pad thai” or “lasagna”.' : 'Paste the link to a recipe page from almost any recipe site.'}
        </Text>
        <View style={[styles.inputRow, { backgroundColor: t.card }, shadow(t)]}>
          <TextInput
            value={text}
            onChangeText={setText}
            onSubmitEditing={search}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={mode !== 'link'}
            keyboardType={mode === 'link' ? 'url' : 'default'}
            placeholder={mode === 'ingredients' ? 'chicken, soy sauce' : mode === 'name' ? 'teriyaki' : 'https://…'}
            placeholderTextColor={t.faint}
            style={[styles.input, { color: t.text }]}
            accessibilityLabel={mode === 'link' ? 'Recipe link' : 'Search'}
          />
          {busy ? (
            <ActivityIndicator color={t.accent} />
          ) : (
            <Pressable onPress={search} style={[styles.go, { backgroundColor: t.accent }]} accessibilityRole="button" accessibilityLabel={mode === 'link' ? 'Import' : 'Search'}>
              <Ionicons name={mode === 'link' ? 'download-outline' : 'search'} size={18} color="#fff" />
            </Pressable>
          )}
        </View>
        {!!error && <Text style={{ color: t.error, marginTop: 10 }}>{error}</Text>}

        {mode !== 'link' && (
          <Pressable
            onPress={() => WebBrowser.openBrowserAsync(webSearchUrl(text.trim() ? (mode === 'ingredients' ? terms(text) : [text.trim()]) : ['easy dinner'])).catch(() => {})}
            style={[styles.web, { borderColor: t.border }]}
            accessibilityRole="button"
          >
            <Ionicons name="globe-outline" size={18} color={t.accent} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontWeight: '700' }}>Search the whole web</Text>
              <Text style={{ color: t.muted, fontSize: 12.5 }}>Found one you like? Copy its link, then use “From a link” to import it.</Text>
            </View>
            <Ionicons name="open-outline" size={16} color={t.faint} />
          </Pressable>
        )}

        {mine.length > 0 && (
          <>
            <Text style={[styles.section, { color: t.muted }]}>Already in your recipes</Text>
            {mine.map((r) => (
              <Pressable key={r.id} onPress={() => onOpen(r.id)} style={[styles.hit, { backgroundColor: t.card }, shadow(t)]}>
                {r.photo ? <Image source={{ uri: r.photo }} style={styles.thumb} /> : <View style={[styles.thumb, { backgroundColor: t.accentSoft, alignItems: 'center', justifyContent: 'center' }]}><Text style={{ fontSize: 22 }}>📖</Text></View>}
                <Text style={{ color: t.text, fontWeight: '700', flex: 1 }}>{r.name}</Text>
                <Ionicons name="chevron-forward" size={18} color={t.faint} />
              </Pressable>
            ))}
          </>
        )}

        {hits && !hits.length && <Text style={{ color: t.muted, marginTop: 18 }}>Nothing in the recipe database for that. Try fewer ingredients, or search the whole web.</Text>}
        {(searched.length ? all : hits ?? []).length > 0 && (
          <>
            <Text style={[styles.section, { color: t.muted }]}>{searched.length > 1 ? `Uses ${searched.join(' and ')}` : 'Recipes'}</Text>
            {(searched.length ? all : hits ?? []).slice(0, 40).map((h) => (
              <Hit key={h.id} t={t} h={h} missing={[]} busy={opening === h.id} onPress={() => open(h)} />
            ))}
          </>
        )}
        {some.length > 0 && (
          <>
            <Text style={[styles.section, { color: t.muted }]}>{all.length ? 'Uses some of them' : `Nothing uses all of them; these use some`}</Text>
            {some.slice(0, 30).map((h) => (
              <Hit key={h.id} t={t} h={h} missing={searched.filter((s) => !h.matched.includes(s))} busy={opening === h.id} onPress={() => open(h)} />
            ))}
          </>
        )}
        {!!note && <Text style={{ color: t.muted, fontSize: 12.5, marginTop: 10 }}>{note}</Text>}
        {hits && hits.length > 0 && <Text style={{ color: t.faint, fontSize: 12, marginTop: 14 }}>Recipes from {key ? 'Spoonacular and ' : ''}TheMealDB{key ? '' : ', a free community recipe database. Add a Spoonacular key in Settings for many more'}.</Text>}
      </ScrollView>

      <Sheet t={t} visible={!!preview} onClose={() => setPreview(null)} title={preview?.title} footer={preview ? <Button t={t} icon="add-circle" label="Save to my recipes" onPress={() => save(preview)} style={{ marginTop: 10 }} /> : null}>
        {preview && <Preview t={t} f={preview} />}
      </Sheet>
    </View>
  );
}

function Hit({ t, h, missing, busy, onPress }: { t: Theme; h: Hit; missing: string[]; busy: boolean; onPress: () => void }) {
  const thumb = h.image ? (h.from === 'mealdb' ? h.image + '/preview' : h.image) : null;
  return (
    <Pressable onPress={onPress} style={[styles.hit, { backgroundColor: t.card }, shadow(t)]} accessibilityRole="button" accessibilityLabel={h.title}>
      {thumb ? <Image source={{ uri: thumb }} style={styles.thumb} /> : <View style={[styles.thumb, { backgroundColor: t.inputBg }]} />}
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontWeight: '700' }} numberOfLines={2}>
          {h.title}
        </Text>
        <Text style={{ color: t.muted, fontSize: 12.5 }}>
          {[missing.length ? `No ${missing.join(' or ')}` : null, h.found ? `${h.found.parsed.ingredients.length} ingredients${h.found.parsed.cookMinutes ? ` · ${h.found.parsed.cookMinutes} min` : ''}` : null].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {busy ? <ActivityIndicator color={t.accent} /> : <Ionicons name="chevron-forward" size={18} color={t.faint} />}
    </Pressable>
  );
}

function Preview({ t, f }: { t: Theme; f: FoundRecipe }) {
  const p = f.parsed;
  return (
    <View>
      {!!f.image && <Image source={{ uri: f.image }} style={styles.hero} resizeMode="cover" />}
      <Text style={{ color: t.muted, fontSize: 12.5, marginTop: 8 }}>
        {[f.source ? hostOf(f.source) : 'TheMealDB', p.servings ? `${p.servings} servings` : null, p.prepMinutes ? `prep ${p.prepMinutes} min` : null, p.cookMinutes ? `cook ${p.cookMinutes} min` : null].filter(Boolean).join(' · ')}
      </Text>
      {!!p.description && <Text style={{ color: t.text, marginTop: 6 }}>{p.description}</Text>}
      <Text style={[styles.section, { color: t.muted }]}>Ingredients · {p.ingredients.length}</Text>
      {p.ingredients.map((i) => (
        <Text key={i.id} style={{ color: t.text, lineHeight: 22 }}>
          • {[i.qty ? formatQty(i.qty) : null, i.unit ? unitLabel(i.unit, i.qty?.max ?? 1) : null, i.name].filter(Boolean).join(' ')}
          {i.note ? <Text style={{ color: t.muted }}>, {i.note}</Text> : null}
        </Text>
      ))}
      <Text style={[styles.section, { color: t.muted }]}>Steps · {p.steps.length}</Text>
      {p.steps.slice(0, 3).map((s, k) => (
        <Text key={s.id} style={{ color: t.text, lineHeight: 21, marginBottom: 4 }} numberOfLines={3}>
          {k + 1}. {s.text}
        </Text>
      ))}
      {p.steps.length > 3 && <Text style={{ color: t.muted }}>…and {p.steps.length - 3} more</Text>}
      {!!f.video && (
        <Pressable onPress={() => WebBrowser.openBrowserAsync(f.video!).catch(() => {})} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }} accessibilityRole="link">
          <Ionicons name="logo-youtube" size={18} color="#FF0000" />
          <Text style={{ color: t.accent, fontWeight: '700' }}>Watch the video</Text>
        </Pressable>
      )}
      <Text style={{ color: t.faint, fontSize: 12, marginTop: 10 }}>Saved recipes are yours to edit. Nutrition is worked out from the ingredients like any other recipe.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  h1: { fontSize: 22, fontWeight: '800', flex: 1 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, paddingLeft: 14, paddingRight: 6, paddingVertical: 6 },
  input: { flex: 1, fontSize: 16, paddingVertical: 8 },
  go: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  web: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, padding: 12, marginTop: 12 },
  section: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 18, marginBottom: 8 },
  hit: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, padding: 10, marginBottom: 8 },
  thumb: { width: 56, height: 56, borderRadius: 10 },
  hero: { width: '100%', height: 180, borderRadius: 14 },
});
