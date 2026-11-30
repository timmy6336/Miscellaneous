// Shopping list grouped by aisle; add from the week's plan or by typing.

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, IconButton } from '../components/ui';
import { addDays, shortDate } from '../dates';
import { useStore } from '../store';
import { addIngredients, addLine, formatItem, groupByAisle, shareText } from '../shopping';
import { shadow } from '../theme';

const AISLE_ICON: Record<string, string> = {
  Produce: '🥬',
  'Meat & fish': '🥩',
  'Dairy & eggs': '🧀',
  Bakery: '🥖',
  Pantry: '🫙',
  'Spices & sauces': '🧂',
  Frozen: '🧊',
  Drinks: '🧃',
  Other: '🛍️',
};

export function ShoppingScreen() {
  const { t, shopping, setShopping, recipes, today } = useStore();
  const [line, setLine] = useState('');
  const groups = useMemo(() => groupByAisle(shopping), [shopping]);
  const checked = shopping.filter((i) => i.checked);
  const weekEnd = addDays(today, 6);
  const plannedThisWeek = recipes.flatMap((r) => r.planned.filter((d) => d >= today && d <= weekEnd).map((d) => ({ r, d })));

  const add = () => {
    if (!line.trim()) return;
    setShopping(addLine(shopping, line));
    setLine('');
  };

  const addWeek = () => {
    let list = shopping;
    for (const { r } of plannedThisWeek) list = addIngredients(list, r.ingredients, { source: r.name });
    setShopping(list);
    Alert.alert('Added to your list', plannedThisWeek.map(({ r, d }) => `• ${r.name} (${shortDate(d, today)})`).join('\n'));
  };

  const toggle = (id: string) => setShopping(shopping.map((i) => (i.id === id ? { ...i, checked: !i.checked } : i)));

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={[styles.h1, { color: t.text }]}>Shopping</Text>
          <IconButton t={t} icon="share-outline" label="Share list" color={t.text} onPress={() => Share.share({ message: shareText(shopping) })} />
          {shopping.length > 0 && (
            <IconButton
              t={t}
              icon="trash-outline"
              label="Clear list"
              color={t.text}
              onPress={() =>
                Alert.alert('Clear the whole list?', undefined, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Clear', style: 'destructive', onPress: () => setShopping([]) },
                ])
              }
            />
          )}
        </View>

        <View style={[styles.addRow, { backgroundColor: t.card }, shadow(t)]}>
          <Ionicons name="add-circle" size={22} color={t.accent} />
          <TextInput
            value={line}
            onChangeText={setLine}
            onSubmitEditing={add}
            placeholder="Add an item, e.g. 2 lemons"
            placeholderTextColor={t.faint}
            returnKeyType="done"
            blurOnSubmit={false}
            style={{ flex: 1, color: t.text, fontSize: 16, paddingVertical: 12 }}
          />
          {!!line.trim() && <Button t={t} label="Add" onPress={add} style={{ paddingVertical: 6 }} />}
        </View>

        {plannedThisWeek.length > 0 && (
          <Pressable onPress={addWeek} style={[styles.weekBtn, { backgroundColor: t.plannedSoft }]}>
            <Ionicons name="calendar" size={20} color={t.planned} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontWeight: '700' }}>Add this week's plan</Text>
              <Text style={{ color: t.muted, fontSize: 12.5 }} numberOfLines={1}>
                {plannedThisWeek.length} planned: {[...new Set(plannedThisWeek.map((p) => p.r.name))].join(', ')}
              </Text>
            </View>
            <Ionicons name="add" size={22} color={t.planned} />
          </Pressable>
        )}

        {!shopping.length && (
          <View style={styles.empty}>
            <Text style={{ fontSize: 44 }}>🛒</Text>
            <Text style={{ color: t.text, fontSize: 17, fontWeight: '700' }}>Your list is empty</Text>
            <Text style={{ color: t.muted, textAlign: 'center', lineHeight: 20 }}>
              Type items above, tap “Shopping list” on a recipe, or plan recipes for the week and add them all at once. Same ingredients are combined and sorted by aisle.
            </Text>
          </View>
        )}

        {groups.map((g) => (
          <View key={g.aisle} style={{ marginTop: 18 }}>
            <Text style={[styles.aisle, { color: t.muted }]}>
              {AISLE_ICON[g.aisle]} {g.aisle}
            </Text>
            <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
              {g.items.map((i, n) => (
                <Pressable key={i.id} onPress={() => toggle(i.id)} style={[styles.item, n > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: t.border }]} accessibilityRole="checkbox" accessibilityState={{ checked: false }}>
                  <Ionicons name="ellipse-outline" size={22} color={t.faint} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: t.text, fontSize: 16 }}>{formatItem(i)}</Text>
                    {i.sources.length > 0 && (
                      <Text style={{ color: t.faint, fontSize: 12 }} numberOfLines={1}>
                        {i.sources.join(' · ')}
                      </Text>
                    )}
                  </View>
                  <IconButton t={t} icon="close" size={16} label={`Remove ${i.name}`} onPress={() => setShopping(shopping.filter((x) => x.id !== i.id))} />
                </Pressable>
              ))}
            </View>
          </View>
        ))}

        {checked.length > 0 && (
          <View style={{ marginTop: 22 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[styles.aisle, { color: t.muted }]}>✓ In the basket ({checked.length})</Text>
              <Button t={t} kind="ghost" label="Clear" onPress={() => setShopping(shopping.filter((i) => !i.checked))} />
            </View>
            {checked.map((i) => (
              <Pressable key={i.id} onPress={() => toggle(i.id)} style={styles.item} accessibilityRole="checkbox" accessibilityState={{ checked: true }}>
                <Ionicons name="checkmark-circle" size={22} color={t.made} />
                <Text style={{ color: t.faint, fontSize: 16, textDecorationLine: 'line-through', flex: 1 }}>{formatItem(i)}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 8, paddingBottom: 14 },
  h1: { fontSize: 30, fontWeight: '800', flex: 1 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, paddingHorizontal: 14 },
  weekBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 14, marginTop: 12 },
  empty: { alignItems: 'center', gap: 8, paddingTop: 50, paddingHorizontal: 20 },
  aisle: { fontSize: 13, fontWeight: '700', letterSpacing: 0.4, marginBottom: 8 },
  card: { borderRadius: 16, paddingHorizontal: 14 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
});
