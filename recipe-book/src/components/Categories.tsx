import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { DEFAULT_CATEGORIES, normalizeCategory } from '../recipes';
import { Theme } from '../theme';
import { Button, Chip, IconButton, Sheet } from './ui';

/** Multi-select chips for a recipe's categories, with an inline "+ New". */
export function CategoryPicker({
  t,
  categories,
  selected,
  onChange,
  onCreate,
}: {
  t: Theme;
  categories: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  /** Adds a new category to the list; returns its final name. */
  onCreate: (name: string) => string | null;
}) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const toggle = (c: string) => onChange(selected.includes(c) ? selected.filter((x) => x !== c) : [...selected, c]);
  // Categories this recipe has that were since removed from the list still show.
  const all = [...categories, ...selected.filter((c) => !categories.includes(c))];

  const create = () => {
    const name = onCreate(text);
    if (name && !selected.includes(name)) onChange([...selected, name]);
    setText('');
    setAdding(false);
  };

  return (
    <View style={styles.wrap}>
      {all.map((c) => (
        <Chip key={c} t={t} label={c} on={selected.includes(c)} onPress={() => toggle(c)} />
      ))}
      {adding ? (
        <View style={[styles.newBox, { backgroundColor: t.inputBg, borderColor: t.accent }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            onSubmitEditing={create}
            onBlur={() => !text.trim() && setAdding(false)}
            placeholder="New category"
            placeholderTextColor={t.faint}
            autoFocus
            returnKeyType="done"
            style={{ color: t.text, minWidth: 110, paddingVertical: 6, fontSize: 14 }}
            accessibilityLabel="New category name"
          />
          <IconButton t={t} icon="checkmark" label="Add category" color={t.accent} size={18} onPress={create} />
        </View>
      ) : (
        <Pressable onPress={() => setAdding(true)} style={[styles.newChip, { borderColor: t.border }]} accessibilityRole="button" accessibilityLabel="New category">
          <Ionicons name="add" size={16} color={t.accent} />
          <Text style={{ color: t.accent, fontWeight: '600' }}>New</Text>
        </Pressable>
      )}
    </View>
  );
}

/** Add, delete and restore categories. */
export function ManageCategoriesSheet({
  t,
  visible,
  categories,
  counts,
  onClose,
  onAdd,
  onDelete,
}: {
  t: Theme;
  visible: boolean;
  categories: string[];
  counts: Record<string, number>;
  onClose: () => void;
  onAdd: (name: string) => string | null;
  onDelete: (name: string) => void;
}) {
  const [text, setText] = useState('');
  const missingDefaults = DEFAULT_CATEGORIES.filter((d) => !categories.some((c) => c.toLowerCase() === d.toLowerCase()));

  const confirmDelete = (c: string) => {
    const n = counts[c] ?? 0;
    Alert.alert(`Delete “${c}”?`, n ? `It will be removed from ${n} recipe${n === 1 ? '' : 's'}. The recipes themselves stay.` : undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => onDelete(c) },
    ]);
  };

  return (
    <Sheet t={t} visible={visible} onClose={onClose} title="Categories">
      <View style={[styles.addRow, { backgroundColor: t.inputBg }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={() => {
            onAdd(text);
            setText('');
          }}
          placeholder="Add a category, e.g. Meal prep"
          placeholderTextColor={t.faint}
          returnKeyType="done"
          style={{ flex: 1, color: t.text, fontSize: 16, paddingVertical: 10 }}
          accessibilityLabel="New category name"
        />
        <IconButton
          t={t}
          icon="add-circle"
          label="Add category"
          color={t.accent}
          size={28}
          onPress={() => {
            onAdd(text);
            setText('');
          }}
        />
      </View>
      {categories.map((c) => (
        <View key={c} style={[styles.row, { borderColor: t.border }]}>
          <Ionicons name="pricetag-outline" size={18} color={t.muted} />
          <Text style={{ color: t.text, fontSize: 16, flex: 1 }}>{c}</Text>
          <Text style={{ color: t.faint, fontSize: 13 }}>{counts[c] ?? 0}</Text>
          <IconButton t={t} icon="trash-outline" label={`Delete ${c}`} size={18} color={t.error} onPress={() => confirmDelete(c)} />
        </View>
      ))}
      {categories.length === 0 && <Text style={{ color: t.faint, paddingVertical: 12 }}>No categories.</Text>}
      {missingDefaults.length > 0 && (
        <Button
          t={t}
          kind="ghost"
          icon="refresh"
          label={`Restore defaults (${missingDefaults.join(', ')})`}
          onPress={() => missingDefaults.forEach((d) => onAdd(d))}
          style={{ marginTop: 8 }}
        />
      )}
    </Sheet>
  );
}


const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  newChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed' },
  newBox: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, borderWidth: 1, paddingLeft: 12, paddingRight: 2 },
  addRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, paddingLeft: 12, paddingRight: 4, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
});
