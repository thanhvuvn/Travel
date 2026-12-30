import type { Inbox } from '../services/admin';
import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AdminStatsPayload, communityApi } from '../services/communityApi';
import { useTheme } from '../context/ThemeContext';
import { PulseView } from './AnimatedUI';
import { ActivityTimeline } from './AdminTools';
import { PulseReportChart } from './PulseReportChart';

export type Queue = 'reviews' | 'suggestions' | 'reports';

function Count({ value }: { value: number }) {
  const { theme } = useTheme();
  const [number, setNumber] = useState(0);
  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setInterval>;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => true).then(reduce => {
      if (!mounted) return;
      if (reduce || !value) return setNumber(value);
      const start = Date.now();
      timer = setInterval(() => {
        const progress = Math.min(1, (Date.now() - start) / 500);
        setNumber(Math.round(value * progress));
        if (progress === 1) clearInterval(timer);
      }, 32);
    });
    return () => { mounted = false; clearInterval(timer); };
  }, [value]);
  return <Text style={[styles.number, { color: theme.text }]}>{number.toLocaleString('vi-VN')}</Text>;
}

export function AdminOverview({ openQueue, inbox }: { inbox?: Inbox; openQueue: (queue: Queue) => void }) {
  const { theme } = useTheme();
  const [stats, setStats] = useState<AdminStatsPayload>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    communityApi.getAdminStats().then(({ data, message }) => {
      if (!active) return;
      if (data?.dailyCalls?.length === 30 && data.previousWeek?.length === 7 && data.weeklyCalls?.length === 7) { setStats(data); setError(''); }
      else setError(message || 'Chưa nhận đủ dữ liệu thống kê.');
    });
    return () => { active = false; };
  }, [retry, inbox]);
  const card = [styles.card, { backgroundColor: theme.surface, borderColor: theme.border }];
  if (error) return <TouchableOpacity style={card} onPress={() => { setError(''); setRetry(r => r + 1); }}>
    <Text style={{ color: theme.primaryLight }}>{error} Nhấn để thử lại.</Text>
  </TouchableOpacity>;
  if (!stats) return <PulseView style={{ gap: 14 }}>
    {[90, 110, 300].map(height => <View key={height} style={{ height, backgroundColor: theme.border, borderRadius: 18 }} />)}
  </PulseView>;
  const { aiStats, moderation, hotPlaces } = stats;
  const max = Math.max(1, ...hotPlaces.map(p => p.review_count));
  const metrics = [
    ['location-outline', 'Địa điểm', stats.places.total],
    ['people-outline', 'Tài khoản', stats.users.total],
    ['sparkles-outline', 'Lượt gọi AI', aiStats.total_calls],
    ['layers-outline', 'Token ước tính', aiStats.prompt_tokens_est],
  ] as const;
  const queues = [
    ['reviews', 'Đánh giá', inbox?.reviews ?? moderation.pendingReviews],
    ['suggestions', 'Đề xuất', inbox?.suggestions ?? moderation.pendingSuggestions],
    ['reports', 'Báo cáo', inbox?.reports ?? moderation.openReports],
  ] as const;
  return <View style={{ gap: 14 }}>
    <View style={styles.row}>
      {metrics.map(([icon, label, value]) => <View key={label} style={[...card, styles.tile]}>
        <Ionicons name={icon} size={21} color={theme.primaryLight} />
        <Text style={{ color: theme.textMuted, fontSize: 12 }}>{label}</Text>
        <Count value={value} />
      </View>)}
    </View>
    <View style={card}>
      <Text style={[styles.title, { color: theme.text }]}>Chờ xử lý · {inbox ? inbox.reviews + inbox.suggestions + inbox.reports : moderation.total}</Text>
      <View style={styles.row}>
        {queues.map(([key, label, count]) => <TouchableOpacity key={key} accessibilityRole="button"
          onPress={() => openQueue(key)} style={[styles.queue, { backgroundColor: theme.blueLight }]}>
          <Text style={{ color: theme.primaryLight, fontWeight: '700', fontSize: 13 }}>{label} · {count}</Text>
          <Ionicons name="arrow-forward" color={theme.primaryLight} size={16} />
        </TouchableOpacity>)}
      </View>
    </View>
    <PulseReportChart stats={stats} />
    <ActivityTimeline />
    <Text style={{ color: theme.textMuted, fontSize: 13 }}>
      {aiStats.total_calls ? 'Toàn thời gian · ' + aiStats.success_rate + '% thành công · Trung bình ' + aiStats.avg_time_sec + ' giây/lượt' : 'Chưa ghi nhận lượt gọi AI.'}
    </Text>
    <View style={card}>
      <Text style={[styles.title, { color: theme.text }]}>5 địa điểm có nhiều đánh giá nhất</Text>
      {hotPlaces.map((p, i) => <View key={p.id} style={{ gap: 6 }}>
        <View style={styles.row}>
          <Text style={{ flex: 1, color: theme.text, fontWeight: '600' }}>{i + 1}. {p.name}</Text>
          <Text style={{ color: theme.textMuted }}>{p.review_count.toLocaleString('vi-VN')}</Text>
        </View>
        <View style={{ borderRadius: 4, backgroundColor: theme.border }}>
          <View style={{ height: 6, borderRadius: 4, width: `${100 * p.review_count / max}%`, backgroundColor: p.area === 'danang' ? theme.primary : theme.amber }} />
        </View>
      </View>)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { padding: 16, gap: 12, borderRadius: 18, borderWidth: 1 },
  tile: { flexGrow: 1, flexBasis: 130, gap: 5, padding: 12 },
  number: { fontSize: 21, fontWeight: '800' },
  title: { fontSize: 16, fontWeight: '800' },
  queue: { flexGrow: 1, padding: 12, borderRadius: 12, flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'center' },
});
