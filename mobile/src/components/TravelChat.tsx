import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useAppData } from '../context/AppDataContext';
import { AiChatResponse, ChatHistoryEntry, sendAiChat } from '../services/aiApi';
import { ApiError } from '../services/api';
import { Place } from '../types';
import { formatCurrency } from '../utils/format';

type Message = { id: number; role: 'user'; text: string } | { id: number; role: 'assistant'; data: AiChatResponse };
interface Props { launcherVisible: boolean; onOpenPlace: (place: Place) => void; onOpenItinerary: () => void }

export function TravelChat({ launcherVisible, onOpenPlace, onOpenItinerary }: Props) {
  const { theme } = useTheme();
  const { lang, isVietnamese: vi, toggleLanguage } = useLanguage();
  const { plan, addPlaceToDay } = useAppData();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'network' | 'busy' | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [dayIndex, setDayIndex] = useState(0);
  const lock = useRef(false);
  const nextId = useRef(0);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const targetDay = Math.min(dayIndex, Math.max(0, (plan?.days.length ?? 1) - 1));
  const tr = (vn: string, en: string) => vi ? vn : en;

  const send = useCallback(async (text: string, retry = false) => {
    const message = text.trim();
    if (!message || lock.current) return;
    lock.current = true;
    setBusy(true); setError(null); setPending(message); setDraft('');
    const context = retry ? messages.slice(0, -1) : messages;
    const history: ChatHistoryEntry[] = context.filter(m => m.role === 'user' || m.data.source === 'gemini').slice(-12).map(m => ({
      role: m.role, content: m.role === 'user' ? m.text : m.data.reply[lang],
    }));
    if (!retry) setMessages(prev => [...prev, { id: nextId.current++, role: 'user', text: message }].slice(-40) as Message[]);
    try {
      const data = await sendAiChat(message, history, lang);
      if (data.source === 'unavailable') { setError('busy'); return; }
      setMessages(prev => [...prev, { id: nextId.current++, role: 'assistant', data }].slice(-40) as Message[]);
      setPending(null);
    } catch (e) { setError(e instanceof ApiError && e.status === 429 ? 'busy' : 'network'); }
    finally { lock.current = false; setBusy(false); }
  }, [lang, messages]);

  const prompts = vi
    ? ['Ăn gì ở Đà Nẵng dưới 100.000đ?', 'Trời mưa nên đi đâu?', 'Gợi ý một buổi tối ở Hội An']
    : ['Where to eat in Da Nang under 100,000 VND?', 'Where should I go when it rains?', 'Suggest an evening in Hoi An'];

  return <>
    {launcherVisible && <TouchableOpacity accessibilityRole="button" accessibilityLabel={tr('Mở trợ lý du lịch Vivu AI', 'Open Vivu AI travel assistant')} onPress={() => setOpen(true)} style={[styles.launcher, { backgroundColor: theme.primary }]}>
      <Ionicons name="chatbubbles" size={23} color="#fff" /><Text style={styles.whiteBold}>Vivu AI</Text>
    </TouchableOpacity>}
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
      <SafeAreaView style={styles.backdrop}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.keyboard}>
          <View style={[styles.panel, { backgroundColor: theme.bg }]}>
            <View style={[styles.header, { backgroundColor: theme.primary }]}>
              <Ionicons name="sparkles" size={25} color="#fff" />
              <View style={styles.grow}><Text style={styles.title}>Vivu AI</Text><Text style={styles.subtitle}>{tr('Người bạn đồng hành miền Trung', 'Your Central Vietnam companion')}</Text></View>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={tr('Đổi ngôn ngữ', 'Switch language')} style={styles.iconButton} onPress={toggleLanguage}><Text style={styles.whiteBold}>{lang.toUpperCase()}</Text></TouchableOpacity>
              <TouchableOpacity disabled={busy} accessibilityRole="button" accessibilityLabel={tr('Xóa cuộc trò chuyện', 'Clear conversation')} style={styles.iconButton} onPress={() => { setMessages([]); setPending(null); setError(null); }}><Ionicons name="trash-outline" size={19} color={busy ? '#9CA3AF' : '#fff'} /></TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={tr('Đóng chat', 'Close chat')} style={styles.iconButton} onPress={() => setOpen(false)}><Ionicons name="close" size={24} color="#fff" /></TouchableOpacity>
            </View>
            <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.conversation} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
              <View style={[styles.bubble, { backgroundColor: theme.card }]}>
                <Text style={[styles.greeting, { color: theme.text }]}>{tr('Xin chào, mình là Vivu 👋', 'Hi, I’m Vivu 👋')}</Text>
                <Text style={[styles.body, { color: theme.textMuted }]}>{tr('Bạn muốn ăn ngon, khám phá hay tìm chỗ trú mưa? Mình gợi ý từ địa điểm có trong ứng dụng.', 'Looking for local food, sights or a rainy-day stop? I suggest places from the app’s catalog.')}</Text>
              </View>
              {/* send reads the request lock only when pressed, never during this render. */}
              {/* eslint-disable-next-line react-hooks/refs */}
              {messages.length === 0 && prompts.map(prompt => <TouchableOpacity key={prompt} accessibilityRole="button" style={[styles.prompt, { borderColor: theme.border, backgroundColor: theme.card }]} onPress={() => void send(prompt)} disabled={busy}><Text style={{ color: theme.primary }}>{prompt} →</Text></TouchableOpacity>)}
              {messages.map(m => <View key={m.id} style={[styles.bubble, m.role === 'user' ? styles.userBubble : null, { backgroundColor: m.role === 'user' ? theme.primary : theme.card }]}>
                <Text selectable style={[styles.body, { color: m.role === 'user' ? '#fff' : theme.text }]}>{m.role === 'user' ? m.text : m.data.reply[lang]}</Text>
                {m.role === 'assistant' && <>
                  <Text style={[styles.meta, { color: theme.textMuted }]}>{m.data.weather ? tr('Có tham khảo thời tiết hiện tại', 'Current weather considered') : tr('Chưa có thời tiết trực tiếp', 'Live weather unavailable')}</Text>
                  {m.data.weather?.locations.map(location => <Text key={location.area} style={[styles.meta, { color: theme.textMuted }]}>
                    {location.area === 'danang' ? 'Đà Nẵng' : 'Hội An'} · {Math.round(location.temperatureC)}°C · {tr('Lượng mưa', 'Precipitation')} {location.precipitationMm} mm · {location.time.replace('T', ' ')} (UTC+7)
                  </Text>)}
                  {m.data.places.map(place => {
                    const added = plan?.days[targetDay]?.items.some(item => item.place_id === place.id);
                    return <View key={place.id} style={[styles.place, { borderColor: theme.border }]}>
                      <View style={styles.row}>
                        {!!place.image && <Image source={{ uri: place.image }} style={styles.photo} />}
                        <View style={styles.grow}><Text style={[styles.placeName, { color: theme.text }]}>{place.name}</Text><Text style={[styles.meta, { color: theme.textMuted }]}>{place.area === 'danang' ? 'Đà Nẵng' : 'Hội An'} · {formatCurrency(place.avg_cost)}</Text><Text style={[styles.meta, { color: theme.textMuted }]}>{place.open_hours}</Text></View>
                      </View>
                      <View style={styles.actions}>
                        <TouchableOpacity accessibilityRole="button" style={[styles.action, { backgroundColor: theme.blueLight }]} onPress={() => { setOpen(false); onOpenPlace(place); }}><Text style={{ color: theme.primary, fontWeight: '600' }}>{tr('Xem chi tiết', 'Details')}</Text></TouchableOpacity>
                        <TouchableOpacity accessibilityRole="button" disabled={added} style={[styles.action, { backgroundColor: added ? theme.emeraldLight : theme.primary }]} onPress={() => addPlaceToDay(targetDay, place)}><Text style={{ color: added ? theme.emerald : '#fff', fontWeight: '600' }}>{added ? tr('✓ Đã thêm', '✓ Added') : tr('+ Thêm vào lịch', '+ Add to plan')}</Text></TouchableOpacity>
                      </View>
                    </View>;
                  })}
                </>}
              </View>)}
              {busy && <View style={styles.row}><ActivityIndicator color={theme.primary} /><Text style={{ color: theme.textMuted }}>{tr('Vivu đang tìm gợi ý cho bạn…', 'Vivu is finding ideas for you…')}</Text></View>}
              {!!error && <View accessibilityLiveRegion="polite" style={[styles.bubble, { backgroundColor: theme.roseLight }]}><Text style={{ color: theme.rose }}>{error === 'busy' ? tr('Vivu AI đang bận hoặc chưa sẵn sàng. Bạn thử lại sau nhé.', 'Vivu AI is busy or unavailable. Please try again shortly.') : tr('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.', 'Could not connect. Check your connection and retry.')}</Text><TouchableOpacity accessibilityRole="button" style={styles.prompt} onPress={() => pending && void send(pending, true)}><Text style={{ color: theme.primary }}>{tr('Thử lại', 'Retry')} ↻</Text></TouchableOpacity></View>}
            </ScrollView>
            <View style={[styles.footer, { borderColor: theme.border, backgroundColor: theme.card }]}>
              <View style={styles.row}>
                <Text style={[styles.meta, { color: theme.textMuted }]}>{tr('Thêm vào:', 'Add to:')}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
                  {(plan?.days ?? [{ day: 1 }]).map((day, i) => <TouchableOpacity key={day.day} accessibilityRole="button" accessibilityState={{ selected: targetDay === i }} style={[styles.day, { backgroundColor: targetDay === i ? theme.blueLight : theme.bg }]} onPress={() => setDayIndex(i)}><Text style={{ color: targetDay === i ? theme.primary : theme.textMuted }}>{tr('Ngày', 'Day')} {day.day}</Text></TouchableOpacity>)}
                </ScrollView>
                {!!plan && <TouchableOpacity accessibilityRole="button" onPress={() => { setOpen(false); onOpenItinerary(); }}><Text style={{ color: theme.primary }}>{tr('Xem lịch', 'View plan')} →</Text></TouchableOpacity>}
              </View>
              <View style={[styles.composer, { backgroundColor: theme.inputBg, borderColor: theme.border }]}>
                <TextInput accessibilityLabel={tr('Tin nhắn cho Vivu AI', 'Message Vivu AI')} value={draft} onChangeText={setDraft} placeholder={tr('Hỏi Vivu về chuyến đi của bạn…', 'Ask Vivu about your trip…')} placeholderTextColor={theme.textSub} maxLength={2000} multiline editable={!busy && !error} style={[styles.input, { color: theme.text }]} />
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={tr('Gửi tin nhắn', 'Send message')} disabled={busy || !draft.trim() || !!error} onPress={() => void send(draft)} style={[styles.send, { backgroundColor: theme.primary, opacity: busy || !draft.trim() || error ? 0.4 : 1 }]}><Ionicons name="arrow-up" size={22} color="#fff" /></TouchableOpacity>
              </View>
              {!!error && <TouchableOpacity accessibilityRole="button" onPress={() => { setMessages(prev => prev.slice(0, -1)); setDraft(pending ?? ''); setPending(null); setError(null); }}><Text style={[styles.meta, { color: theme.primary }]}>{tr('Sửa câu hỏi', 'Edit question')}</Text></TouchableOpacity>}
              <TouchableOpacity accessibilityRole="link" onPress={() => void Linking.openURL('https://open-meteo.com/')}><Text style={[styles.disclaimer, { color: theme.textSub }]}>{tr('AI có thể nhầm. Giá tham khảo · Thời tiết: Open-Meteo', 'AI can make mistakes. Estimated prices · Weather: Open-Meteo')}</Text></TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  launcher: { position: 'absolute', right: 18, bottom: 88, borderRadius: 28, paddingHorizontal: 18, height: 52, flexDirection: 'row', alignItems: 'center', gap: 8, elevation: 6, boxShadow: '0 5px 18px rgba(37,99,235,0.28)' },
  whiteBold: { color: '#fff', fontWeight: '700', fontSize: 13 },
  backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.45)', alignItems: 'center' },
  keyboard: { flex: 1, width: '100%', maxWidth: 520, justifyContent: 'flex-end' },
  panel: { height: '94%', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 8 },
  grow: { flex: 1 }, title: { color: '#fff', fontSize: 20, fontWeight: '800' }, subtitle: { color: '#DBEAFE', fontSize: 11, marginTop: 3 },
  iconButton: { minWidth: 36, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  conversation: { padding: 16, gap: 12, paddingBottom: 24 },
  bubble: { padding: 14, borderRadius: 18, alignSelf: 'stretch' }, userBubble: { alignSelf: 'flex-end', maxWidth: '88%', borderBottomRightRadius: 4 },
  greeting: { fontWeight: '800', fontSize: 17, marginBottom: 8 }, body: { fontSize: 14, lineHeight: 22 },
  prompt: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 12 },
  meta: { fontSize: 11, marginTop: 4, lineHeight: 16 },
  place: { borderWidth: 1, padding: 10, borderRadius: 14, marginTop: 12 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' }, photo: { width: 54, height: 60, borderRadius: 9 }, placeName: { fontWeight: '700', fontSize: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }, action: { paddingVertical: 11, paddingHorizontal: 12, borderRadius: 10, flexGrow: 1, alignItems: 'center' },
  footer: { padding: 12, gap: 10, borderTopWidth: 1 }, day: { padding: 9, borderRadius: 9 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', borderWidth: 1, borderRadius: 18, padding: 6 }, input: { flex: 1, minHeight: 40, maxHeight: 100, padding: 9, fontSize: 14 },
  send: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }, disclaimer: { fontSize: 10, textAlign: 'center' },
});
