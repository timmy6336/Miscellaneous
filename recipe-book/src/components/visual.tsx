// Decorative and data-display pieces: recipe covers, progress rings, stars, segmented control.

import { Ionicons } from '@expo/vector-icons';
import { useId } from 'react';
import { Image, Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { coverFor, Theme } from '../theme';
import { Recipe } from '../types';

/** A recipe's photo, or a warm gradient with an emoji for its category. */
export function Cover({ recipe, size, height, radius = 14, emojiSize, style }: { recipe: Pick<Recipe, 'name' | 'categories' | 'photo'>; size?: number; height?: number; radius?: number; emojiSize?: number; style?: ViewStyle }) {
  const w = size ?? '100%';
  const h = height ?? size ?? 120;
  const id = 'g' + useId().replace(/[^a-zA-Z0-9]/g, '');
  if (recipe.photo) {
    return <Image source={{ uri: recipe.photo }} style={[{ width: w as number, height: h, borderRadius: radius }, style as object]} resizeMode="cover" accessibilityIgnoresInvertColors />;
  }
  const { colors, emoji } = coverFor(recipe.name, recipe.categories);
  return (
    <View style={[{ width: w as number, height: h, borderRadius: radius, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, style]}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors[0]} />
            <Stop offset="1" stopColor={colors[1]} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
        <Circle cx="85%" cy="15%" r={h * 0.45} fill="#fff" opacity={0.12} />
        <Circle cx="10%" cy="95%" r={h * 0.35} fill="#fff" opacity={0.08} />
      </Svg>
      <Text style={{ fontSize: emojiSize ?? Math.round(h * 0.42) }}>{emoji}</Text>
    </View>
  );
}

/** A progress ring; goes a different colour when over the goal. */
export function Ring({ t, size, stroke, value, goal, color, children }: { t: Theme; size: number; stroke: number; value: number; goal: number; color: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = goal > 0 ? value / goal : 0;
  const shown = Math.min(1, frac);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={t.border} strokeWidth={stroke} fill="none" />
        {shown > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={frac > 1.05 ? t.error : color}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${c * shown} ${c}`}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      {children}
    </View>
  );
}

/** Horizontal progress bar. */
export function Bar({ t, value, goal, color, height = 8 }: { t: Theme; value: number; goal: number; color: string; height?: number }) {
  const frac = goal > 0 ? value / goal : 0;
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: t.border, overflow: 'hidden' }}>
      <View style={{ width: `${Math.min(100, frac * 100)}%`, height: '100%', borderRadius: height / 2, backgroundColor: frac > 1.05 ? t.error : color }} />
    </View>
  );
}

export function Stars({ t, value, onChange, size = 22 }: { t: Theme; value: number | null | undefined; onChange?: (v: number | null) => void; size?: number }) {
  const v = value ?? 0;
  return (
    <View style={{ flexDirection: 'row', gap: size > 16 ? 4 : 1 }} accessibilityRole={onChange ? 'adjustable' : undefined} accessibilityLabel={`${v} of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const icon = <Ionicons name={n <= v ? 'star' : 'star-outline'} size={size} color={n <= v ? t.star : t.faint} />;
        return onChange ? (
          <Pressable key={n} hitSlop={4} onPress={() => onChange(n === v ? null : n)} accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}>
            {icon}
          </Pressable>
        ) : (
          <View key={n}>{icon}</View>
        );
      })}
    </View>
  );
}

export function Segmented<T extends string>({ t, value, options, onChange }: { t: Theme; value: T; options: { value: T; label: string; icon?: React.ComponentProps<typeof Ionicons>['name'] }[]; onChange: (v: T) => void }) {
  return (
    <View style={[styles.seg, { backgroundColor: t.inputBg }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[styles.segItem, on && { backgroundColor: t.card, shadowColor: t.shadow, shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 }]}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
          >
            {o.icon && <Ionicons name={o.icon} size={16} color={on ? t.accent : t.muted} />}
            <Text style={{ color: on ? t.text : t.muted, fontWeight: on ? '700' : '500', fontSize: 14 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Small rounded label. */
export function Pill({ text, color, bg, icon }: { text: string; color: string; bg: string; icon?: React.ComponentProps<typeof Ionicons>['name'] }) {
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon && <Ionicons name={icon} size={13} color={color} />}
      <Text style={{ color, fontSize: 12.5, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  seg: { flexDirection: 'row', borderRadius: 12, padding: 3 },
  segItem: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 10 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 12 },
});
