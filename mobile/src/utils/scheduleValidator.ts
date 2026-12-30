import { ItineraryDay, ItineraryItem } from '../types';
import { roadDistance } from './roadDistance';
import { formatCurrency } from './format';

export interface ScheduleWarning {
  id: string;
  type: 'hours' | 'distance' | 'budget';
  severity: 'high' | 'medium';
  title: string;
  detail: string;
  itemIndex?: number;
}

/**
 * Chuyển chuỗi "HH:MM" thành số phút tính từ 00:00
 */
function parseMinutes(hhmm: string): number | null {
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  return h * 60 + min;
}

/**
 * Trích xuất khung giờ [startMin, endMin] từ chuỗi dạng "07:30 - 08:30" hoặc "08:00 - 17:30"
 */
export function parseTimeRange(rangeStr: string): [number, number] | null {
  if (!rangeStr || rangeStr.toLowerCase().includes('cả ngày')) {
    return null;
  }
  const parts = rangeStr.split(/[-–—]/);
  if (parts.length < 2) return null;
  const start = parseMinutes(parts[0]);
  const end = parseMinutes(parts[1]);
  if (start === null || end === null) return null;
  return [start, end];
}

function openingRanges(hours: string) {
  return hours.split(/[,;]/).map(parseTimeRange).filter((span): span is [number, number] => span !== null);
}

// HomeScreen passes a date shifted to Vietnam time, with UTC getters.
export function isOpenAt(hours: string, localTime: Date): boolean {
  if (localTime.getUTCDay() === 2 && /nghỉ thứ (ba|3)/i.test(hours)) return false;
  if (/24\/7|cả ngày/i.test(hours)) return true;
  const minutes = localTime.getUTCHours() * 60 + localTime.getUTCMinutes();
  return openingRanges(hours).some(([a, b]) =>
    a < b ? minutes >= a && minutes < b : minutes >= a || minutes < b);
}

/**
 * Kiểm tra xem một mục trong lịch trình có bị lệch giờ mở cửa của địa điểm không
 */
export function getItemHoursWarning(item: ItineraryItem, isVietnamese = true): string | null {
  const place = item.place;
  if (!place) return null;

  const slotRange = parseTimeRange(item.time);
  const ranges = openingRanges(place.open_hours);
  if (!slotRange || !ranges.length) return null;

  const [start,end] = slotRange;
  if (windows(place.open_hours).some(([a,b]) => start >= a && end <= b && end > start)) return null;
  return isVietnamese
    ? 'Giờ mở cửa ' + place.open_hours + ' (lịch hiện tại ' + item.time + ')'
    : 'Open ' + place.open_hours + ' (scheduled ' + item.time + ')';
}

function windows(hours: string): [number,number][] {
  const spans = openingRanges(hours);
  if (!spans.length) return [[0,1440]];
  return spans.flatMap(([a,b]): [number,number][] => a < b ? [[a,b]] : [[0,b],[a,1440]]);
}

function clock(mins: number) {
  return [Math.floor(mins / 60), mins % 60].map(n => String(n).padStart(2,'0')).join(':');
}

// Bound each stop by the latest feasible arrival at the next one, then
// choose the closest original start compatible with travel and opening hours.
export function repairHours(items: ItineraryItem[]): ItineraryItem[] | null {
  const spans = items.map(item => parseTimeRange(item.time));
  const bounds: [number,number][][] = [];
  const gaps = items.map((item,i) => i === 0 ? 0 : estimateTravelBetween(items[i-1],item)?.minutes ?? 15);
  let deadline = 1440;
  for (let i=items.length-1; i>=0; i--) {
    const slot = spans[i];
    if (!slot || slot[1] <= slot[0]) return null;
    const duration = slot[1]-slot[0];
    bounds[i] = windows(items[i].place?.open_hours ?? '')
      .map(([a,b]): [number,number] => [Math.max(a,Math.min(360,slot[0])),Math.min(b,deadline)-duration])
      .filter(([a,b]) => a <= b);
    if (!bounds[i].length) return null;
    deadline = Math.max(...bounds[i].map(([,b]) => b)) - gaps[i];
  }
  const result: ItineraryItem[] = [];
  let end = 0;
  for (const [i,item] of items.entries()) {
    const [wanted,finish] = spans[i]!;
    const earliest = end + gaps[i];
    const starts = bounds[i].filter(([,b]) => b >= earliest)
      .map(([a,b]) => Math.max(earliest,a,Math.min(wanted,b)));
    if (!starts.length) return null;
    const start = starts.sort((a,b) => Math.abs(a-wanted)-Math.abs(b-wanted))[0];
    end = start + finish - wanted;
    result.push({...item,time:clock(start)+' - '+clock(end)});
  }
  return result;
}

/**
 * Tính khoảng cách đường bộ ước tính (km) và thời gian di chuyển (phút) giữa 2 điểm
 */
export function estimateTravelBetween(
  prevItem?: ItineraryItem,
  currItem?: ItineraryItem
): { roadKm: number; minutes: number } | null {
  if (!prevItem?.place || !currItem?.place) return null;
  const roadKm = roadDistance(prevItem.place,currItem.place);
  if (roadKm == null) return null;
  const avgSpeedKmh = roadKm > 12 ? 32 : 24; // Tốc độ trung bình nội đô vs ngoại ô
  const minutes = Math.max(3, Math.round((roadKm / avgSpeedKmh) * 60));
  return { roadKm, minutes };
}

export interface TravelOptions {
  roadKm: number;
  carMinutes: number;
  carCost: number;
  bikeMinutes: number;
  bikeCost: number;
}

/**
 * Ước tính di chuyển bằng taxi/Grab và xe máy giữa 2 điểm (số liệu demo, làm tròn 1.000đ)
 * Grab: mở cửa 12.000đ + 10.000đ/km | Xe máy: mở cửa 8.000đ + 6.500đ/km
 */
export function estimateTravelOptions(
  prevItem?: ItineraryItem,
  currItem?: ItineraryItem
): TravelOptions | null {
  const base = estimateTravelBetween(prevItem, currItem);
  if (!base) return null;
  const round = (v: number) => Math.round(v / 1000) * 1000;
  return {
    roadKm: base.roadKm,
    carMinutes: base.minutes,
    carCost: round(12000 + base.roadKm * 10000),
    bikeMinutes: Math.max(3, Math.round(base.minutes * 1.1)),
    bikeCost: round(8000 + base.roadKm * 6500),
  };
}

/**
 * Phân tích toàn bộ cảnh báo bất hợp lý cho một ngày và ngân sách chung
 */
export function inspectSchedule(
  day: ItineraryDay,
  totalCost: number,
  budget: number,
  isVietnamese = true
): ScheduleWarning[] {
  const warnings: ScheduleWarning[] = [];

  // 1. Cảnh báo vượt ngân sách
  if (budget > 0 && totalCost > budget) {
    const diff = totalCost - budget;
    warnings.push({
      id: 'warn-budget',
      type: 'budget',
      severity: 'high',
      title: isVietnamese ? 'Tổng chi phí vượt ngân sách' : 'Total cost exceeds budget',
      detail: isVietnamese
        ? `Chi phí dự kiến đang vượt ${formatCurrency(diff)} so với mức ngân sách ${formatCurrency(budget)}.`
        : `Estimated cost exceeds your ${formatCurrency(budget)} budget by ${formatCurrency(diff)}.`,
    });
  }

  // 2. Cảnh báo xung đột giờ mở cửa của từng điểm
  day.items.forEach((item, idx) => {
    const hoursIssue = getItemHoursWarning(item, isVietnamese);
    if (hoursIssue && item.place) {
      warnings.push({
        id: `warn-hours-${item.id}`,
        type: 'hours',
        severity: 'high',
        title: isVietnamese ? `Lệch giờ mở cửa: ${item.place.name}` : `Opening-hours conflict: ${item.place.name}`,
        detail: hoursIssue,
        itemIndex: idx,
      });
    }
  });

  // 3. Cảnh báo 2 điểm liên tiếp cách nhau quá xa (> 12km đường bộ)
  for (let i = 1; i < day.items.length; i++) {
    const prev = day.items[i - 1];
    const curr = day.items[i];
    const travel = estimateTravelBetween(prev, curr);
    if (travel && travel.roadKm >= 12 && prev.place && curr.place) {
      warnings.push({
        id: `warn-dist-${curr.id}`,
        type: 'distance',
        severity: 'medium',
        title: isVietnamese
          ? `Quãng đường xa (${travel.roadKm.toFixed(1)} km ~ ${travel.minutes} phút)`
          : `Long distance (${travel.roadKm.toFixed(1)} km ~ ${travel.minutes} mins)`,
        detail: isVietnamese
          ? `Di chuyển từ "${prev.place.name}" sang "${curr.place.name}" khá xa trong cùng một buổi.`
          : `Traveling from "${prev.place.name}" to "${curr.place.name}" is quite far in one session.`,
        itemIndex: i,
      });
    }
  }

  return warnings;
}
