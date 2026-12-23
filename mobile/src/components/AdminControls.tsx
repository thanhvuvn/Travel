import React, { useState } from 'react';
import { Animated, Image, Platform, useWindowDimensions, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { Category } from '../types';
import type { AdminTabKey } from './GingerAdminTabs';

const pages = [
  ['overview', 'Tổng quan', 'grid-outline'],
  ['places', 'Địa điểm', 'location-outline'],
  ['users', 'Người dùng', 'people-outline'],
  ['reviews', 'Kiểm duyệt', 'shield-checkmark-outline'],
] as const;

export function AdminSidebar({ current, count, select }: {
  current: AdminTabKey; count: number; select: (key: AdminTabKey) => void;
}) {
  const [small, setSmall] = useState(false);
  const [width] = useState(() => new Animated.Value(208));
  return <Animated.View style={{ width, padding: 12, gap: 8, backgroundColor: '#102542' }}>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={small ? 'Mở thanh bên' : 'Thu thanh bên'}
      style={[styles.button, { marginVertical: 12 }]} onPress={() => {
        Animated.timing(width, { toValue: small ? 208 : 76, duration: 200, useNativeDriver: false }).start();
        setSmall(!small);
      }}>
      <Ionicons name="menu-outline" color="#fff" size={24} />
      {!small && <Text style={{ fontSize: 18, fontWeight: '800', color: '#fff' }}>Vivu AI</Text>}
    </TouchableOpacity>
    {pages.map(([key, label, icon]) => (
      <TouchableOpacity key={key} accessibilityLabel={label} accessibilityRole="tab" accessibilityState={{ selected: key === current }}
        style={[styles.button, current === key && { backgroundColor: '#2563EB' }]} onPress={() => select(key)}>
        <Ionicons name={icon} size={21} color="#fff" />
        {!small && <Text numberOfLines={1} style={{ color: 'white', flex: 1, fontWeight: '600' }}>{label}</Text>}
        {key === 'reviews' && count > 0 && <Text style={[styles.badge, small && { position: 'absolute', top: 0, right: 0 }]}>{count}</Text>}
      </TouchableOpacity>
    ))}
  </Animated.View>;
}

const categories = [
  ['food', 'Ẩm thực', 'restaurant-outline'], ['beach', 'Bãi biển', 'water-outline'],
  ['checkin', 'Check-in', 'camera-outline'], ['culture', 'Văn hóa', 'library-outline'],
  ['cafe', 'Cà phê', 'cafe-outline'],
] as const;

export function CategorySelect({ value, change }: { value: Category; change: (key: Category) => void }) {
  const [open, setOpen] = useState(false);
  const { theme } = useTheme();
  const selected = categories.find(([key]) => key === value);
  return <View style={{ backgroundColor: theme.bg, borderRadius: 10, borderWidth: 1, borderColor: theme.border }}>
    <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.button} onPress={() => setOpen(!open)}>
      <Ionicons name={selected?.[2] ?? 'list'} color={theme.primaryLight} size={16} />
      <Text style={{ flex: 1, color: theme.text, fontSize: 13 }}>{selected?.[1] ?? 'Chọn danh mục'}</Text>
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} color={theme.textMuted} size={14} />
    </TouchableOpacity>
    {open && categories.map(([key, label, icon]) => <TouchableOpacity key={key} style={styles.button}
      onPress={() => { change(key); setOpen(false); }}>
      <Ionicons name={icon} size={16} color={theme.primaryLight} />
      <Text style={{ color: theme.text, fontSize: 13 }}>{label}</Text>
    </TouchableOpacity>)}
  </View>;
}

export function PageControls({ page, pages, change }: { page: number; pages: number; change: (n: number) => void }) {
  const { theme } = useTheme();
  if (pages < 2) return null;
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, paddingTop: 12 }}>
    {[-1, 1].map(direction => {
      const disabled = page + direction < 1 || page + direction > pages;
      return <React.Fragment key={direction}>
        {direction === 1 && <Text style={{ color: theme.text }}>Trang {page} / {pages}</Text>}
        <TouchableOpacity disabled={disabled} accessibilityRole="button" accessibilityLabel={direction === 1 ? 'Trang sau' : 'Trang trước'}
          style={[styles.button, { backgroundColor: theme.blueLight, opacity: disabled ? 0.4 : 1 }]} onPress={() => change(page + direction)}>
          <Ionicons name={direction === 1 ? 'arrow-forward' : 'arrow-back'} color={theme.primaryLight} size={18} />
        </TouchableOpacity>
      </React.Fragment>;
    })}
  </View>;
}

export function AdminImage({ uri, open, height = 150 }: { uri: string; open: (uri: string) => void; height?: number }) {
  return <TouchableOpacity accessibilityLabel="Phóng to ảnh" accessibilityRole="button" onPress={() => open(uri)}>
    <Image source={{ uri }} style={{ width: '100%', height }} resizeMode="cover" />
    <Ionicons name="expand" color="white" size={20} style={styles.expand} />
  </TouchableOpacity>;
}

export function FormSheet({ children }: { children: React.ReactNode }) {
  const drawer = useWindowDimensions().width >= 980 && Platform.OS === 'web';
  const [progress] = useState(() => new Animated.Value(0));
  React.useEffect(() => {
    const animation = Animated.timing(progress, { toValue: 1, duration: drawer ? 250 : 190, useNativeDriver: Platform.OS !== 'web' });
    animation.start();
    return () => animation.stop();
  }, [progress, drawer]);
  const { theme } = useTheme();
  return <Animated.View style={{ backgroundColor: theme.surface, width: '100%', maxWidth: 660, maxHeight: drawer ? '100%' : '92%', height: drawer ? '100%' : undefined, alignSelf: drawer ? 'flex-end' : 'center', borderRadius: drawer ? 0 : 22,
    overflow: 'hidden', opacity: progress, transform: drawer ? [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [260, 0] }) }] : [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }}>
    {children}
  </Animated.View>;
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, minHeight: 42, borderRadius: 12, overflow: 'hidden' },
  badge: { color: 'white', fontWeight: '700', fontSize: 11, backgroundColor: '#C43355', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 12 },
  expand: { position: 'absolute', right: 8, bottom: 8, backgroundColor: '#0F172ABB', padding: 7, borderRadius: 8 },
});
