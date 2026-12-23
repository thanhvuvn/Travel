import { apiRequest } from './api';
import { Area, ItineraryDay, Place, WeatherCondition } from '../types';

export interface ChatHistoryEntry { role: 'user' | 'assistant'; content: string }
export interface AiChatResponse {
  source: 'gemini' | 'unavailable' | 'empty';
  reply: { vi: string; en: string };
  places: Place[];
  weather: {
    source: 'open-meteo'; fetchedAt: string;
    locations: { area: string; time: string; temperatureC: number; weatherCode: number; precipitationMm: number }[];
  } | null;
}
export function sendAiChat(message: string, history: ChatHistoryEntry[], lang: 'vi' | 'en') {
  return apiRequest<AiChatResponse>('/ai/chat', {
    method: 'POST', body: JSON.stringify({ message, history, lang }), timeoutMs: 40000,
  });
}

export interface AiPlanParams {
  area: Area | 'both';
  days: number;
  people: number;
  interests: string[];
  budget: number;
  event?: string;
  weatherPreference?: WeatherCondition;
}

export interface AiPlanResponse {
  source: 'gemini' | 'fallback' | 'empty';
  days: ItineraryDay[];
}

export interface VisionAnalysisResponse {
  source: 'gemini' | 'fallback';
  title: string;
  confidence: number;
  description: string;
  story: string;
  howToEat: string;
  matchedPlace: Place | null;
}

export interface SavedItineraryItemDto {
  id: string;
  day_number: number;
  area: Area;
  order_index: number;
  time: string;
  place_id: string;
  note: string;
  est_cost: number;
  place?: Place;
}

export interface SavedItinerary {
  start_date?: string | null;
  interests?: string[];
  share_key?: string | null;
  share_base?: string;
  extra_cost?: number;
  id: string;
  user_id: string;
  title: string;
  area: Area | 'both';
  days: number;
  people: number;
  budget: number;
  total_cost: number;
  event?: string | null;
  weather?: string | null;
  created_at: string;
  items: SavedItineraryItemDto[];
}

export interface FavoriteRecord {
  id: string;
  user_id: string;
  place_id: string;
  created_at: string;
  place: Place;
}

export function generateAiPlan(params: AiPlanParams) {
  return apiRequest<AiPlanResponse>('/ai/plan', {
    method: 'POST',
    body: JSON.stringify(params),
    timeoutMs: 35000,
  });
}

export function analyzeVision(payload: {
  imageBase64?: string;
  mimeType?: string;
  sampleKey?: string;
  lang?: 'vi' | 'en';
}) {
  return apiRequest<VisionAnalysisResponse>('/ai/vision', {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: 35000,
  });
}

export function fetchItineraries() {
  return apiRequest<SavedItinerary[]>('/itineraries');
}

export function saveItinerary(payload: {
  extra_cost?: number;
  start_date?: string;
  interests?: string[];
  title: string;
  area: Area | 'both';
  days: number;
  people: number;
  budget: number;
  total_cost: number;
  event?: string;
  weather?: string;
  items: {
    day_number: number;
    area: Area;
    order_index: number;
    time: string;
    place_id: string;
    note: string;
    est_cost: number;
  }[];
}) {
  return apiRequest<SavedItinerary>('/itineraries', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateItinerary(
  id: string,
  payload: {
    title?: string;
    total_cost?: number;
    extra_cost?: number;
    items?: {
      day_number: number;
      area: Area;
      order_index: number;
      time: string;
      place_id: string;
      note: string;
      est_cost: number;
    }[];
  }
) {
  return apiRequest<SavedItinerary>(`/itineraries/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteItinerary(id: string) {
  return apiRequest<{ deleted: boolean; id: string }>(`/itineraries/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function fetchFavorites() {
  return apiRequest<FavoriteRecord[]>('/favorites');
}

export function addFavorite(placeId: string) {
  return apiRequest<FavoriteRecord>('/favorites', {
    method: 'POST',
    body: JSON.stringify({ place_id: placeId }),
  });
}

export function removeFavorite(placeId: string) {
  return apiRequest<{ removed: boolean; place_id: string }>(`/favorites/${encodeURIComponent(placeId)}`, {
    method: 'DELETE',
  });
}
