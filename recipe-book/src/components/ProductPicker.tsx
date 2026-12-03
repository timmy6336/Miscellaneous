// Find a packaged product: scan its barcode, type the number, or pick a recent one.
// Shows the label numbers and flags entries that don't add up before you use them.

import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { checkProduct, cleanBarcode, LookupError, lookupBarcode, macrosFor, Product } from '../foodfacts';
import { useStore } from '../store';
import { BarcodeScanner } from './BarcodeScanner';
import { Button } from './ui';

const r1 = (n: number) => Math.round(n * 10) / 10;

export function ProductPicker({ onPick, onCancel, hint }: { onPick: (p: Product) => void; onCancel?: () => void; hint?: string }) {
  const { t, foods, rememberFood } = useStore();
  const [scanning, setScanning] = useState(false);
  const [code, setCode] = useState('');
  const [state, setState] = useState<{ s: 'idle' | 'loading' } | { s: 'error'; message: string } | { s: 'missing'; code: string }>({ s: 'idle' });
  const [found, setFound] = useState<Product | null>(null);

  const find = async (raw: string) => {
    const c = cleanBarcode(raw);
    setScanning(false);
    const cached = foods.find((f) => f.barcode === c);
    if (cached) return (setFound(cached), setState({ s: 'idle' }));
    setState({ s: 'loading' });
    try {
      const p = await lookupBarcode(c);
      if (!p) return setState({ s: 'missing', code: c });
      rememberFood(p);
      setFound(p);
      setState({ s: 'idle' });
    } catch (e) {
      setState({ s: 'error', message: e instanceof LookupError ? e.message : 'Something went wrong looking that up.' });
    }
  };

  if (found) {
    const issue = found.edited ? null : checkProduct(found);
    const per = found.servingG ?? 100;
    const m = macrosFor(found, per);
    const use = (p: Product) => {
      if (p !== found) rememberFood(p);
      onPick(p);
    };
    return (
      <View style={[styles.box, { borderColor: t.border }]}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <Ionicons name="barcode-outline" size={22} color={t.accent} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '700' }}>{found.name}</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>
              {[found.brand, found.servingG ? `per serving (${r1(per)} ${found.unit})` : `per 100 ${found.unit}`].filter(Boolean).join(' · ')}: {Math.round(m.kcal)} kcal · P {r1(m.protein)} · C {r1(m.carbs)} · F {r1(m.fat)}
              {found.packageG ? ` · pack ${Math.round(found.packageG)} ${found.unit}` : ''}
            </Text>
          </View>
        </View>
        {issue && (
          <View style={[styles.warn, { backgroundColor: t.accentSoft }]}>
            <Text style={{ color: t.text, fontSize: 12.5, lineHeight: 17 }}>⚠️ {issue.message}</Text>
          </View>
        )}
        {issue?.fix ? (
          <Button
            t={t}
            icon="construct-outline"
            label={`Use it with ~${r1((issue.fix.per100 * per) / 100)} g ${issue.fix.field}`}
            onPress={() => use({ ...found, per100: { ...found.per100, [issue.fix!.field]: issue.fix!.per100 }, edited: true })}
            style={{ marginTop: 10 }}
          />
        ) : (
          <Button t={t} icon="checkmark" label="Use this product" onPress={() => use(found)} style={{ marginTop: 10 }} />
        )}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
          {issue?.fix && <Button t={t} kind="ghost" label="Use as listed" onPress={() => use(found)} style={{ flex: 1 }} />}
          <Button t={t} kind="ghost" label="Scan another" onPress={() => setFound(null)} style={{ flex: 1 }} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.box, { borderColor: t.border }]}>
      {!!hint && <Text style={{ color: t.muted, fontSize: 12.5, marginBottom: 8 }}>{hint}</Text>}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button t={t} icon="scan-outline" label="Scan barcode" onPress={() => setScanning(true)} style={{ flex: 1 }} />
        {onCancel && <Button t={t} kind="ghost" label="Cancel" onPress={onCancel} />}
      </View>
      <View style={[styles.search, { backgroundColor: t.inputBg }]}>
        <Ionicons name="keypad-outline" size={16} color={t.faint} />
        <TextInput
          value={code}
          onChangeText={setCode}
          placeholder="…or type the barcode number"
          placeholderTextColor={t.faint}
          keyboardType="number-pad"
          onSubmitEditing={() => code.trim() && find(code)}
          style={{ flex: 1, color: t.text, fontSize: 15, paddingVertical: 9 }}
        />
        {cleanBarcode(code).length >= 6 && (
          <Pressable onPress={() => find(code)} hitSlop={8}>
            <Text style={{ color: t.accent, fontWeight: '700' }}>Look up</Text>
          </Pressable>
        )}
      </View>
      {state.s === 'loading' && <ActivityIndicator color={t.accent} style={{ marginTop: 10 }} />}
      {state.s === 'error' && <Text style={{ color: t.error, marginTop: 8 }}>{state.message}</Text>}
      {state.s === 'missing' && <Text style={{ color: t.text, marginTop: 8 }}>Barcode {state.code} isn't in Open Food Facts. You can type its label values under “Enter my own values” instead.</Text>}
      {foods.length > 0 && (
        <View style={{ marginTop: 10 }}>
          <Text style={{ color: t.muted, fontSize: 11.5, fontWeight: '700', letterSpacing: 0.6 }}>RECENTLY SCANNED</Text>
          {foods.slice(0, 5).map((f) => (
            <Pressable key={f.barcode} onPress={() => setFound(f)} style={({ pressed }) => [styles.recent, { borderColor: t.border, opacity: pressed ? 0.6 : 1 }]}>
              <Text style={{ color: t.text, flex: 1 }} numberOfLines={1}>
                {f.name}
                {f.brand ? <Text style={{ color: t.muted }}> · {f.brand}</Text> : null}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={t.faint} />
            </Pressable>
          ))}
        </View>
      )}
      <BarcodeScanner visible={scanning} onClose={() => setScanning(false)} onScanned={find} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, paddingHorizontal: 10, marginTop: 10 },
  warn: { borderRadius: 10, padding: 10, marginTop: 10 },
  recent: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth },
});
