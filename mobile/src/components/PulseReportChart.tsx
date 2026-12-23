import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AdminStatsPayload } from '../services/communityApi';
import { FadeInView } from './AnimatedUI';

const ranges = [
  ['weeklyCalls', '7 ngày'],
  ['previousWeek', '7 ngày trước'],
  ['dailyCalls', '30 ngày'],
] as const;

export function PulseReportChart({ stats }: { stats: AdminStatsPayload }) {
  const [range, setRange] = useState<typeof ranges[number][0]>('weeklyCalls');
  const [selected, setSelected] = useState<number | null>(null);
  const chart = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (mounted) setReduceMotion(value);
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);
  const days = stats[range];
  const max = Math.max(1, ...days.map(day => day.v));
  const total = days.reduce((sum, day) => sum + day.v, 0);
  const previous = stats.previousWeek.reduce((sum, day) => sum + day.v, 0);
  const successes = days.reduce((sum, day) => sum + day.successes, 0);
  const tokens = days.reduce((sum, day) => sum + day.tokens, 0);
  const seconds = days.reduce((sum, day) => sum + day.ms, 0) / 1000;
  const change = previous ? (total - previous) * 100 / previous : null;
  const index = selected ?? days.length - 1;
  const date = (value: string) => value.split('-').reverse().slice(0, 2).join('/');
  return (
    <View style={styles.chart}>
      <View style={styles.row}>
        <Text style={styles.title}>Lượt gọi AI</Text>
        <Text style={styles.muted}>{date(days[0].date)} – {date(days[days.length - 1].date)}</Text>
      </View>
      <View style={[styles.row, { justifyContent: 'flex-start' }]}>
        {ranges.map(([key, label]) => (
          <TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{ selected: key === range }}
            onPress={() => { setRange(key); setSelected(null); }}
            style={[styles.pill, key === range && { backgroundColor: '#B8F5DC' }]}>
            <Text style={{ color: key === range ? '#10382F' : '#DBEAFE', fontWeight: '700', fontSize: 12 }}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {range === 'weeklyCalls' && <Text style={styles.value}>
        {change === null ? '7 ngày trước chưa có lượt gọi' : (change >= 0 ? '+' : '') + change.toFixed(1) + '% so với 7 ngày trước'}
      </Text>}
      <ScrollView horizontal key={range} ref={chart} contentContainerStyle={{ flexGrow: 1 }}
        onContentSizeChange={() => { if (selected === null) chart.current?.scrollToEnd({ animated: false }); }}
        showsHorizontalScrollIndicator={days.length > 7}>
        {days.map((day, i) => (
          <TouchableOpacity key={day.date} accessibilityRole="button" accessibilityState={{ selected: index === i }}
            accessibilityLabel={date(day.date) + ', ' + day.v + ' lượt gọi'} onPress={() => setSelected(i)}
            style={[styles.column, days.length > 7 && { minWidth: 32 }]}>
            <FadeInView duration={reduceMotion ? 0 : 250} delay={reduceMotion ? 0 : Math.min(i, 8) * 24} slideOffset={reduceMotion ? 0 : 10} style={styles.barWrap}>
              <Text style={styles.value}>{day.v}</Text>
              <View style={[styles.bar, { height: day.v ? Math.max(4, day.v / max * 96) : 2,
                backgroundColor: i === index ? '#B8F5DC' : '#6597FC' }]} />
            </FadeInView>
            <Text style={styles.muted}>{days.length > 7 ? day.date.slice(-2) : day.d}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <View style={styles.row}>
        {([['Thành công', total ? (successes * 100 / total).toFixed(1) + '%' : '—', days.map(day => day.v ? day.successes / day.v : 0)],
          ['Phản hồi TB', total ? (seconds / total).toFixed(2) + ' s' : '—', days.map(day => day.v ? day.ms / day.v : 0)],
          ['Token ước tính', tokens.toLocaleString('vi-VN'), days.map(day => day.tokens)]] as const).map(([name, value, series]) => (
          <View key={name} style={{ flexGrow: 1, flexBasis: 110, backgroundColor: '#1C3859', borderRadius: 12, padding: 10, gap: 6 }}>
            <Text style={styles.muted}>{name}</Text>
            <Text style={styles.title}>{value}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 24 }}>
              {series.map((v, i) => <View key={i} style={{ flex: 1, borderRadius: 3, height: Math.max(2, 24 * v / Math.max(...series, 0.001)), backgroundColor: '#85D5C1' }} />)}
            </View>
          </View>
        ))}
      </View>
      <View style={styles.row} accessibilityLiveRegion="polite">
        <Text style={styles.muted}>{date(days[index].date)} · {days[index].v} lượt</Text>
        <Text style={styles.value}>Tổng {total.toLocaleString('vi-VN')} lượt</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { backgroundColor: '#102542', borderRadius: 20, padding: 16, gap: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, alignItems: 'center', justifyContent: 'space-between' },
  title: { fontWeight: '800', color: 'white', fontSize: 17 },
  muted: { fontSize: 12, color: '#C1D5EE' },
  value: { fontSize: 12, color: 'white', fontWeight: '700' },
  pill: { backgroundColor: '#233D60', paddingHorizontal: 8, paddingVertical: 10, borderRadius: 10 },
  column: { flex: 1, alignItems: 'center', gap: 6, paddingBottom: 8 },
  barWrap: { height: 128, width: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  bar: { width: '60%', maxWidth: 42, borderRadius: 8 },
});
