import { MOCK_WEATHER_DATA } from '../data/mockWeather';
import { Area, WeatherCondition, WeatherInfo } from '../types';

interface OpenMeteoEntry {
  current?: {
    temperature_2m?: number;
    relative_humidity_2m?: number;
    weather_code?: number;
  };
  hourly?: {
    time?: string[];
    precipitation_probability?: number[];
  };
}

function mapWmoToCondition(code: number): WeatherCondition {
  // WMO codes: 0-1 Clear/Mainly clear, 2-48 Cloudy/Fog, >=51 Drizzle/Rain/Thunderstorm
  if (code >= 51) return 'rainy';
  if (code <= 1) return 'sunny';
  return 'cloudy';
}

function currentHourRainChance(entry: OpenMeteoEntry, fallback: number): number {
  const probs = entry.hourly?.precipitation_probability;
  if (!probs || probs.length === 0) return fallback;
  const nowHour = new Date().getHours();
  const val = probs[Math.min(nowHour, probs.length - 1)];
  return typeof val === 'number' ? Math.round(val) : fallback;
}

function buildLiveInfo(area: Area, entry: OpenMeteoEntry): WeatherInfo {
  const code = entry.current?.weather_code ?? 2;
  const condition = mapWmoToCondition(code);
  const template = MOCK_WEATHER_DATA[area][condition];
  return {
    ...template,
    temp:
      typeof entry.current?.temperature_2m === 'number'
        ? Math.round(entry.current.temperature_2m)
        : template.temp,
    humidity:
      typeof entry.current?.relative_humidity_2m === 'number'
        ? Math.round(entry.current.relative_humidity_2m)
        : template.humidity,
    rain_chance: currentHourRainChance(entry, template.rain_chance),
  };
}

export async function fetchLiveWeather(): Promise<Record<Area, WeatherInfo> | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const url =
      'https://api.open-meteo.com/v1/forecast' +
      '?latitude=16.0544,15.8801&longitude=108.2022,108.3380' +
      '&current=temperature_2m,relative_humidity_2m,weather_code' +
      '&hourly=precipitation_probability&forecast_days=1&timezone=Asia%2FHo_Chi_Minh';
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as OpenMeteoEntry[];
    if (!Array.isArray(data) || data.length < 2) return null;
    return {
      danang: buildLiveInfo('danang', data[0]),
      hoian: buildLiveInfo('hoian', data[1]),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
