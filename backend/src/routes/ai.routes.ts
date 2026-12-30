import { bridgeInstructions, matchBridgeImage, resolveBridge } from '../lib/bridgeVision';
import { Router, Request } from 'express';
import { optionalAuth, aiQuota } from '../middleware/limits';
import { Place } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { asyncRoute, HttpError } from '../lib/http';
import { ChatGenerationOptions, createChatHandler } from '../lib/chat';

const router = Router();
router.post(['/plan','/chat','/vision'],optionalAuth,aiQuota);

const TIME_SLOTS = [
  '07:30 - 08:30',
  '09:00 - 11:00',
  '12:00 - 13:30',
  '15:00 - 17:00',
  '19:00 - 20:30',
];

function getGeminiConfig() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const model = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const proxyUrl = (process.env.SUPABASE_GEMINI_FUNCTION_URL || '').trim();
  const proxyToken = (process.env.GEMINI_PROXY_TOKEN || '').trim();
  return {
    apiKey,
    model,
    proxyUrl,
    proxyToken,
    enabled: Boolean(apiKey || (proxyUrl && proxyToken)),
  };
}

function optionalUserId(req: Request): string | null {
  return req.res?.locals.user?.id ?? null;
}

async function recordAiLog(
  userId: string | null,
  endpoint: 'plan' | 'vision' | 'chat',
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
  startDate?: string;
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

  const startDate = typeof raw.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.startDate) && Number.isFinite(Date.parse(raw.startDate)) ? raw.startDate : undefined;
  return { startDate, area: area as PlanInput['area'], days, people, interests, budget, event, weatherPreference };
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
        if (input.startDate && p.seasons.length && !p.seasons.includes('all')) {
          const month = new Date(Date.parse(input.startDate) + i * 86400000).getUTCMonth();
          const season = ['winter','spring','summer','autumn'][Math.floor(((month + 1) % 12) / 3)];
          score += p.seasons.includes(season) ? 2 : -2;
        }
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

async function callGemini(parts: unknown[], options?: ChatGenerationOptions): Promise<{ text: string; tokensEst: number }> {
  const cfg = getGeminiConfig();
  if (!cfg.enabled) throw new Error('MISSING_GEMINI_CONFIG');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 28000);
  try {
    if (cfg.apiKey) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;
      const response = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': cfg.apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts }],
          ...(options ? { systemInstruction: { parts: [{ text: options.systemInstruction }] } } : {}),
          generationConfig: { temperature: 0.4, responseMimeType: 'application/json', ...(options ? { responseJsonSchema: options.responseJsonSchema } : {}) },
        }),
      });
      if (!response.ok) {
        throw new Error(`GEMINI_DIRECT_HTTP_${response.status}`);
      }
      const result = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: { totalTokenCount?: number };
      };
      const text = result?.candidates?.[0]?.content?.parts?.find((p) => typeof p.text === 'string')?.text;
      if (!text || !text.trim()) throw new Error('GEMINI_EMPTY_RESPONSE');
      return {
        text,
        tokensEst: result?.usageMetadata?.totalTokenCount ?? 400,
      };
    }

    const response = await fetch(cfg.proxyUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-gemini-proxy-token': cfg.proxyToken,
      },
      body: JSON.stringify({ parts, ...options }),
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

router.post('/chat', asyncRoute(createChatHandler({
  getPlaces: () => prisma.place.findMany({ where: { is_active: true }, orderBy: { id: 'asc' } }),
  generate: callGemini,
  userId: optionalUserId,
  log: (userId, success, ms, tokens) => recordAiLog(userId, 'chat', success, ms, tokens),
})));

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

    if (getGeminiConfig().enabled) {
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
          events: p.events, seasons: p.seasons,
        }));

        const prompt = [
          `Bạn là trợ lý du lịch Đà Nẵng - Hội An (Vivu AI). Hãy lập lịch trình ${input.days} ngày cho ${input.people} người.`,
          `Khu vực: ${input.area}. Sở thích: ${input.interests.join(', ') || 'đa dạng'}. Ngân sách tổng: ${input.budget} VNĐ.`,
          input.startDate ? 'Ngày đi ' + input.startDate + '. Ưu tiên điểm phù hợp với mùa trong seasons.' : '',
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

interface VisionSampleText {
  title: string;
  description: string;
  story: string;
  howToEat: string;
}

const VISION_FALLBACKS: Record<
  string,
  { confidence: number; keywords: string[]; vi: VisionSampleText; en: VisionSampleText }
> = {
  miquang: {
    confidence: 97,
    keywords: ['mì quảng', 'mi quang', 'bà mua'],
    vi: {
      title: 'Mì Quảng Ếch / Tôm Thịt',
      description: 'Đặc sản trứ danh xứ Quảng với sợi mì vàng nghệ, nước nhưn đậm đà và bánh tráng nướng giòn.',
      story: 'Mì Quảng xuất hiện từ thế kỷ 16 gắn với hành trình mở cõi phương Nam của người Việt.',
      howToEat: 'Trộn đều cùng rau sống Trà Quế, bẻ nhỏ bánh tráng nướng và thêm ớt xanh dầm.',
    },
    en: {
      title: 'Quang-Style Turmeric Noodles (Mi Quang)',
      description: 'Iconic Quang specialty featuring turmeric rice noodles, rich savory broth, and crispy sesame rice crackers.',
      story: 'Originating in the 16th century along Central Vietnam trade routes, Mi Quang symbolizes local hospitality.',
      howToEat: 'Toss well with fresh Tra Que herbs, crumble crispy sesame crackers on top, and bite a green chili.',
    },
  },
  caolau: {
    confidence: 96,
    keywords: ['cao lầu', 'cao lau', 'thanh'],
    vi: {
      title: 'Cao Lầu Hội An',
      description: 'Sợi mì dai đặc trưng trộn từ nước giếng Bá Lễ, ăn kèm thịt xá xíu, tóp mỡ giòn và rau sống.',
      story: 'Món ăn giao thoa văn hóa Việt - Hoa - Nhật tại thương cảng Hội An cổ xưa.',
      howToEat: 'Vắt thêm chanh, trộn đều nước sốt xá xíu đậm đà trước khi thưởng thức.',
    },
    en: {
      title: 'Hoi An Cao Lau Noodles',
      description: 'Chewy ash-cured noodles crafted with Ba Le well water, topped with char siu pork, crispy crackers, and herbs.',
      story: 'A culinary fusion of Vietnamese, Chinese, and Japanese heritage from the ancient Hoi An trading port.',
      howToEat: 'Squeeze fresh lime and toss thoroughly with the rich char siu glaze before eating.',
    },
  },
  banhtrangthitheo: {
    confidence: 95,
    keywords: ['bánh tráng', 'thịt heo', 'trần'],
    vi: {
      title: 'Bánh Tráng Cuốn Thịt Heo Hai Đầu Da',
      description: 'Thịt heo luộc hai đầu da thái lát mỏng cuốn bánh tráng phơi sương, rau sống và mắm nêm đậm vị.',
      story: 'Món ăn dân dã nổi tiếng khắp Đà Nẵng nhờ nghệ thuật luộc thịt giữ hai đầu lớp mỡ trong veo.',
      howToEat: 'Trải bánh tráng ướt chồng lên bánh tráng khô, xếp rau củ và chấm ngập bát mắm nêm dứa ớt.',
    },
    en: {
      title: 'Two-Skin Pork Rice Paper Rolls',
      description: 'Delicate double-skin boiled pork Belly wrapped in dew-softened rice paper, mountain greens, and pineapple anchovy dip.',
      story: 'A beloved Da Nang specialty celebrated for its skilful pork slicing and bold fermented anchovy sauce.',
      howToEat: 'Layer wet rice paper over dry paper, add herbs & sliced pork, roll tightly, and dip in spicy mam nem.',
    },
  },
  banhmi: {
    confidence: 98,
    keywords: ['bánh mì', 'banh mi', 'phượng'],
    vi: {
      title: 'Bánh Mì Phượng Hội An',
      description: 'Ổ bánh mì vỏ giòn rụm, nhân pate, thịt nướng, chả và nước sốt gia truyền béo ngậy.',
      story: 'Từng được đầu bếp Anthony Bourdain ca ngợi là "bánh mì ngon nhất thế giới".',
      howToEat: 'Nên ăn nóng ngay sau khi mua để giữ trọn độ giòn của vỏ bánh.',
    },
    en: {
      title: 'Banh Mi Phuong Hoi An',
      description: 'Crispy baguette layered with homemade pate, grilled pork, cold cuts, herbs, and signature heirloom sauce.',
      story: 'Praised globally by Chef Anthony Bourdain as "a symphony in a sandwich".',
      howToEat: 'Enjoy warm right after toasting so the crust stays crisp while soaking up the rich sauce.',
    },
  },
  banhmiphuong: {
    confidence: 98,
    keywords: ['bánh mì', 'banh mi', 'phượng'],
    vi: {
      title: 'Bánh Mì Phượng Hội An',
      description: 'Ổ bánh mì vỏ giòn rụm, nhân pate, thịt nướng, chả và nước sốt gia truyền béo ngậy.',
      story: 'Từng được đầu bếp Anthony Bourdain ca ngợi là "bánh mì ngon nhất thế giới".',
      howToEat: 'Nên ăn nóng ngay sau khi mua để giữ trọn độ giòn của vỏ bánh.',
    },
    en: {
      title: 'Banh Mi Phuong Hoi An',
      description: 'Crispy baguette layered with homemade pate, grilled pork, cold cuts, herbs, and signature heirloom sauce.',
      story: 'Praised globally by Chef Anthony Bourdain as "a symphony in a sandwich".',
      howToEat: 'Enjoy warm right after toasting so the crust stays crisp while soaking up the rich sauce.',
    },
  },
  caurong: {
    confidence: 98,
    keywords: ['cầu rồng', 'cau rong', 'sông hàn'],
    vi: {
      title: 'Cầu Rồng Đà Nẵng',
      description: 'Biểu tượng kiến trúc hiện đại bắc qua sông Hàn, phun lửa và nước vào cuối tuần.',
      story: 'Thiết kế mô phỏng hình tượng rồng thời Lý vươn mình ra biển lớn.',
      howToEat: 'Đứng tại bờ Đông đường Trần Hưng Đạo hoặc phố đi bộ Bạch Đằng lúc 21h thứ 7 & CN.',
    },
    en: {
      title: 'Dragon Bridge Da Nang',
      description: 'Modern architectural icon spanning the Han River, breathing fire and water on weekend nights.',
      story: 'Inspired by the Ly Dynasty dragon reaching out toward the East Sea.',
      howToEat: 'Best viewed from Tran Hung Dao promenade or Bach Dang riverside walk at 21:00 on Sat & Sun.',
    },
  },
  chuacau: {
    confidence: 96,
    keywords: ['chùa cầu', 'chua cau', 'hội an'],
    vi: {
      title: 'Chùa Cầu (Lai Viễn Kiều)',
      description: 'Di tích biểu tượng hơn 400 năm tuổi nằm giữa lòng Phố cổ Hội An.',
      story: 'Do các thương nhân Nhật Bản xây dựng từ thế kỷ 17 để trấn yểm thủy quái.',
      howToEat: 'Thời điểm chụp ảnh đẹp nhất là sáng sớm (6h30-8h) hoặc tối khi phố cổ lên đèn.',
    },
    en: {
      title: 'Japanese Covered Bridge (Chua Cau)',
      description: 'Over 400-year-old heritage bridge landmark in the heart of Hoi An Ancient Town.',
      story: 'Constructed by Japanese merchants in the early 17th century to connect trading quarters.',
      howToEat: 'Best photographed early morning (06:30-08:00) or after dusk when lanterns illuminate the river.',
    },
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
    const lang: 'vi' | 'en' = body.lang === 'en' ? 'en' : 'vi';
    if (!rawImage && !body.sampleKey) {
      throw new HttpError(400, 'Vui lòng cung cấp ảnh (imageBase64) hoặc mẫu quét.');
    }

    let mimeType = typeof body.mimeType === 'string' && body.mimeType.startsWith('image/')
      ? body.mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : body.mimeType
      : 'image/jpeg';
    let cleanBase64 = rawImage;
    const dataUriMatch = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/.exec(rawImage);
    if (dataUriMatch) {
      mimeType = dataUriMatch[1];
      cleanBase64 = dataUriMatch[2];
    }
    if (cleanBase64.length > 15 * 1024 * 1024) {
      throw new HttpError(413, 'Ảnh quá lớn (tối đa 15MB).');
    }

    const activePlaces = await prisma.place.findMany({ where: { is_active: true } });
    let source: 'gemini' | 'fallback' = 'fallback';
    let tokensEst = 0;

    const sample = !cleanBase64 ? VISION_FALLBACKS[sampleKey] : undefined;
    const sampleText = sample ? sample[lang] : undefined;
    let result = {
      title:
        sampleText?.title ??
        (lang === 'vi' ? 'Chưa nhận diện được ảnh này' : 'Unable to recognize this image'),
      confidence: sample?.confidence ?? 0,
      description:
        sampleText?.description ??
        (lang === 'vi'
          ? 'Hãy thử lại với ảnh chụp món ăn hoặc danh thắng Đà Nẵng – Hội An rõ nét, đủ sáng hơn.'
          : 'Try again with a clearer, well-lit photo of a Da Nang – Hoi An dish or landmark.'),
      story: sampleText?.story ?? '',
      howToEat: sampleText?.howToEat ?? '',
      matchedPlace: sample ? findMatchedPlace(activePlaces, undefined, sample.keywords) : null,
    };

    if (cleanBase64 && getGeminiConfig().enabled) {
      try {
        const evidence = await matchBridgeImage(Buffer.from(cleanBase64,'base64')).catch(() => null);
        const placeHints = activePlaces.map((p) => ({
          id: p.id,
          name: p.name,
          area: p.area,
          category: p.category,
          tags: p.tags,
        }));
        const prompt = [
          lang === 'vi'
            ? 'Bạn là chuyên gia ẩm thực và du lịch Đà Nẵng - Hội An (Vivu AI). Hãy viết toàn bộ nội dung trả về bằng TIẾNG VIỆT.'
            : 'You are a Da Nang - Hoi An culinary and travel expert (Vivu AI). Write all returned text fields in ENGLISH.',
          'Identify the dish or landmark shown in the photo (if the photo is captured from a screen or phone, ignore screen glare, moire, or browser UI and focus on the main food/landmark). Pay special attention to Central Vietnamese dishes such as Cao Lau (thick brownish chewy noodles, char siu pork slices, crispy square crackers, bean sprouts, dark sauce), Mi Quang (flat yellow/white noodles, shrimp/pork/frog, peanuts, sesame rice cracker), Banh Trang Cuon Thit Heo, Banh Mi Phuong, etc.',
          bridgeInstructions,
          evidence ? 'Near-duplicate of a reference photo in the catalog: ' + evidence.id + '. Check this against visible structure.' : '',
          'Write a concise description, cultural story and local tip. Choose only from this list:',
          JSON.stringify(placeHints),
          'Return strict JSON:',
          '{"title":"...","bridgeFeature":"...","confidence":0,"description":"...","story":"...","howToEat":"...","matchedPlaceId":"...","keywords":["..."]}',
        ].join('\n');

        const gemini = await callGemini([
          { text: prompt },
          { inlineData: { mimeType, data: cleanBase64 } },
        ]);
        tokensEst = gemini.tokensEst;
        const parsed = parseJsonSafe<{
          title?: string;
          confidence?: number;
          bridgeFeature?: string;
          description?: string;
          story?: string;
          howToEat?: string;
          matchedPlaceId?: string;
          keywords?: string[];
        }>(gemini.text);

        const title = typeof parsed.title === 'string' ? parsed.title.trim() : '';
        const confidence = typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
          ? Math.min(100,Math.max(0,Math.round(parsed.confidence))) : 0;
        const bridge = resolveBridge(activePlaces, evidence, title,
          parsed.bridgeFeature || '', parsed.matchedPlaceId || '', lang);
        if (bridge && (evidence || confidence >= 70)) {
          result = {
            ...bridge, confidence: evidence ? Math.round(evidence.score*100) : confidence,
            description: evidence
              ? (lang === 'vi' ? 'Điểm hiển thị là độ tương đồng với ảnh mẫu. ' : 'The score measures similarity to the catalog photo. ') + bridge.description
              : bridge.description,
          };
          source = 'gemini';
        } else if (bridge === undefined && title && confidence > 0) {
          result = {
            title, confidence,
            description: typeof parsed.description === 'string' ? parsed.description : '',
            story: typeof parsed.story === 'string' ? parsed.story : '',
            howToEat: typeof parsed.howToEat === 'string' ? parsed.howToEat : '',
            matchedPlace: findMatchedPlace(
              activePlaces.filter(p => !/^Cầu /i.test(p.name)), parsed.matchedPlaceId,
              Array.isArray(parsed.keywords) ? parsed.keywords.filter(k => typeof k === 'string') : [title]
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
