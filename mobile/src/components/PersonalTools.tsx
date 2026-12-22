import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { usePlaces } from '../context/PlacesContext';
import { useCommunity } from '../context/CommunityContext';
import { Place } from '../types';
import { Chips, useLocalList } from './DiscoverTools';

export function VisitButton({ place }: {place:Place}) {
  const { user } = useAuth();
  const { isVietnamese: vi } = useLanguage();
  const { theme } = useTheme();
  const visited = useLocalList('visited');
  const key = 'vivu.local.' + (user?.id ?? 'guest') + '.recent';
  useEffect(() => {
    void AsyncStorage.getItem(key).then(value => {
      const ids: string[] = JSON.parse(value || '[]');
      return AsyncStorage.setItem(key,JSON.stringify([place.id,...ids.filter(id => id !== place.id)].slice(0,10)));
    }).catch(() => {});
  }, [place.id, key]);
  const checked = visited.list.includes(place.id);
  return <TouchableOpacity onPress={() => visited.toggle(place.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9 }}>
    <Ionicons name={checked ? 'checkmark-circle' : 'location-outline'} color={checked ? theme.emerald : theme.primaryLight} size={19}/>
    <Text style={{ color: checked ? theme.emerald : theme.primaryLight, fontWeight: '700' }}>{checked ? vi ? 'Đã ghé thăm' : 'Visited' : vi ? 'Đánh dấu đã ghé' : 'Check in'}</Text>
  </TouchableOpacity>;
}

export function PersonalTools({ open, favorites }: { open?: (p: Place) => void; favorites: Place[] }) {
  const { theme } = useTheme();
  const { isVietnamese: vi } = useLanguage();
  const { places } = usePlaces();
  const { user } = useAuth();
  const recent = useLocalList('recent');
  const visited = useLocalList('visited');
  const folders = useLocalList('folders');
  const [name,setName] = useState('');
  const [folder,setFolder] = useState('');
  const collection = useLocalList('folder.' + folder);
  const [expanded,setExpanded] = useState(false);
  const { entries, failed, refresh, unread, read } = useCommunity();
  const labels: Record<string,string> = vi ? {review:'Đánh giá',suggestion:'Đề xuất',report:'Báo cáo',pending:'Chờ duyệt',approved:'Đã duyệt',rejected:'Từ chối',closed_confirmed:'Đã xác nhận',open:'Chờ xử lý',dismissed:'Bác bỏ'} :
    {review:'Review',suggestion:'Suggestion',report:'Report',pending:'Pending',approved:'Approved',rejected:'Rejected',closed_confirmed:'Confirmed',open:'Pending',dismissed:'Dismissed'};
  const stops = places.filter(p => visited.list.includes(p.id));
  const badges = [stops.length && (vi ? 'Nhà khám phá' : 'Explorer'), stops.filter(p=>p.category === 'food').length >= 3 && (vi ? 'Tín đồ ẩm thực' : 'Foodie'), new Set(stops.map(p=>p.area)).size > 1 && (vi ? 'Hai thành phố' : 'Two cities')].filter(Boolean);
  const title = { color: theme.text, fontWeight: '700' as const, fontSize: 15 };
  const renderPlaces = (ids:string[]) => ids.map(id => {
    const p = places.find(v => v.id === id);
    return p && <TouchableOpacity key={p.id} onPress={() => open?.(p)}><Text style={{color:theme.primaryLight,paddingVertical:5}}>{p.name}  ›</Text></TouchableOpacity>;
  });
  return <View style={{ backgroundColor:theme.surface,borderRadius:18,padding:16,gap:9,marginBottom:14 }}>
    <Text style={title}>{vi ? 'Dấu chân của bạn' : 'Your travels'} · {stops.length}</Text>
    {!!badges.length && <Text style={{color:theme.secondary}}>🏅 {badges.join('  ·  ')}</Text>}
    <Text style={{color:theme.textMuted}}>{vi ? 'Đã xem gần đây' : 'Recently viewed'}</Text>
    {renderPlaces(recent.list.slice(0,4))}
    {!!user && <>
      <TouchableOpacity onPress={() => { setExpanded(!expanded); if (!expanded) read(); }}>
        <Text style={title}>{vi ? 'Thông báo đóng góp' : 'Contributions'} {unread ? ' · '+ unread : ''} {expanded ? '⌃' : '⌄'}</Text>
      </TouchableOpacity>
      {failed && <TouchableOpacity onPress={() => refresh()}><Text style={{color:theme.rose}}>{vi ? 'Tải lại thông báo' : 'Retry notifications'}</Text></TouchableOpacity>}
      {expanded && !failed && !entries.length && <Text style={{color:theme.textMuted}}>{vi ? 'Chưa có đóng góp' : 'No contributions yet'}</Text>}
      {expanded && entries.map(e => <View key={e.id} style={{backgroundColor:theme.bg,padding:10,borderRadius:10}}>
        <Text style={{color:theme.text,fontWeight:'700'}}>{labels[e.kind]} · {e.name}</Text>
        <Text style={{color:theme.textMuted}}>{labels[e.status]} · {new Date(e.updated_at).toLocaleDateString(vi?'vi-VN':'en-US')}</Text>
        {e.status === 'rejected' && !!e.reason && <Text style={{color:theme.rose}}>{e.reason}</Text>}
      </View>)}
      <Text style={title}>{vi ? 'Bộ sưu tập' : 'Collections'}</Text>
      <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
        <TextInput value={name} onChangeText={setName} maxLength={36} placeholder={vi?'Tên bộ sưu tập':'Collection name'} placeholderTextColor={theme.textMuted} style={{flex:1,backgroundColor:theme.bg,color:theme.text,padding:10,borderRadius:10}} />
        <TouchableOpacity disabled={!name.trim()} onPress={() => { const next=name.trim(); folders.save([...new Set([next,...folders.list])]); setFolder(next); setName(''); }}>
          <Ionicons name="add-circle" color={theme.primaryLight} size={30}/>
        </TouchableOpacity>
      </View>
      {!!folders.list.length && <Chips choices={folders.list} active={[folder]} pick={v=>setFolder(folder===v?'':v)} />}
      {!!folder && <>
        <Text style={{color:theme.textMuted}}>{vi?'Chạm tên để thêm hoặc bỏ địa điểm yêu thích':'Tap to add or remove favorites'}</Text>
        <Chips choices={favorites.map(p=>p.name)} active={favorites.filter(p=>collection.list.includes(p.id)).map(p=>p.name)}
          pick={v=>collection.toggle(favorites.find(p=>p.name===v)!.id)} />
        {renderPlaces(collection.list)}
        <TouchableOpacity onPress={()=>{ folders.toggle(folder); collection.save([]); setFolder(''); }}><Text style={{ color:theme.rose }}>{vi?'Xóa bộ sưu tập':'Remove collection'}</Text></TouchableOpacity>
      </>}
    </>}
  </View>;
}
