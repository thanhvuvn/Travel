import { FadeInView } from './AnimatedUI';
import React, { useState } from 'react';
import { Animated, PanResponder, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TIME_SLOTS, useAppData } from '../context/AppDataContext';
import { usePlaces } from '../context/PlacesContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { sendAiChat } from '../services/aiApi';
import { ItineraryItem, Place } from '../types';
import { formatShortMoney } from '../utils/format';
import { Chips, useLocalList } from './DiscoverTools';

export function TripTools({ dayIndex, navigate }: { dayIndex: number; navigate: (item: ItineraryItem) => void }) {
  const { plan, savedItineraryId, weatherCondition, liveWeather, syncState, retrySync } = useAppData();
  const { theme } = useTheme();
  const { isVietnamese: vi } = useLanguage();
  const [mode, setMode] = useState('');
  const id = savedItineraryId || plan?.params.startDate + '.' + plan?.days[0]?.items[0]?.id;
  const packed = useLocalList('pack.' + id);
  const visits = useLocalList('visited');
  const done = useLocalList('done.' + id);
  if (!plan) return null;
  const day = plan.days[dayIndex];
  const current = day.items.find(i => !done.list.includes(day.day + '.' + i.place_id));
  const weather = liveWeather?.[day.area];
  const rain = (weather?.condition ?? plan.params.weatherPreference ?? weatherCondition) === 'rainy';
  const items = [vi ? 'Giấy tờ' : 'ID', vi ? 'Sạc pin' : 'Charger', (vi ? 'Quần áo · ' : 'Clothes · ') + plan.params.days,
    rain ? vi ? 'Áo mưa' : 'Raincoat' : vi ? 'Kem chống nắng' : 'Sunscreen', ...(plan.params.days > 1 ? [vi ? 'Đồ vệ sinh' : 'Toiletries'] : [])];
  const travel = vi ? 'Đang đi' : 'Travel mode';
  const pack = vi ? 'Hành lý' : 'Packing';
  const date = plan.params.startDate && new Date(Date.parse(plan.params.startDate) + dayIndex*86400000).toISOString().slice(0,10).split('-').reverse().join('/');
  const status = syncState === 'storage' ? vi ? 'Không lưu được trên máy' : 'Device storage failed' :
    syncState === 'offline' ? vi ? 'Chưa đồng bộ · Thử lại' : 'Offline · Retry' :
    syncState === 'pending' ? vi ? 'Đang đồng bộ…' : 'Syncing…' : vi ? 'Đã lưu' : 'Saved';
  return <View style={{ marginBottom: 10, gap: 5 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
      <Text style={{ color: theme.textMuted, fontWeight: '600' }}>{date}</Text>
      {savedItineraryId && <TouchableOpacity onPress={retrySync}><Text style={{ color: syncState === 'ok' ? theme.emerald : theme.secondary }}>{status}</Text></TouchableOpacity>}
    </View>
    <Chips choices={[travel,pack]} active={[mode]} pick={v => setMode(v === mode ? '' : v)} />
    {mode === pack && <View style={{ backgroundColor: theme.surface, borderRadius: 14, padding: 10 }}>
      {items.map((label,i) => <TouchableOpacity key={label} onPress={() => packed.toggle(i === 3 ? (rain ? 'rain' : 'sun') : String(i))} style={{ flexDirection: 'row', gap: 10, padding: 8 }}>
        <Ionicons name={packed.list.includes(i === 3 ? (rain ? 'rain' : 'sun') : String(i)) ? 'checkbox' : 'square-outline'} color={theme.primaryLight} size={18}/>
        <Text style={{ color: theme.text }}>{label}</Text></TouchableOpacity>)}
    </View>}
    {mode === travel && <View style={{ backgroundColor: theme.blueLight, borderRadius: 14, padding: 14, gap: 8 }}>
      {weather && <Text style={{ color: theme.textMuted }}>{vi ? 'Hiện tại' : 'Currently'} · {weather.temp}°C · {vi ? weather.label : weather.labelEn}</Text>}
      {current ? <>
        <Text style={{ color: theme.text, fontWeight: '800', fontSize: 16 }}>{current.time} · {current.place?.name}</Text>
        <Text style={{ color: theme.textMuted }}>{formatShortMoney(current.est_cost)} · {vi ? 'Dự kiến' : 'Estimated'}</Text>
        <Chips choices={vi ? ['Chỉ đường','Đã ghé'] : ['Directions','Visited']} pick={v => v === 'Chỉ đường' || v === 'Directions' ? navigate(current) : (() => { done.toggle(day.day + '.' + current.place_id); if (!visits.list.includes(current.place_id)) visits.toggle(current.place_id); })()} />
      </> : <FadeInView duration={240} slideOffset={7}><Text style={{ color: theme.emerald, fontWeight: '800' }}>{day.items.length ? vi ? '✓ Hoàn thành ngày này!' : '✓ Day complete!' : vi ? 'Chưa có điểm dừng' : 'No stops'}</Text></FadeInView>}
      {day.items.some(i => done.list.includes(day.day + '.' + i.place_id)) && <TouchableOpacity onPress={() => done.save(done.list.filter(x => !x.startsWith(day.day + '.')))}>
        <Text style={{ color: theme.primaryLight }}>{vi ? 'Đặt lại tiến độ ngày' : 'Reset day'}</Text></TouchableOpacity>}
    </View>}
  </View>;
}

export function StopEditor({ dayIndex, index }: { dayIndex: number; index: number }) {
  const { plan, editDays, weatherCondition } = useAppData();
  const { places } = usePlaces();
  const { theme } = useTheme();
  const { isVietnamese: vi } = useLanguage();
  const [expanded,setExpanded] = useState(false);
  const [input,setInput] = useState('');
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [ids,setIds] = useState<string[]>([]);
  const [offset] = useState(() => new Animated.Value(0));
  if (!plan) return null;
  const day = plan.days[dayIndex];
  const item = day.items[index];
  const rainy = /mưa|rain|trong nhà|indoor/i.test(input) || (plan.params.weatherPreference ?? weatherCondition) === 'rainy';
  const indoor = (p: Place) => p.weather_suitability === 'indoor' || p.weather_suitability === 'rainy';
  const options = !expanded ? [] : places.filter(p => p.is_active && p.area === day.area && !day.items.some(i => i.place_id === p.id))
    .sort((a,b) => Number(ids.includes(b.id))-Number(ids.includes(a.id)) || (rainy ? Number(indoor(b))-Number(indoor(a)) : 0) || Number(b.category === item.place?.category)-Number(a.category === item.place?.category) || b.rating-a.rating);
  const ask = async () => {
    setBusy(true);
    try {
      const result = await sendAiChat('Ngày ' + day.day + ', ' + item.time + ', ' + day.area + '. Đề xuất thay ' + item.place?.name + '. Tránh các điểm ' + day.items.map(i => i.place?.name).join(', ') + '. ' + input, [], vi ? 'vi' : 'en');
      setIds(result.places.map(p => p.id));
      setMessage(vi ? result.reply.vi : result.reply.en);
    } catch { setMessage(vi ? 'AI chưa kết nối. Chọn từ gợi ý bên dưới.' : 'AI offline. Choose a local alternative.'); }
    finally { setBusy(false); }
  };
  const replace = (p: Place) => {
    editDays(plan.days.map(d => d !== day ? d : { ...d, items: d.items.map(i => i !== item ? i :
      { ...i, place: p, place_id: p.id, note: p.description, est_cost: p.avg_cost * plan.params.people }) }));
    setExpanded(false); setIds([]); setMessage('');
  };
  const move = (target: number) => {
    editDays(plan.days.map((d,n) => n === dayIndex ? { ...d, items: d.items.filter(i => i !== item) } :
      n === target ? { ...d, items: [...d.items, { ...item, time: TIME_SLOTS[d.items.length] ?? '21:00 - 22:00' }] } : d));
  };
  const pan = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderMove: (_,g) => offset.setValue(g.dy),
    onPanResponderTerminate: () => offset.setValue(0),
    onPanResponderRelease: (_,g) => {
      offset.setValue(0);
      if (Math.abs(g.dy) < 32) return;
      const dest = Math.max(0,Math.min(day.items.length-1,index + Math.sign(g.dy)*Math.max(1,Math.round(Math.abs(g.dy)/210))));
      const items = [...day.items]; items.splice(index,1); items.splice(dest,0,item);
      editDays(plan.days.map(d => d === day ? { ...d, items: items.map((i,n) => ({ ...i,time:day.items[n].time })) } : d));
    }
  });
  return <View style={{ paddingHorizontal: 10 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      {day.items.length > 1 && <Animated.View {...pan.panHandlers} style={{ padding: 8, transform: [{translateY: offset}] }}>
        <Ionicons name="reorder-three-outline" size={20} color={theme.textMuted}/></Animated.View>}
      <TouchableOpacity onPress={() => setExpanded(!expanded)} style={{ flex: 1, paddingVertical: 9 }}>
        <Text style={{ color: theme.primaryLight, fontSize: 12, fontWeight: '700' }}>{expanded ? vi ? 'Thu gọn' : 'Close' : vi ? 'Đổi điểm với AI · Chuyển ngày' : 'AI alternative · Move day'}</Text>
      </TouchableOpacity>
    </View>
    {expanded && <View style={{ gap: 8, paddingBottom: 10 }}>
      <TextInput value={input} onChangeText={setInput} maxLength={300} placeholder={vi ? 'Trời mưa, đổi sang chỗ trong nhà…' : 'An indoor stop for a rainy day…'}
        placeholderTextColor={theme.textMuted} style={{ backgroundColor: theme.bg, color: theme.text, padding: 10, borderRadius: 10 }} />
      <TouchableOpacity onPress={ask} disabled={busy}><Text style={{ color: theme.primaryLight, fontWeight: '700' }}>{busy ? '…' : vi ? 'Hỏi AI' : 'Ask AI'}</Text></TouchableOpacity>
      {!!message && <Text style={{ color: theme.textMuted }}>{message}</Text>}
      {options.slice(0,3).map(p => <TouchableOpacity key={p.id} onPress={() => replace(p)} style={{ backgroundColor: theme.blueLight, padding: 10, borderRadius: 10 }}>
        <Text style={{ color: theme.text }}>{indoor(p) ? '☂ ' : ''}{p.name} · {formatShortMoney(p.avg_cost * plan.params.people)}</Text>
      </TouchableOpacity>)}
      {!options.length && <Text style={{color:theme.textMuted}}>{vi ? 'Chưa có điểm thay thế cùng khu vực.' : 'No alternatives in this area.'}</Text>}
      {plan.days.map((d,n) => n !== dayIndex && !d.items.some(i => i.place_id === item.place_id) && <TouchableOpacity key={n} onPress={() => move(n)}>
        <Text style={{color:theme.primaryLight, paddingVertical: 6}}>{vi ? 'Chuyển sang ngày ' : 'Move to day '}{d.day}</Text></TouchableOpacity>)}
    </View>}
  </View>;
}
