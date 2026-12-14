import crypto from 'crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import { publicUserSelect, signToken } from '../lib/auth';
import { asyncRoute, HttpError } from '../lib/http';
import { requireAuth } from '../middleware/auth';

const router = Router();
function credentials(body: any) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body?.password;
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Email không hợp lệ.');
  if (typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password) > 72)
    throw new HttpError(400, 'Mật khẩu cần ít nhất 6 ký tự và tối đa 72 bytes.');
  return { email, password };
}
router.post('/register', asyncRoute(async (req, res) => {
  const { email, password } = credentials(req.body);
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (name.length < 2 || name.length > 100) throw new HttpError(400, 'Họ tên cần từ 2 đến 100 ký tự.');
  if (await prisma.user.findUnique({ where: { email } })) throw new HttpError(409, 'Email đã được sử dụng.');
  const user = await prisma.user.create({
    data: { name, email, password_hash: await bcrypt.hash(password, 12) }, select: publicUserSelect,
  });
  res.status(201).json({ success: true, data: { user, token: signToken(user.id) } });
}));
router.post('/login', asyncRoute(async (req, res) => {
  const { email, password } = credentials(req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !await bcrypt.compare(password, user.password_hash)) throw new HttpError(401, 'Email hoặc mật khẩu không đúng.');
  if (user.is_locked) throw new HttpError(403, 'Tài khoản đã bị khóa.');
  const { password_hash: _password, ...profile } = user;
  res.json({ success: true, data: { user: profile, token: signToken(user.id) } });
}));

interface GoogleProfile {
  email: string;
  name: string;
}

async function verifyGoogleCredentials(idToken?: string, accessToken?: string): Promise<GoogleProfile> {
  const allowedClientIds = (process.env.GOOGLE_CLIENT_ID || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

  if (idToken) {
    const resp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    if (!resp.ok) throw new HttpError(401, 'Google ID token không hợp lệ hoặc đã hết hạn.');
    const info = (await resp.json()) as { email?: string; email_verified?: string | boolean; name?: string; aud?: string };
    const verified = info.email_verified === true || info.email_verified === 'true';
    if (!verified || !info.email) throw new HttpError(401, 'Tài khoản Google chưa xác minh email.');
    if (allowedClientIds.length > 0 && (!info.aud || !allowedClientIds.includes(info.aud))) {
      throw new HttpError(401, 'Google token không khớp Client ID của hệ thống.');
    }
    return {
      email: info.email.trim().toLowerCase(),
      name: (info.name || info.email.split('@')[0]).trim().slice(0, 100),
    };
  }

  if (accessToken) {
    const resp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!resp.ok) throw new HttpError(401, 'Google access token không hợp lệ hoặc đã hết hạn.');
    const info = (await resp.json()) as { email?: string; email_verified?: boolean; name?: string };
    if (!info.email_verified || !info.email) throw new HttpError(401, 'Tài khoản Google chưa xác minh email.');
    return {
      email: info.email.trim().toLowerCase(),
      name: (info.name || info.email.split('@')[0]).trim().slice(0, 100),
    };
  }

  throw new HttpError(400, 'Thiếu Google token xác thực.');
}

router.post('/google', asyncRoute(async (req, res) => {
  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  const accessToken = typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
  const profile = await verifyGoogleCredentials(idToken || undefined, accessToken || undefined);

  let user = await prisma.user.findUnique({ where: { email: profile.email }, select: publicUserSelect });
  if (!user) {
    user = await prisma.user.create({
      data: {
        name: profile.name.length >= 2 ? profile.name : 'Du khách Google',
        email: profile.email,
        password_hash: `!google!${crypto.randomBytes(32).toString('hex')}`,
      },
      select: publicUserSelect,
    });
  } else if (user.is_locked) {
    throw new HttpError(403, 'Tài khoản đã bị khóa.');
  }

  res.json({ success: true, data: { user, token: signToken(user.id) } });
}));

router.get('/me', requireAuth, (_req, res) => { res.json({ success: true, data: res.locals.user }); });
export default router;
