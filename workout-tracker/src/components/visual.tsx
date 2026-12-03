// Decorative and data-display pieces: recipe covers, progress rings, stars, segmented control.

import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Theme } from '../theme';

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
            stroke={color}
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
      <View style={{ width: `${Math.min(100, frac * 100)}%`, height: '100%', borderRadius: height / 2, backgroundColor: color }} />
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
