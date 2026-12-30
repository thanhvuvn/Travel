import { useLiveChanges } from '../services/useLiveChanges';
import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { apiRequest } from '../services/api';
import { useAuth } from './AuthContext';
import { communityApi } from '../services/communityApi';
import {
  Area,
  Category,
  Place,
  Review,
} from '../types';

export interface NewSuggestion {
  name: string;
  area: Area;
  category: Category;
  note: string;
  image?: string | null;
  lat: number | null;
  lng: number | null;
}

interface PlacesContextValue {
  places: Place[];
  reviews: Review[];
  isLoading: boolean;
  error: string | null;
  refreshPlaces: () => Promise<void>;
  addSuggestion: (userName: string, data: NewSuggestion) => Promise<void>;
  reportClosed: (placeId: string, userName: string) => Promise<void>;
  addReview: (placeId: string, userName: string, rating: number, content: string) => Promise<void>;
}

const PlacesContext = createContext<PlacesContextValue>(null!);

export const PlacesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [places, setPlaces] = useState<Place[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const { user, isLoading: authLoading } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestVersion = useRef(0);

  const refreshCommunity = useCallback(async (version: number) => {
    const revRes = await communityApi.getReviews();
    if (version === requestVersion.current && revRes.success && revRes.data) setReviews(revRes.data);
  }, []);

  const refreshPlaces = useCallback(async () => {
    const version = ++requestVersion.current;
    setIsLoading(true);
    setError(null);
    try {
      const data = await apiRequest<Place[]>('/places');
      if (version !== requestVersion.current) return;
      setPlaces(data);
      void refreshCommunity(version);
    } catch (e) {
      if (version === requestVersion.current) setError(e instanceof Error ? e.message : 'Không thể tải dữ liệu.');
    } finally { if (version === requestVersion.current) setIsLoading(false); }
  }, [refreshCommunity]);

  useEffect(() => {
    // Clear data at the session boundary before fetching another account.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlaces([]);
    setReviews([]);
    if (!authLoading && user?.role !== 'admin') void refreshPlaces();
    const invalidate = () => { requestVersion.current++; };
    return invalidate;
  }, [refreshPlaces, authLoading, user?.role, user?.id]);


  const syncVisible = useCallback(async () => {
    const version = requestVersion.current;
    const [nextPlaces, nextReviews] = await Promise.all([
      apiRequest<Place[]>('/places'), apiRequest<Review[]>('/reviews'),
    ]);
    if (version !== requestVersion.current) throw new Error('Refresh superseded');
    setPlaces(nextPlaces);
    setReviews(nextReviews);
    setError(null);
  }, []);
  useLiveChanges('/changes', !authLoading && user?.role !== 'admin', syncVisible);

  async function send(request: Promise<{success:boolean; message?:string}>) {
    const result = await request;
    if (!result.success) throw new Error(result.message || 'Không thể gửi. Vui lòng thử lại.');
  }
  return <PlacesContext.Provider value={{
    places, reviews, isLoading, error, refreshPlaces,
    addSuggestion: (user_name, data) => send(communityApi.createSuggestion({ user_name, ...data })),
    reportClosed: (place_id, user_name) => send(communityApi.createReport({ place_id, user_name })),
    addReview: (place_id, user_name, rating, content) => send(communityApi.createReview({ place_id, user_name, rating, content })),
  }}>{children}</PlacesContext.Provider>;
};
export const usePlaces = () => useContext(PlacesContext);
