// The home-screen widget: today's session and the week at a glance, with
// one tap to start training or do a two-minute stretch.

import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { WidgetData } from './data';

const C = {
  light: { bg: '#4F46E5', text: '#FFFFFF', sub: '#DCDBFF', dot: '#6D66F0', btn: '#FFFFFF', btnText: '#4F46E5', ghost: '#6159EC' },
  dark: { bg: '#1A1A21', text: '#F1F0F5', sub: '#A09FAD', dot: '#2A2A33', btn: '#8B85FF', btnText: '#FFFFFF', ghost: '#2A2A33' },
} as const;
const DONE = '#22C55E' as const;

export function TodayWidget({ d, today }: { d: WidgetData | null; today: string }) {
  const c = d?.dark ? C.dark : C.light;
  const fresh = d && d.date === today;
  const kicker = fresh ? d.kicker : 'REP LOG';
  const title = fresh ? d.title : 'Ready when you are';
  const sub = fresh ? d.sub : 'Tap to see today’s workout';
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'replog://train' }}
      accessibilityLabel={`${kicker}: ${title}`}
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.bg, borderRadius: 22, padding: 14, flexDirection: 'column', justifyContent: 'space-between' }}
    >
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', alignItems: 'center', justifyContent: 'space-between' }}>
        <TextWidget text={kicker} style={{ fontSize: 11, color: c.sub, fontWeight: '700', letterSpacing: 0.08 }} />
        {d && d.streak > 0 ? <TextWidget text={`🔥 ${d.streak} wk`} style={{ fontSize: 12, color: c.text, fontWeight: '700' }} /> : <TextWidget text=" " style={{ fontSize: 12 }} />}
      </FlexWidget>
      <FlexWidget style={{ flexDirection: 'column' }}>
        <TextWidget text={title} maxLines={1} truncate="END" style={{ fontSize: 20, color: c.text, fontWeight: '800' }} />
        <TextWidget text={sub} maxLines={1} truncate="END" style={{ fontSize: 12.5, color: c.sub }} />
      </FlexWidget>
      {d && (
        <FlexWidget style={{ flexDirection: 'row', flexGap: 5 }}>
          {d.days.map((s, i) => (
            <FlexWidget
              key={i}
              style={{
                width: 16,
                height: 16,
                borderRadius: 8,
                backgroundColor: s === 'done' ? DONE : s === 'stretch' ? ('#86EFAC' as const) : s === 'planned' || s === 'moved' ? c.ghost : c.dot,
                borderWidth: i === d.todayIndex ? 2 : 0,
                borderColor: c.text,
              }}
            />
          ))}
        </FlexWidget>
      )}
      <FlexWidget style={{ flexDirection: 'row', flexGap: 8, width: 'match_parent' }}>
        <FlexWidget
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'replog://train' }}
          accessibilityLabel="Start training"
          style={{ flex: 1, backgroundColor: c.btn, borderRadius: 14, paddingVertical: 8, alignItems: 'center' }}
        >
          <TextWidget text={fresh && d.trainedToday ? '✓ Done today' : '▶  Train'} style={{ fontSize: 14, color: c.btnText, fontWeight: '800' }} />
        </FlexWidget>
        <FlexWidget
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'replog://stretch' }}
          accessibilityLabel="Two-minute stretch"
          style={{ flex: 1, backgroundColor: c.ghost, borderRadius: 14, paddingVertical: 8, alignItems: 'center' }}
        >
          <TextWidget text="🧘 Stretch" style={{ fontSize: 14, color: c.text, fontWeight: '700' }} />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}
