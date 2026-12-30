import React from 'react';
import { Linking } from 'react-native';
import { WebView } from 'react-native-webview';
import { API_BASE_URL } from '../services/api';

export default function MapSurface({ html, onMessage }: { html: string; onMessage?: (message: string) => void }) {
  const baseUrl = `${new URL(API_BASE_URL).origin}/`;
  return <WebView onMessage={event => onMessage?.(event.nativeEvent.data)} source={{ html, baseUrl }} style={{ flex: 1 }} originWhitelist={['*']} javaScriptEnabled
    applicationNameForUserAgent="VivuAI/1.0" setSupportMultipleWindows={false}
    onShouldStartLoadWithRequest={request => {
      if (request.url === 'about:blank' || request.url === baseUrl) return true;
      if (request.isTopFrame && /^https:\/\/(www\.)?(openstreetmap\.org|openstreetmap\.de|leafletjs\.com)\//.test(request.url)) void Linking.openURL(request.url);
      return false;
    }} />;
}
