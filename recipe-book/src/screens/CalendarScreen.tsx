import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, IconButton, MonthCalendar, SectionTitle, Sheet } from '../components/ui';
import { relative, shortDate } from '../dates';
import { calendarMarks, markMade, plan, unmarkMade, unplan } from '../recipes';
import { Theme } from '../theme';
import { Recipe } from '../types';

export function CalendarScreen({
  t,
  recipes,
  today,
  onOpen,
  onChange,
}: {
  t: Theme;
  recipes: Recipe[];
  today: string;
  onOpen: (id: string) => void;
  onChange: (r: Recipe) => void;
}) {
  const [month, setMonth] = useState(today);
  const [day, setDay] = useState(today);
  const [picking, setPicking] = useState<null | 'plan' | 'made'>(null);
  const marks = useMemo(() => calendarMarks(recipes), [recipes]);
  const madeOn = recipes.filter((r) => r.made.includes(day));
  const plannedOn = recipes.filter((r) => r.planned.includes(day));
  const upcoming = useMemo(
    () =>
      recipes
        .flatMap((r) => r.planned.filter((d) => d >= today).map((d) => ({ d, r })))
        .sort((a, b) => a.d.localeCompare(b.d))
        .slice(0, 20),
    [recipes, today],
  );

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}>
      <Text style={[styles.h1, { color: t.text }]}>Meal plan</Text>
      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <MonthCalendar t={t} month={month} onMonth={setMonth} selected={day} onSelect={setDay} today={today} marks={marks} />
        <View style={styles.legend}>
          <Legend color={t.made} label="Made" t={t} />
          <Legend color={t.planned} label="Planned" t={t} />
        </View>
      </View>

      <SectionTitle t={t}>
        {shortDate(day, today)} · {relative(day, today)}
      </SectionTitle>
      {madeOn.length === 0 && plannedOn.length === 0 && <Text style={{ color: t.faint, marginBottom: 6 }}>Nothing on this day.</Text>}
      {plannedOn.map((r) => (
        <Row
          key={'p' + r.id}
          t={t}
          icon="calendar"
          color={t.planned}
          title={r.name}
          sub="Planned"
          onPress={() => onOpen(r.id)}
          actions={
            <>
              {day <= today && <IconButton t={t} icon="checkmark-circle-outline" label={`Mark ${r.name} made`} color={t.made} onPress={() => onChange(markMade(r, day))} />}
              <IconButton t={t} icon="close" label={`Unplan ${r.name}`} onPress={() => onChange(unplan(r, day))} />
            </>
          }
        />
      ))}
      {madeOn.map((r) => (
        <Row
          key={'m' + r.id}
          t={t}
          icon="checkmark-circle"
          color={t.made}
          title={r.name}
          sub="Made"
          onPress={() => onOpen(r.id)}
          actions={<IconButton t={t} icon="close" label={`Remove ${r.name}`} onPress={() => onChange(unmarkMade(r, day))} />}
        />
      ))}
      <View style={styles.buttons}>
        <Button t={t} kind="secondary" icon="calendar-outline" label="Plan a recipe" onPress={() => setPicking('plan')} style={{ flex: 1 }} disabled={!recipes.length} />
        {day <= today && (
          <Button t={t} kind="secondary" icon="checkmark-circle-outline" label="Log a recipe" onPress={() => setPicking('made')} style={{ flex: 1 }} disabled={!recipes.length} />
        )}
      </View>

      <SectionTitle t={t}>Coming up</SectionTitle>
      {upcoming.length === 0 && <Text style={{ color: t.faint }}>Nothing planned. Pick a day above and tap “Plan a recipe”.</Text>}
      {upcoming.map(({ d, r }) => (
        <Row key={d + r.id} t={t} icon="calendar" color={t.planned} title={r.name} sub={`${shortDate(d, today)} · ${relative(d, today)}`} onPress={() => onOpen(r.id)} />
      ))}

      <RecipePicker
        t={t}
        visible={picking !== null}
        title={picking === 'plan' ? `Plan for ${shortDate(day, today)}` : `Made on ${shortDate(day, today)}`}
        recipes={recipes}
        onClose={() => setPicking(null)}
        onPick={(r) => {
          onChange(picking === 'plan' ? plan(r, day) : markMade(r, day));
          setPicking(null);
        }}
      />
    </ScrollView>
  );
}

function Legend({ t, color, label }: { t: Theme; color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text style={{ color: t.muted, fontSize: 13 }}>{label}</Text>
    </View>
  );
}

function Row({
  t,
  icon,
  color,
  title,
  sub,
  onPress,
  actions,
}: {
  t: Theme;
  icon: 'calendar' | 'checkmark-circle';
  color: string;
  title: string;
  sub: string;
  onPress: () => void;
  actions?: React.ReactNode;
}) {
  return (
    <View style={[styles.row, { backgroundColor: t.card, borderColor: t.border }]}>
      <Ionicons name={icon} size={20} color={color} />
      <Pressable style={{ flex: 1 }} onPress={onPress} accessibilityRole="button" accessibilityLabel={`Open ${title}`}>
        <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }} numberOfLines={1}>
          {title}
        </Text>
        <Text style={{ color: t.muted, fontSize: 13 }}>{sub}</Text>
      </Pressable>
      {actions}
    </View>
  );
}

function RecipePicker({
  t,
  visible,
  title,
  recipes,
  onClose,
  onPick,
}: {
  t: Theme;
  visible: boolean;
  title: string;
  recipes: Recipe[];
  onClose: () => void;
  onPick: (r: Recipe) => void;
}) {
  const [q, setQ] = useState('');
  const shown = recipes.filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Sheet t={t} visible={visible} onClose={onClose} title={title}>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Search"
        placeholderTextColor={t.faint}
        style={[styles.search, { backgroundColor: t.inputBg, color: t.text }]}
        accessibilityLabel="Search recipes"
      />
      {shown.map((r) => (
        <Pressable key={r.id} onPress={() => onPick(r)} style={[styles.pick, { borderColor: t.border }]} accessibilityRole="button">
          <Text style={{ color: t.text, fontSize: 16 }}>{r.name}</Text>
        </Pressable>
      ))}
      {shown.length === 0 && <Text style={{ color: t.faint, paddingVertical: 12 }}>No recipes found.</Text>}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 28, fontWeight: '800', marginTop: 8, marginBottom: 12 },
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 10 },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: 18, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 12, marginBottom: 8 },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 4 },
  search: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, marginBottom: 8 },
  pick: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
});
