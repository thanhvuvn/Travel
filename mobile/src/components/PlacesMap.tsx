import React, { useMemo, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Place } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { buildMapHtml } from '../utils/mapHtml';
import MapSurface from './MapSurface';

export function PlacesMap({ places, route = false }: { places: Place[]; route?: boolean }) {
  const [open, setOpen] = useState(false);
  const { theme } = useTheme();
  const { isVietnamese: vi } = useLanguage();
  const html = useMemo(() => open ? buildMapHtml(places, route, vi) : '', [open, places, route, vi]);
  const label = route ? (vi ? 'Bản đồ lộ trình ngày này' : 'Map this day’s itinerary') : (vi ? 'Bản đồ' : 'Explore map');
  return <>
    <TouchableOpacity accessibilityRole="button" onPress={() => setOpen(true)} style={[styles.button, { backgroundColor: theme.blueLight, borderColor: theme.border }]}><Ionicons name="map-outline" size={20} color={theme.primaryLight} /><Text style={{ color: theme.primaryLight, fontWeight: '700', textAlign: 'center', flexShrink: 1 }}>{label}</Text></TouchableOpacity>
    <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]}>
        <View style={styles.header}><Text style={[styles.title, { color: theme.text }]}>{label}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel={vi ? 'Đóng bản đồ' : 'Close map'} onPress={() => setOpen(false)} style={{ padding: 12 }}><Ionicons name="close" size={26} color={theme.text} /></TouchableOpacity></View>
        {route && <Text style={[styles.note, { color: theme.textMuted }]}>{vi ? 'Số ghim là thứ tự ghé thăm. Đường nét đứt nối các điểm, không phải chỉ đường giao thông.' : 'Pins show visit order. Dashed lines connect stops; they are not road directions.'}</Text>}
        {open && <MapSurface html={html} />}
      </SafeAreaView>
    </Modal>
  </>;
}
const styles = StyleSheet.create({
  button: { marginVertical: 10, paddingHorizontal: 8, paddingVertical: 10, minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, borderWidth: 1 },
  safe: { flex: 1 }, header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 }, title: { flex: 1, fontSize: 17, fontWeight: '700' }, note: { paddingHorizontal: 16, paddingBottom: 12, fontSize: 12, lineHeight: 18 },
});
