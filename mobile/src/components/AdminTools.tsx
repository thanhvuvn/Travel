import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { apiRequest } from '../services/api';
import type { Activity, Inbox } from '../services/admin';
import { buildMapHtml, MapPoint } from '../utils/mapHtml';
import { FadeInView } from './AnimatedUI';
import MapSurface from './MapSurface';

export function AdminEmpty({ title, search }: { title: string; search?: boolean }) {
  const { theme } = useTheme();
  return <View style={{ alignItems: 'center', padding: 24, gap: 8 }}>
    <View style={{ backgroundColor: theme.blueLight, borderRadius: 28, padding: 12 }}>
      <Ionicons name={search ? 'search-outline' : 'checkmark-circle-outline'} color={theme.primaryLight} size={26} />
    </View>
    <Text style={{ textAlign: 'center', fontWeight: '700', color: theme.text }}>{title}</Text>
    {search && <Text style={{ textAlign: 'center', color: theme.textMuted }}>Thử đổi từ khóa hoặc bỏ bớt bộ lọc.</Text>}
  </View>;
}

export type Dialog = { title: string; message: string; label: string; reason?: boolean; destructive?: boolean; accept: (reason: string) => void };
export function AdminDialog({ dialog, close }: { dialog: Dialog; close: () => void }) {
  const { theme } = useTheme();
  const [reason, setReason] = useState('');
  const disabled = dialog.reason && !reason.trim();
  return <Modal transparent animationType="fade" onRequestClose={close}>
    <View style={styles.overlay}>
      <FadeInView duration={160} slideOffset={8} style={[styles.panel, { backgroundColor: theme.surface, maxWidth: 420 }]}>
        <Text style={[styles.title, { color: theme.text }]}>{dialog.title}</Text>
        <Text numberOfLines={4} style={{ color: theme.textMuted, lineHeight: 21 }}>{dialog.message}</Text>
        {dialog.reason && <TextInput autoFocus multiline maxLength={500} placeholder="Lý do từ chối (bắt buộc)"
          placeholderTextColor={theme.textSub} style={{ padding: 12, minHeight: 90, color: theme.text, backgroundColor: theme.bg, borderRadius: 12 }}
          value={reason} onChangeText={setReason} />}
        <View style={styles.actions}>
          <TouchableOpacity onPress={close} style={styles.action}><Text style={{ color: theme.text }}>Hủy</Text></TouchableOpacity>
          <TouchableOpacity disabled={disabled} style={[styles.action, { opacity: disabled ? 0.45 : 1, backgroundColor: dialog.destructive ? '#B91C42' : theme.primary }]}
            onPress={() => { close(); dialog.accept(reason.trim()); }}>
            <Text style={{ color: 'white', fontWeight: '700' }}>{dialog.label}</Text>
          </TouchableOpacity>
        </View>
      </FadeInView>
    </View>
  </Modal>;
}

export function AdminMap({ initial, pick }: { initial?: [number, number]; pick?: (lat: string, lng: string) => void }) {
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);
  const [html, setHtml] = useState('');
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState('');
  const show = async () => {
    setError('');
    setChosen('');
    setHtml('');
    setOpen(true);
    if (initial) {
      const [lat, lng] = initial;
      setHtml(buildMapHtml([{ lat, lng, name: 'Vị trí hiện tại', open_hours: '', is_active: true }], false, true, 'pick'));
      return;
    }
    try { setHtml(buildMapHtml(await apiRequest<MapPoint[]>('/admin/map'), false, true, 'admin')); }
    catch { setError('Không thể tải bản đồ. Vui lòng thử lại.'); }
  };
  const receive = (text: string) => {
    try {
      const { type, lat, lng } = JSON.parse(text);
      if (type !== 'vivu-pick' || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
      pick?.(lat.toFixed(6), lng.toFixed(6));
      setChosen(lat.toFixed(6) + ', ' + lng.toFixed(6));
    } catch { /* Ignore other WebView messages. */ }
  };
  const button = <TouchableOpacity onPress={() => open ? setOpen(false) : void show()} style={[styles.mapButton, { backgroundColor: theme.blueLight }]}>
    <Ionicons name="map-outline" color={theme.primaryLight} size={18} />
    <Text style={{ color: theme.primaryLight, fontWeight: '700' }}>{open ? 'Đóng bản đồ' : pick ? 'Chọn tọa độ trên bản đồ' : 'Bản đồ địa điểm'}</Text>
  </TouchableOpacity>;
  const body = <View style={pick ? { height: 300 } : { flex: 1 }}>
    {error ? <Text style={{ color: theme.rose }}>{error}</Text> : html ? <MapSurface html={html} onMessage={pick ? receive : undefined} /> : <ActivityIndicator />}
  </View>;
  if (pick) return <>{button}{open && <><Text style={{ color: theme.textMuted }}>{chosen || 'Chạm bản đồ để cập nhật vĩ độ và kinh độ.'}</Text>{body}</>}</>;
  return <>{button}{open && <Modal transparent animationType="fade" onRequestClose={() => setOpen(false)}>
    <View style={styles.overlay}><View style={[styles.panel, { backgroundColor: theme.surface, height: '90%' }]}>
      <View style={styles.actions}>
        <Text style={{ flex: 1, color: theme.text }}>🔵 Đang hiển thị　🔴 Tạm ẩn</Text>{button}
      </View>{body}
    </View></View>
  </Modal>}</>;
}

export function ActivityTimeline() {
  const { theme } = useTheme();
  const [cursor,setCursor] = useState<string>();
  const [hasMore,setHasMore] = useState(false);
  const [entries, setEntries] = useState<Activity[]>([]);
  const [failure, setFailure] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    apiRequest<Activity[]>('/admin/activity' + (cursor ? '?before=' + cursor : '')).then(data => {
      if (active) {
        setEntries(prev=>cursor ? [...prev,...data] : data);
        setHasMore(data.length===30);
      }
    })
      .catch(() => { if (active) setFailure(true); });
    return () => { active = false; };
  }, [retry,cursor]);
  return <View style={[styles.panel, { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }]}>
    <Text style={[styles.title, { color: theme.text }]}>Hoạt động gần đây</Text>
    {failure ? <TouchableOpacity onPress={() => { setFailure(false); setRetry(retry + 1); }}><Text style={{ color: theme.rose }}>Không tải được nhật ký. Thử lại</Text></TouchableOpacity>
      : entries.length === 0 && <Text style={{ color: theme.textMuted }}>Chưa ghi nhận thao tác quản trị.</Text>}
    {entries.slice(0, expanded ? entries.length : 5).map(entry => <View key={entry.id} style={{ borderLeftWidth: 3, paddingLeft: 12, borderColor: theme.primaryLight, gap: 4 }}>
      <Text style={{ color: theme.text, fontWeight: '700' }}>{entry.actor_name} · {entry.action}</Text>
      <Text style={{ color: theme.textMuted }}>{entry.target_name}</Text>
      {!!entry.reason && <Text style={{ color: theme.text }}>Lý do: {entry.reason}</Text>}
      <Text style={{ color: theme.textSub, fontSize: 12 }}>{new Date(entry.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })} · {entry.target_id}</Text>
    </View>)}
    {expanded && hasMore && !failure && <TouchableOpacity onPress={()=>{setHasMore(false); setCursor(entries[entries.length-1].id);}}><Text style={{color:theme.primaryLight}}>Tải hoạt động cũ hơn</Text></TouchableOpacity>}
    {entries.length > 5 && <TouchableOpacity onPress={() => setExpanded(!expanded)}><Text style={{ color: theme.primaryLight }}>{expanded ? 'Thu gọn' : 'Xem thêm hoạt động'}</Text></TouchableOpacity>}
  </View>;
}

export function InboxMenu({ inbox, close, select, retry, failed }: { inbox: Inbox; close: () => void; select: (key: 'reviews' | 'suggestions' | 'reports') => void; retry: () => void; failed: boolean }) {
  const { theme } = useTheme();
  return <Modal transparent animationType="fade" onRequestClose={close}>
    <TouchableOpacity activeOpacity={1} onPress={close} style={[styles.overlay, { justifyContent: 'flex-start', alignItems: 'flex-end', paddingTop: 56 }]}>
      <FadeInView duration={180} slideOffset={-12} style={[styles.panel, { maxWidth: 360, backgroundColor: theme.surface }]}>
        <Text style={[styles.title, { color: theme.text }]}>Thông báo</Text>
        {failed && <TouchableOpacity onPress={retry}><Text style={{ color: theme.rose }}>Không tải được thông báo. Thử lại</Text></TouchableOpacity>}
        {inbox.latest && <Text style={{ color: theme.textMuted }}>Đề xuất mới nhất · {inbox.latest.name}</Text>}
        {(['suggestions','reviews','reports'] as const).map((key, i) => <TouchableOpacity key={key} style={[styles.mapButton, { backgroundColor: theme.blueLight }]} onPress={() => { close(); select(key); }}>
          <Text style={{ color: theme.primaryLight, flex: 1 }}>{['Đề xuất mới','Đánh giá chờ duyệt','Báo cáo đang mở'][i]} · {inbox[key]}</Text>
          <Ionicons name="arrow-forward" size={18} color={theme.primaryLight} />
        </TouchableOpacity>)}
      </FadeInView>
    </TouchableOpacity>
  </Modal>;
}

export function DropZone({ onFile }: { onFile: (file: File) => void }) {
  const { theme } = useTheme();
  const [hover, setHover] = useState(false);
  if (Platform.OS !== 'web') return null;
  return <div onDragOver={e => { e.preventDefault(); setHover(true); }} onDragLeave={() => setHover(false)}
    onDrop={e => { e.preventDefault(); setHover(false); const file = e.dataTransfer.files[0]; if (file) onFile(file); }}
    style={{ border: '1px dashed ' + theme.primaryLight, padding: 16, color: theme.primaryLight, font: '13px system-ui', textAlign: 'center', background: hover ? theme.blueLight : theme.bg, borderRadius: 12 }}>
    {hover ? 'Thả ảnh tại đây' : 'Kéo và thả ảnh vào đây'}
  </div>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#02061780', padding: 16 },
  panel: { padding: 18, width: '100%', maxWidth: 1100, gap: 14, borderRadius: 18 },
  title: { fontSize: 17, fontWeight: '800' },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  action: { paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12 },
  mapButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 12, gap: 6, borderRadius: 12 },
});
