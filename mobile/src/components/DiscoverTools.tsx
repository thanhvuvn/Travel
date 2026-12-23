import { useCommunity } from '../context/CommunityContext';
import React, { useEffect, useState } from 'react';
import { Animated, PanResponder, ScrollView, Text, TouchableOpacity } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useAppData } from '../context/AppDataContext';
import { Place } from '../types';

export function useLocalList(name: string) {
  const { user, offlineOwner } = useAuth();
  const community = useCommunity();
  const synced = !!(user?.role === 'user' || offlineOwner) && (name==='folders' || name==='visited' || name.startsWith('folder.') && name.length>7);
  const key = 'vivu.local.' + (user?.id ?? offlineOwner ?? 'guest') + '.' + name;
  const [data, setData] = useState<{key:string; list:string[]}>();
  useEffect(() => {
    if (synced) return;
    let active = true;
    AsyncStorage.getItem(key).then(raw => {
      const values = JSON.parse(raw || '[]');
      if (active && Array.isArray(values)) setData({ key, list: values.filter(x => typeof x === 'string') });
    }).catch(() => {});
    return () => { active = false; };
  }, [key,synced]);
  const list = synced ? community.lists[name] ?? [] : data?.key === key ? data.list : [];
  const save = (next: string[]) => {
    if (synced) return community.save(name,next);
    setData({ key, list: next });
    void AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
  };
  const toggle = (id:string) => save(list.includes(id) ? list.filter(x => x !== id) : [id, ...list]);
  return { list, save, toggle };
}

export function Chips({ choices, active, pick }: { choices: string[]; active?: string[]; pick: (label:string) => void }) {
  const { theme } = useTheme();
  return <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}
    style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 7, paddingVertical: 5 }}>
    {choices.map(label => {
      const selected = active?.includes(label);
      return <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected }} key={label} onPress={() => pick(label)}
        style={{ borderRadius: 18, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: selected ? theme.primary : theme.blueLight }}>
        <Text style={{ fontSize: 12, fontWeight: '700', color: selected ? '#fff' : theme.primaryLight }}>{label}</Text>
      </TouchableOpacity>;
    })}
  </ScrollView>;
}

export function TripCountdown({ open }: { open: () => void }) {
  const { plan, savedItineraries, openSavedItinerary } = useAppData();
  const { isVietnamese: vi } = useLanguage();
  const { theme } = useTheme();
  const [today] = useState(() => new Date(Date.now() + 7 * 3600000).toISOString().slice(0,10));
  const next = savedItineraries.filter(t => t.start_date && t.start_date >= today)
    .sort((a,b) => a.start_date!.localeCompare(b.start_date!))[0];
  const date = plan ? plan.params.startDate : next?.start_date;
  if (!date || date < today) return null;
  const days = (Date.parse(date) - Date.parse(today)) / 86400000;
  return <TouchableOpacity onPress={() => { if (!plan && next) openSavedItinerary(next.id); open(); }}
    style={{ marginHorizontal: 16, padding: 13, backgroundColor: theme.blueLight, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
    <Ionicons name="calendar-outline" size={18} color={theme.primaryLight}/>
    <Text style={{ color: theme.primaryLight, flex: 1, fontWeight: '700' }}>{days ? vi ? 'Còn ' + days + ' ngày tới chuyến đi' : days + ' days to go' : vi ? 'Khởi hành hôm nay' : 'Leaving today'} · {date.split('-').reverse().join('/')}</Text>
    <Ionicons name="arrow-forward" size={16} color={theme.primaryLight}/>
  </TouchableOpacity>;
}

export function SwipeChoice({ place, like, skip, open }: { place: Place; like: () => void; skip: () => void; open: () => void }) {
  const { theme } = useTheme();
  const { isVietnamese: vi } = useLanguage();
  const [x] = useState(() => new Animated.Value(0));
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_,g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy)*2,
    onPanResponderMove: (_,g) => x.setValue(g.dx),
    onPanResponderTerminate: () => x.setValue(0),
    onPanResponderRelease: (_,g) => {
      x.setValue(0);
      if (g.dx > 65) like();
      if (g.dx < -65) skip();
    }
  });
  return <Animated.View {...pan.panHandlers} style={{ transform: [{ translateX: x }], borderRadius: 16, backgroundColor: theme.surface, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
    <TouchableOpacity accessibilityLabel={vi ? 'Bỏ qua' : 'Skip'} onPress={skip}><Ionicons name="close-circle-outline" color={theme.textMuted} size={28}/></TouchableOpacity>
    <TouchableOpacity onPress={open} style={{ flex: 1 }}>
      <Text style={{ color: theme.textMuted, fontSize: 11 }}>{vi ? 'Vuốt trái bỏ qua · Phải để thích' : 'Swipe left to skip · Right to like'}</Text>
      <Text style={{ color: theme.text, fontWeight: '700' }}>{place.name}</Text>
    </TouchableOpacity>
    <TouchableOpacity accessibilityLabel={vi ? 'Yêu thích' : 'Like'} onPress={like}><Ionicons name="heart" size={26} color={theme.rose}/></TouchableOpacity>
  </Animated.View>;
}
