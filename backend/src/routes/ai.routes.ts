import { Router, Request } from 'express';
import jwt from 'jsonwebtoken';
import { Place } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { jwtSecret } from '../lib/auth';
import { asyncRoute, HttpError } from '../lib/http';

const router = Router();

const TIME_SLOTS = [
  '07:30 - 08:30',
  '09:00 - 11:00',
  '12:00 - 13:30',
  '15:00 - 17:00',
  '19:00 - 20:30',
];

const GEMINI_FUNCTION_URL = (process.env.SUPABASE_GEMINI_FUNCTION_URL || '').trim();
const GEMINI_PROXY_TOKEN = (process.env.GEMINI_PROXY_TOKEN || '').trim();

function optionalUserId(req: Request): string | null {
  const match = /^Bearer (\S+)$/i.exec(req.headers.authorization || '');
  if (!match) return null;
  try {
    const payload = jwt.verify(match[1], jwtSecret(), {
      algorithms: ['HS256'],
      issuer: 'vivu-api',
      audience: 'vivu-client',
    });
    return typeof payload !== 'string' && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

async function recordAiLog(
  userId: string | null,
  endpoint: 'plan' | 'vision',
  isSuccess: boolean,
  responseMs: number,
  tokensEst: number
) {
  try {
    await prisma.aiLog.create({
      data: {
        user_id: userId,
        endpoint,
        is_success: isSuccess,
        response_ms: Math.max(1, Math.round(responseMs)),
        tokens_est: Math.max(0, Math.round(tokensEst)),
      },
    });
  } catch {
    // Logging should never fail the API response
  }
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function orderByProximity(list: Place[]): Place[] {
  if (list.length <= 2) return list;
  const remaining = [...list];
  const startIdx = Math.max(0, remaining.findIndex((p) => p.category === 'food'));
  const result: Place[] = [remaining.splice(startIdx, 1)[0]];
  while (remaining.length) {
    const last = result[result.length - 1];
    let best = 0;
    let bestDist = Infinity;
    remaining.forEach((p, i) => {
      const d = haversineKm(last.lat, last.lng, p.lat, p.lng);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    result.push(remaining.splice(best, 1)[0]);
  }
  return result;
}

interface PlanInput {
  area: 'danang' | 'hoian' | 'both';
  days: number;
  people: number;
  interests: string[];
  budget: number;
  event?: string;
  weatherPreference?: 'sunny' | 'rainy' | 'cloudy';
}

function validatePlanInput(body: unknown): PlanInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Dữ liệu lập lịch trình không hợp lệ.');
  }
  const raw = body as Record<string, unknown>;
  const area = (raw.area ?? 'danang') as string;
  if (!['danang', 'hoian', 'both'].includes(area)) {
    throw new HttpError(400, 'Khu vực phải là danang, hoian hoặc both.');
  }
  const days = Number(raw.days ?? 2);
  if (!Number.isInteger(days) || days < 1 || days > 7) {
    throw new HttpError(400, 'Số ngày phải từ 1 đến 7.');
  }
  const people = Number(raw.people ?? 2);
  if (!Number.isInteger(people) || people < 1 || people > 50) {
    throw new HttpError(400, 'Số người phải từ 1 đến 50.');
  }
  const budget = Number(raw.budget ?? 3000000);
  if (!Number.isFinite(budget) || budget < 0) {
    throw new HttpError(400, 'Ngân sách không hợp lệ.');
  }
  const interests = Array.isArray(raw.interests)
    ? raw.interests.filter((x): x is string => typeof x === 'string').slice(0, 10)
    : [];
  const event = typeof raw.event === 'string' ? raw.event.trim() : undefined;
  const weatherPreference = ['sunny', 'rainy', 'cloudy'].includes(String(raw.weatherPreference))
    ? (raw.weatherPreference as 'sunny' | 'rainy' | 'cloudy')
    : undefined;

  return { area: area as PlanInput['area'], days, people, interests, budget, event, weatherPreference };
}

function buildFallbackDays(input: PlanInput, activePlaces: Place[]) {
  const used = new Set<string>();
  const resultDays = [];

  for (let i = 0; i < input.days; i++) {
    let dayArea: 'danang' | 'hoian';
    let pool: Place[];
    if (input.area === 'both') {
      dayArea = i % 2 === 0 ? 'danang' : 'hoian';
      pool = input.days === 1 ? activePlaces : activePlaces.filter((p) => p.area === dayArea);
    } else {
      dayArea = input.area;
      pool = activePlaces.filter((p) => p.area === dayArea);
    }
    if (!pool.length) continue;

    const count = Math.min(input.days <= 2 ? 5 : 4, pool.length);
    let candidates = pool.filter((p) => !used.has(p.id));
    if (candidates.length < count) {
      candidates = [...candidates, ...pool.filter((p) => used.has(p.id))];
    }

    const scored = candidates
      .map((p) => {
        let score = Math.random() * 0.5;
        if (input.interests.includes(p.category)) score += 2;
        if (input.event && input.event !== 'none' && p.events?.includes(input.event)) score += 5;
        if (input.weatherPreference === 'rainy') {
          if (p.weather_suitability === 'indoor') score += 3;
          if (p.category === 'beach') score -= 3;
        } else if (input.weatherPreference === 'sunny') {
          if (p.weather_suitability === 'sunny' || p.category === 'beach') score += 2;
        }
        return { p, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, count)
      .map((x) => x.p);

    const items = orderByProximity(scored).map((p, idx) => {
      used.add(p.id);
      const note = p.best_time ? `⏰ Giờ vàng: ${p.best_time}. ${p.description}` : p.description;
      return {
        id: `${p.id}-${Date.now()}-${i}-${idx}`,
        place_id: p.id,
        place: p,
        time: TIME_SLOTS[idx] ?? '21:00 - 22:00',
        note,
        est_cost: p.avg_cost * input.people,
      };
    });

    resultDays.push({
      day: resultDays.length + 1,
      area: items[0]?.place?.area ?? dayArea,
      items,
    });
  }
  return resultDays;
}

async function callGemini(parts: unknown[]): Promise<{ text: string; tokensEst: number }> {
  if (!GEMINI_FUNCTION_URL || !GEMINI_PROXY_TOKEN) throw new Error('MISSING_GEMINI_PROXY_CONFIG');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 28000);
  try {
    const response = await fetch(GEMINI_FUNCTION_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-gemini-proxy-token': GEMINI_PROXY_TOKEN,
      },
      body: JSON.stringify({ parts }),
    });
    if (!response.ok) {
      throw new Error(`GEMINI_PROXY_HTTP_${response.status}`);
    }
    const data = (await response.json()) as {
      text?: string;
      tokensEst?: number;
    };
    const text = data.text;
    if (!text) throw new Error('GEMINI_EMPTY_RESPONSE');
    return {
      text,
      tokensEst: data.tokensEst ?? 400,
    };
  } finally {
    clearTimeout(timeout);
  }
}

function parseJsonSafe<T>(text: string): T {
  const cleaned = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  return JSON.parse(cleaned) as T;
}

/**
 * POST /api/ai/plan
 * Truy vấn các địa điểm is_active=true từ DB -> gọi Gemini API -> fallback thông minh nếu lỗi/hết quota.
 */
router.post(
  '/plan',
  asyncRoute(async (req, res) => {
    const started = Date.now();
    const userId = optionalUserId(req);
    const input = validatePlanInput(req.body);

    const activePlaces = await prisma.place.findMany({
      where: {
        is_active: true,
        ...(input.area !== 'both' ? { area: input.area } : {}),
      },
    });

    if (activePlaces.length === 0) {
      await recordAiLog(userId, 'plan', false, Date.now() - started, 0);
      res.json({ success: true, data: { source: 'empty', days: [] } });
      return;
    }

    const placeMap = new Map(activePlaces.map((p) => [p.id, p]));
    let source: 'gemini' | 'fallback' = 'fallback';
    let days = [] as ReturnType<typeof buildFallbackDays>;
    let tokensEst = 0;

    if (GEMINI_FUNCTION_URL && GEMINI_PROXY_TOKEN) {
      try {
        const placeCatalog = activePlaces.map((p) => ({
          id: p.id,
          name: p.name,
          area: p.area,
          category: p.category,
          avg_cost: p.avg_cost,
          open_hours: p.open_hours,
          best_time: p.best_time,
          weather_suitability: p.weather_suitability,
          events: p.events,
        }));

        const prompt = [
          `Bạn là trợ lý du lịch Đà Nẵng - Hội An (Vivu AI). Hãy lập lịch trình ${input.days} ngày cho ${input.people} người.`,
          `Khu vực: ${input.area}. Sở thích: ${input.interests.join(', ') || 'đa dạng'}. Ngân sách tổng: ${input.budget} VNĐ.`,
          input.event && input.event !== 'none' ? `Ưu tiên sự kiện: ${input.event}.` : '',
          input.weatherPreference ? `Thời tiết dự kiến: ${input.weatherPreference}.` : '',
          `CHỈ ĐƯỢC CHỌN place_id từ danh sách JSON sau (tuyệt đối không bịa địa điểm):`,
          JSON.stringify(placeCatalog),
          `Trả về JSON theo đúng cấu trúc:`,
          `{"days":[{"day":1,"area":"danang","items":[{"place_id":"...","time":"07:30 - 08:30","note":"Gợi ý ngắn gọn"}]}]}`,
        ]
          .filter(Boolean)
          .join('\n');

        const gemini = await callGemini([{ text: prompt }]);
        tokensEst = gemini.tokensEst;
        const parsed = parseJsonSafe<{
          days?: Array<{
            day?: number;
            area?: string;
            items?: Array<{ place_id?: string; time?: string; note?: string }>;
          }>;
        }>(gemini.text);

        const validatedDays = (parsed.days || [])
          .map((d, dIdx) => {
            const validItems = (d.items || [])
              .map((it, idx) => {
                const place = it.place_id ? placeMap.get(it.place_id) : undefined;
                if (!place) return null;
                return {
                  id: `${place.id}-${Date.now()}-${dIdx}-${idx}`,
                  place_id: place.id,
                  place,
                  time: typeof it.time === 'string' && it.time.trim() ? it.time.trim() : (TIME_SLOTS[idx] ?? '21:00 - 22:00'),
                  note: typeof it.note === 'string' && it.note.trim() ? it.note.trim() : place.description,
                  est_cost: place.avg_cost * input.people,
                };
              })
              .filter((x): x is NonNullable<typeof x> => x !== null);

            if (!validItems.length) return null;
            const area: 'danang' | 'hoian' =
              d.area === 'hoian' || d.area === 'danang'
                ? d.area
                : validItems[0].place.area;
            return { day: dIdx + 1, area, items: validItems };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);

        if (validatedDays.length > 0) {
          days = validatedDays;
          source = 'gemini';
        }
      } catch {
        // Fallback silently when Gemini key is invalid, rate-limited, or network fails
      }
    }

    if (source === 'fallback') {
      days = buildFallbackDays(input, activePlaces);
    }

    await recordAiLog(userId, 'plan', source === 'gemini', Date.now() - started, tokensEst);
    res.json({ success: true, data: { source, days } });
  })
);

const VISION_FALLBACKS: Record<
  string,
  { title: string; confidence: number; description: string; story: string; howToEat: string; keywords: string[] }
> = {
  miquang: {
    title: 'Mì Quảng Ếch / Tôm Thịt',
    confidence: 95,
    description: 'Đặc sản trứ danh xứ Quảng với sợi mì vàng nghệ, nước nhưn đậm đà và bánh tráng nướng giòn.',
    story: 'Mì Quảng xuất hiện từ thế kỷ 16 gắn với hành trình mở cõi phương Nam của người Việt.',
    howToEat: 'Trộn đều cùng rau sống Trà Quế, bẻ nhỏ bánh tráng nướng và thêm ớt xanh dầm.',
    keywords: ['mì quảng', 'mi quang', 'bà mua'],
  },
  caolau: {
    title: 'Cao Lầu Hội An',
    confidence: 94,
    description: 'Sợi mì dai đặc trưng trộn từ nước giếng Bá Lễ, ăn kèm thịt xá xíu, tóp mỡ giòn và rau sống.',
    story: 'Món ăn giao thoa văn hóa Việt - Hoa - Nhật tại thương cảng Hội An cổ xưa.',
    howToEat: 'Vắt thêm chanh, trộn đều nước sốt xá xíu đậm đà trước khi thưởng thức.',
    keywords: ['cao lầu', 'cao lau', 'thanh'],
  },
  banhmi: {
    title: 'Bánh Mì Phượng Hội An',
    confidence: 96,
    description: 'Ổ bánh mì vỏ giòn rụm, nhân pate, thịt nướng, chả và nước sốt gia truyền béo ngậy.',
    story: 'Từng được đầu bếp Anthony Bourdain ca ngợi là "bánh mì ngon nhất thế giới".',
    howToEat: 'Nên ăn nóng ngay sau khi mua để giữ trọn độ giòn của vỏ bánh.',
    keywords: ['bánh mì', 'banh mi', 'phượng'],
  },
  caurong: {
    title: 'Cầu Rồng Đà Nẵng',
    confidence: 97,
    description: 'Biểu tượng kiến trúc hiện đại bắc qua sông Hàn, phun lửa và nước vào cuối tuần.',
    story: 'Thiết kế mô phỏng hình tượng rồng thời Lý vươn mình ra biển lớn.',
    howToEat: 'Đứng tại bờ Đông đường Trần Hưng Đạo hoặc phố đi bộ Bạch Đằng lúc 21h thứ 6-CN.',
    keywords: ['cầu rồng', 'cau rong', 'sông hàn'],
  },
  chuacau: {
    title: 'Chùa Cầu (Lai Viễn Kiều)',
    confidence: 96,
    description: 'Di tích biểu tượng hơn 400 năm tuổi nằm giữa lòng Phố cổ Hội An.',
    story: 'Do các thương nhân Nhật Bản xây dựng từ thế kỷ 17 để trấn yểm thủy quái.',
    howToEat: 'Thời điểm chụp ảnh đẹp nhất là sáng sớm (6h30-8h) hoặc tối khi phố cổ lên đèn.',
    keywords: ['chùa cầu', 'chua cau', 'hội an'],
  },
};

function findMatchedPlace(places: Place[], matchedId?: string, keywords: string[] = []): Place | null {
  if (matchedId) {
    const exact = places.find((p) => p.id === matchedId);
    if (exact) return exact;
  }
  const lowered = keywords.map((k) => k.toLowerCase()).filter(Boolean);
  for (const kw of lowered) {
    const found = places.find(
      (p) =>
        p.name.toLowerCase().includes(kw) ||
        p.description.toLowerCase().includes(kw) ||
        p.tags.some((t) => t.toLowerCase().includes(kw))
    );
    if (found) return found;
  }
  return null;
}

/**
 * POST /api/ai/vision
 * Nhận ảnh base64 -> gọi Gemini Vision API nhận diện món ăn/địa danh -> đối chiếu bảng places.
 */
router.post(
  '/vision',
  asyncRoute(async (req, res) => {
    const started = Date.now();
    const userId = optionalUserId(req);
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

    const rawImage = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const sampleKey = typeof body.sampleKey === 'string' ? body.sampleKey.trim() : 'miquang';
    if (!rawImage && !body.sampleKey) {
      throw new HttpError(400, 'Vui lòng cung cấp ảnh (imageBase64) hoặc mẫu quét.');
    }

    let mimeType = typeof body.mimeType === 'string' && body.mimeType.startsWith('image/')
      ? body.mimeType
      : 'image/jpeg';
    let cleanBase64 = rawImage;
    const dataUriMatch = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/.exec(rawImage);
    if (dataUriMatch) {
      mimeType = dataUriMatch[1];
      cleanBase64 = dataUriMatch[2];
    }
    if (cleanBase64.length > 8 * 1024 * 1024) {
      throw new HttpError(413, 'Ảnh quá lớn (tối đa 8MB).');
    }

    const activePlaces = await prisma.place.findMany({ where: { is_active: true } });
    let source: 'gemini' | 'fallback' = 'fallback';
    let tokensEst = 0;

    const sample = !cleanBase64 ? VISION_FALLBACKS[sampleKey] : undefined;
    let result = {
      title: sample?.title ?? 'Unable to recognize this image',
      confidence: sample?.confidence ?? 0,
      description: sample?.description ?? 'Try again with a clearer, well-lit image.',
      story: sample?.story ?? '',
      howToEat: sample?.howToEat ?? '',
      matchedPlace: sample ? findMatchedPlace(activePlaces, undefined, sample.keywords) : null,
    };

    if (cleanBase64 && GEMINI_FUNCTION_URL && GEMINI_PROXY_TOKEN) {
      try {
        const placeHints = activePlaces.map((p) => ({
          id: p.id,
          name: p.name,
          area: p.area,
          category: p.category,
          tags: p.tags,
        }));
        const prompt = [
          'Bạn là chuyên gia ẩm thực và du lịch Đà Nẵng - Hội An (Vivu AI).',
          'Hãy nhận diện món ăn hoặc địa danh trong ảnh, viết mô tả ngắn gọn, câu chuyện văn hóa, mẹo thưởng thức/tham quan và chọn 1 địa điểm phù hợp nhất trong danh sách sau:',
          JSON.stringify(placeHints),
          'Trả về JSON đúng định dạng:',
          '{"title":"...","confidence":95,"description":"...","story":"...","howToEat":"...","matchedPlaceId":"...","keywords":["..."]}',
        ].join('\n');

        const gemini = await callGemini([
          { text: prompt },
          { inlineData: { mimeType, data: cleanBase64 } },
        ]);
        tokensEst = gemini.tokensEst;
        const parsed = parseJsonSafe<{
          title?: string;
          confidence?: number;
          description?: string;
          story?: string;
          howToEat?: string;
          matchedPlaceId?: string;
          keywords?: string[];
        }>(gemini.text);

        if (parsed.title) {
          result = {
            title: parsed.title,
            confidence: Math.min(99, Math.max(50, Math.round(Number(parsed.confidence) || 90))),
            description: parsed.description || result.description,
            story: parsed.story || result.story,
            howToEat: parsed.howToEat || result.howToEat,
            matchedPlace: findMatchedPlace(
              activePlaces,
              parsed.matchedPlaceId,
              Array.isArray(parsed.keywords) ? parsed.keywords : [parsed.title]
            ),
          };
          source = 'gemini';
        }
      } catch {
        // Fallback when Gemini fails or quota exceeded
      }
    }

    await recordAiLog(userId, 'vision', source === 'gemini', Date.now() - started, tokensEst);
    res.json({ success: true, data: { source, ...result } });
  })
);

export default router;
