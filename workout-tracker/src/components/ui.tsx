import { Ionicons } from '@expo/vector-icons';
import { ComponentProps, ReactNode, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, dateKey, fromKey, MONTH_LONG } from '../dates';
import { Theme } from '../theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Sheet({
  t,
  visible,
  onClose,
  title,
  children,
  footer,
}: {
  t: Theme;
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={[styles.backdrop, { backgroundColor: t.overlay }]} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { backgroundColor: t.card, paddingBottom: insets.bottom + 12 }]}>
          <View style={[styles.grabber, { backgroundColor: t.border }]} />
          {!!title && <Text style={[styles.sheetTitle, { color: t.text }]}>{title}</Text>}
          <ScrollView style={{ maxHeight: 560 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Button({
  t,
  label,
  onPress,
  icon,
  kind = 'primary',
  disabled,
  style,
}: {
  t: Theme;
  label: string;
  onPress: () => void;
  icon?: IconName;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  style?: object;
}) {
  const bg = kind === 'primary' ? t.accent : kind === 'secondary' ? t.accentSoft : 'transparent';
  const fg = kind === 'primary' ? '#fff' : kind === 'danger' ? t.error : t.accent;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.button, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 }, style]}
    >
      {icon && <Ionicons name={icon} size={18} color={fg} />}
      <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ t, icon, onPress, label, color, size = 22 }: { t: Theme; icon: IconName; onPress: () => void; label: string; color?: string; size?: number }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityLabel={label} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1, padding: 4 })}>
      <Ionicons name={icon} size={size} color={color ?? t.muted} />
    </Pressable>
  );
}

export function Field({ t, label, style, ...props }: TextInputProps & { t: Theme; label?: string }) {
  return (
    <View style={{ marginBottom: 12 }}>
      {label && <Text style={[styles.label, { color: t.muted }]}>{label}</Text>}
      <TextInput
        placeholderTextColor={t.faint}
        {...props}
        style={[styles.input, { backgroundColor: t.inputBg, color: t.text }, props.multiline && { minHeight: 80, textAlignVertical: 'top' }, style]}
      />
    </View>
  );
}

export function SectionTitle({ t, children, right }: { t: Theme; children: ReactNode; right?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={[styles.section, { color: t.muted }]}>{children}</Text>
      {right}
    </View>
  );
}

export function Stepper({ t, value, onChange, min = 1, max = 99, step = 1 }: { t: Theme; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  return (
    <View style={styles.stepper}>
      <IconButton t={t} icon="remove-circle-outline" label="Fewer" color={t.accent} size={28} onPress={() => onChange(Math.max(min, value - step))} />
      <Text style={[styles.stepValue, { color: t.text }]}>{value}</Text>
      <IconButton t={t} icon="add-circle-outline" label="More" color={t.accent} size={28} onPress={() => onChange(Math.min(max, value + step))} />
    </View>
  );
}

export function Chip({ t, label, on, onPress }: { t: Theme; label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      style={[styles.chip, { backgroundColor: on ? t.accent : t.inputBg, borderColor: on ? t.accent : t.border }]}
    >
      <Text style={{ color: on ? '#fff' : t.text, fontWeight: '500', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

/** Month grid with coloured dots for days when recipes were made/planned. */
export function MonthCalendar({
  t,
  month,
  onMonth,
  selected,
  onSelect,
  today,
  marks = {},
}: {
  t: Theme;
  /** Any day in the month to show, "YYYY-MM-DD". */
  month: string;
  onMonth: (month: string) => void;
  selected: string | null;
  onSelect: (day: string) => void;
  today: string;
  /** Dot colours per day, "YYYY-MM-DD" -> colours. */
  marks?: Record<string, string[]>;
}) {
  const first = fromKey(month.slice(0, 8) + '01');
  const startKey = addDays(dateKey(first), -first.getDay());
  const weeks: string[][] = [];
  for (let w = 0; w < 6; w++) {
    const week = Array.from({ length: 7 }, (_, d) => addDays(startKey, w * 7 + d));
    if (w > 3 && week[0].slice(0, 7) !== month.slice(0, 7)) break;
    weeks.push(week);
  }
  const shift = (n: number) => onMonth(dateKey(new Date(first.getFullYear(), first.getMonth() + n, 1)));
  return (
    <View>
      <View style={styles.calHeader}>
        <IconButton t={t} icon="chevron-back" label="Previous month" onPress={() => shift(-1)} />
        <Text style={[styles.calTitle, { color: t.text }]}>
          {MONTH_LONG[first.getMonth()]} {first.getFullYear()}
        </Text>
        <IconButton t={t} icon="chevron-forward" label="Next month" onPress={() => shift(1)} />
      </View>
      <View style={styles.calRow}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <Text key={i} style={[styles.calDow, { color: t.faint }]}>
            {d}
          </Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]} style={styles.calRow}>
          {week.map((day) => {
            const inMonth = day.slice(0, 7) === month.slice(0, 7);
            const isSel = day === selected;
            const mark = marks[day];
            return (
              <Pressable key={day} onPress={() => onSelect(day)} style={styles.calCell} accessibilityLabel={day} accessibilityState={{ selected: isSel }}>
                <View style={[styles.calDay, isSel && { backgroundColor: t.accent }, !isSel && day === today && { borderColor: t.accent, borderWidth: 1.5 }]}>
                  <Text style={{ color: isSel ? '#fff' : inMonth ? t.text : t.faint, fontWeight: day === today ? '700' : '400' }}>{+day.slice(8)}</Text>
                </View>
                <View style={styles.dots}>
                  {(mark ?? []).slice(0, 3).map((c, i) => (
                    <View key={i} style={[styles.dot, { backgroundColor: c }]} />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** A sheet that asks for a date. */
export function DatePickerSheet({
  t,
  visible,
  title,
  today,
  initial,
  onClose,
  onPick,
  confirmLabel = 'Choose',
}: {
  t: Theme;
  visible: boolean;
  title: string;
  today: string;
  initial: string;
  onClose: () => void;
  onPick: (day: string) => void;
  confirmLabel?: string;
}) {
  return (
    <Sheet t={t} visible={visible} onClose={onClose} title={title}>
      <DatePickerBody t={t} today={today} initial={initial} onPick={onPick} confirmLabel={confirmLabel} />
    </Sheet>
  );
}

function DatePickerBody({ t, today, initial, onPick, confirmLabel }: { t: Theme; today: string; initial: string; onPick: (d: string) => void; confirmLabel: string }) {
  const [month, setMonth] = useState(initial);
  const [day, setDay] = useState(initial);
  return (
    <View>
      <MonthCalendar t={t} month={month} onMonth={setMonth} selected={day} onSelect={setDay} today={today} />
      <Button t={t} label={confirmLabel} onPress={() => onPick(day)} style={{ marginTop: 12 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 8 },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontSize: 19, fontWeight: '700', marginBottom: 12 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 16 },
  buttonText: { fontSize: 15, fontWeight: '600' },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginBottom: 6, textTransform: 'uppercase' },
  input: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 8 },
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepValue: { fontSize: 18, fontWeight: '600', minWidth: 28, textAlign: 'center', fontVariant: ['tabular-nums'] },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, borderWidth: 1 },
  calHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  calTitle: { fontSize: 17, fontWeight: '700' },
  calRow: { flexDirection: 'row' },
  calDow: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '600', paddingVertical: 4 },
  calCell: { flex: 1, alignItems: 'center', paddingVertical: 3 },
  calDay: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 3, height: 6, marginTop: 2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
