import { audit, logged, rejectionReason } from '../lib/activity';
import { storePhoto } from '../lib/placeImages';
import { HttpError } from '../lib/http';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { Router } from 'express';
import { Area, ReviewStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';

const router = Router();

const DEFAULT_SUGGESTION_IMAGE =
  'https://raw.githubusercontent.com/thanhvuvn/Travel/main/backend/public/images/dn07.jpg';

const MAX_SUGGESTION_IMAGE_LENGTH = 3_500_000;

const sanitizeSuggestionImage = (raw: unknown): string | null | 'invalid' => {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string') return 'invalid';
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > MAX_SUGGESTION_IMAGE_LENGTH) return 'invalid';
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return trimmed;
  }
  return 'invalid';
};

const formatSuggestion = (s: {
  id: string;
  name: string;
  area: Area;
  category: string;
  note: string;
  image: string | null;
  lat: number | null;
  lng: number | null;
  user_name: string;
  status: ReviewStatus;
  created_at: Date;
}) => ({
  id: s.id,
  name: s.name,
  area: s.area,
  category: s.category,
  note: s.note,
  image: s.image ?? null,
  lat: s.lat,
  lng: s.lng,
  user_name: s.user_name,
  status: s.status,
  created_at: s.created_at.toISOString().slice(0, 10),
});

/** GET /api/suggestions?status=... */
router.get('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const status = typeof req.query.status === 'string' ? (req.query.status as ReviewStatus) : undefined;
    const suggestions = await prisma.placeSuggestion.findMany({
      where: status ? { status } : undefined,
      orderBy: { created_at: 'desc' },
    });

    res.json({ success: true, data: suggestions.map(formatSuggestion) });
  } catch (err) {
    console.error('[GET /api/suggestions]', err);
    res.status(500).json({ success: false, message: 'Không thể tải danh sách đề xuất.' });
  }
});

/** POST /api/suggestions */
router.post('/', requireAuth, async (req, res) => {
  try {
    const { name, area, category, note, image, lat, lng } = req.body ?? {};
    const user_name = res.locals.user.name;

    if (typeof name !== 'string' || !name.trim() || name.length>150 || !['danang','hoian'].includes(area) ||
        !['food','beach','checkin','culture','cafe'].includes(category) || (note != null && (typeof note !== 'string' || note.length>2000)) ||
        (lat == null) !== (lng == null) || (lat != null && (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180))) {
      res.status(400).json({ success: false, message: 'Thiếu tên quán, khu vực (danang/hoian) hoặc danh mục.' });
      return;
    }

    const cleanImage = sanitizeSuggestionImage(image);
    if (cleanImage === 'invalid') {
      res.status(400).json({
        success: false,
        message: 'Ảnh đính kèm không hợp lệ hoặc vượt quá dung lượng cho phép (tối đa ~2.5MB).',
      });
      return;
    }

    const created = await prisma.placeSuggestion.create({
      data: {
        user_id: res.locals.user.id,
        user_name: String(user_name || 'Du khách').trim(),
        name: String(name).trim(),
        area: area as Area,
        category: String(category),
        note: String(note || '').trim(),
        image: cleanImage,
        lat: typeof lat === 'number' ? lat : null,
        lng: typeof lng === 'number' ? lng : null,
        status: 'pending',
      },
    });

    res.status(201).json({ success: true, data: formatSuggestion(created) });
  } catch (err) {
    console.error('[POST /api/suggestions]', err);
    res.status(500).json({ success: false, message: 'Không thể gửi đề xuất địa điểm.' });
  }
});

/** PATCH /api/suggestions/:id/approve -> Duyệt đề xuất và tự thêm Place ở trạng thái tạm ẩn (is_active = false) */
router.patch('/:id/approve', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const suggestion = await prisma.placeSuggestion.findUnique({ where: { id } });

    if (!suggestion) {
      res.status(404).json({ success: false, message: 'Không tìm thấy đề xuất này.' });
      return;
    }

    const center =
      suggestion.area === 'danang'
        ? { lat: 16.0612, lng: 108.2198 }
        : { lat: 15.8771, lng: 108.326 };

    const image = await storePhoto(suggestion.image || DEFAULT_SUGGESTION_IMAGE);
    const [updatedSuggestion, createdPlace] = await prisma.$transaction([
      prisma.placeSuggestion.update({
        where: { id, status: { not: 'approved' } },
        data: { status: 'approved' },
      }),
      prisma.place.create({
        data: {
          area: suggestion.area,
          name: suggestion.name,
          type: 'Địa điểm do người dùng đề xuất',
          category: suggestion.category,
          lat: suggestion.lat ?? center.lat,
          lng: suggestion.lng ?? center.lng,
          description: suggestion.note || 'Địa điểm do người dùng đề xuất, đang chờ Admin bổ sung thông tin.',
          image,
          avg_cost: 0,
          open_hours: 'Chưa cập nhật',
          tags: ['người dùng đề xuất'],
          is_active: false,
        },
      }),
      audit(prisma, res, 'Duyệt đề xuất', id, suggestion.name),
    ]);

    res.json({
      success: true,
      data: {
        suggestion: formatSuggestion(updatedSuggestion),
        place: createdPlace,
      },
    });
  } catch (err) {
    if (err instanceof HttpError) { res.status(err.status).json({ success: false, message: err.message }); return; }
    if ((err as { code?: string }).code === 'P2025') {
      res.status(409).json({ success: false, message: 'Đề xuất đã được xử lý. Vui lòng tải lại.' });
      return;
    }
    console.error('[PATCH /api/suggestions/:id/approve]', err);
    res.status(500).json({ success: false, message: 'Không thể phê duyệt đề xuất.' });
  }
});

/** PATCH /api/suggestions/:id/reject */
router.patch('/:id/reject', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const reason = rejectionReason(req.body?.reason);
    const updated = await logged(res, 'Từ chối đề xuất', tx => tx.placeSuggestion.update({
      where: { id, status: 'pending' },
      data: { status: 'rejected' },
    }), reason);

    res.json({ success: true, data: formatSuggestion(updated) });
  } catch (err) {
    if (err instanceof HttpError) { res.status(err.status).json({ success: false, message: err.message }); return; }
    if ((err as { code?: string }).code === 'P2025') {
      res.status(409).json({ success: false, message: 'Đề xuất đã được xử lý. Vui lòng tải lại.' });
      return;
    }
    console.error('[PATCH /api/suggestions/:id/reject]', err);
    res.status(500).json({ success: false, message: 'Không thể từ chối đề xuất.' });
  }
});

export default router;
