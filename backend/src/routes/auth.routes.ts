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

async function upsertGoogleUser(profile: GoogleProfile) {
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
  return user;
}

async function verifySupabasePkceCode(authCode: string, codeVerifier: string): Promise<GoogleProfile> {
  if (!/^[0-9a-fA-F-]{20,64}$/.test(authCode) || codeVerifier.length < 32 || codeVerifier.length > 200) {
    throw new HttpError(400, 'Mã xác thực PKCE không hợp lệ.');
  }
  const computedChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const rows = await prisma.$queryRawUnsafe<
    Array<{
      flow_id: string;
      code_challenge: string | null;
      method: string | null;
      email: string | null;
      full_name: string | null;
    }>
  >(
    `SELECT fs.id::text AS flow_id,
            fs.code_challenge,
            fs.code_challenge_method::text AS method,
            au.email,
            COALESCE(au.raw_user_meta_data->>'full_name', au.raw_user_meta_data->>'name', '') AS full_name
       FROM auth.flow_state fs
       JOIN auth.users au ON au.id = fs.user_id
      WHERE fs.auth_code = $1
      LIMIT 1`,
    authCode
  );

  const row = rows[0];
  if (!row || !row.email) {
    throw new HttpError(401, 'Mã đăng nhập Google không tồn tại hoặc đã hết hạn.');
  }
  const expected = row.code_challenge || '';
  const valid =
    row.method === 'plain' ? expected === codeVerifier : expected === computedChallenge;
  if (!valid) {
    throw new HttpError(401, 'Xác thực PKCE không khớp.');
  }

  // Xóa mã một lần sau khi đổi thành công
  await prisma.$executeRawUnsafe('DELETE FROM auth.flow_state WHERE id = $1::uuid', row.flow_id).catch(() => {});

  const email = row.email.trim().toLowerCase();
  const name = (row.full_name || email.split('@')[0]).trim().slice(0, 100);
  return { email, name };
}

router.post('/google', asyncRoute(async (req, res) => {
  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  const accessToken = typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
  const authCode = typeof req.body?.authCode === 'string' ? req.body.authCode.trim() : '';
  const codeVerifier = typeof req.body?.codeVerifier === 'string' ? req.body.codeVerifier.trim() : '';

  const profile =
    authCode && codeVerifier
      ? await verifySupabasePkceCode(authCode, codeVerifier)
      : await verifyGoogleCredentials(idToken || undefined, accessToken || undefined);
  const user = await upsertGoogleUser(profile);
  res.json({ success: true, data: { user, token: signToken(user.id) } });
}));

const pendingMobileGoogleLogins = new Map<string, { accessToken?: string; sessionToken?: string; error?: string; expiresAt: number }>();

function cleanupPendingGoogleLogins() {
  const now = Date.now();
  for (const [k, v] of pendingMobileGoogleLogins.entries()) {
    if (v.expiresAt < now) pendingMobileGoogleLogins.delete(k);
  }
}

function decodeAppUrl(hex: string): string {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length > 1000) return '';
  const url = Buffer.from(hex, 'hex').toString('utf8');
  return /^(exp|exps|vivuai):\/\//i.test(url) ? url : '';
}

// Supabase redirect về đây (URL không có query) -> trang tự chuyển ngay về app Expo kèm token, không cần bấm X
router.get('/google/bridge/cb/:appHex', (req, res) => {
  const appHex = String(req.params.appHex || '');
  const appUrl = decodeAppUrl(appHex);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  // Trang trung gian siêu nhẹ: đọc token trong #hash rồi chuyển sang /go (HTTP 302 về app). Chrome chỉ cho mở exp:// qua redirect của server.
  res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>
<style>html,body{margin:0;height:100%;background:#fff}</style></head><body><script>
(function(){
  var p = new URLSearchParams((location.hash||'').replace(/^#/,'') || (location.search||'').replace(/^\\?/,''));
  var t = p.get('provider_token') || '';
  var e = p.get('error_description') || p.get('error') || '';
  location.replace('/api/auth/google/bridge/go?app=' + ${JSON.stringify(appUrl ? appHex : '')} + '&t=' + encodeURIComponent(t) + '&e=' + encodeURIComponent(e));
})();
</script></body></html>`);
});

// Xác thực Google token, LƯU USER VÀO SUPABASE, ký JWT rồi 302 thẳng về app (tab trình duyệt tự đóng)
router.get('/google/bridge/go', async (req, res) => {
  cleanupPendingGoogleLogins();
  const appUrl = decodeAppUrl(typeof req.query.app === 'string' ? req.query.app : '');
  const providerToken = typeof req.query.t === 'string' ? req.query.t.trim() : '';
  let errorMsg = typeof req.query.e === 'string' ? req.query.e.trim() : '';
  let sessionToken = '';

  if (!errorMsg && providerToken) {
    try {
      const profile = await verifyGoogleCredentials(undefined, providerToken);
      const user = await upsertGoogleUser(profile);
      sessionToken = signToken(user.id);
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Đăng nhập Google thất bại.';
    }
  } else if (!errorMsg) {
    errorMsg = 'Không nhận được Google token.';
  }

  pendingMobileGoogleLogins.set('latest', {
    sessionToken: sessionToken || undefined,
    error: errorMsg || undefined,
    expiresAt: Date.now() + 2 * 60 * 1000,
  });

  if (appUrl) {
    const fragment = sessionToken
      ? `vivu_token=${encodeURIComponent(sessionToken)}`
      : `auth_error=${encodeURIComponent(errorMsg)}`;
    res.redirect(302, `${appUrl}#${fragment}`);
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<p style="font-family:sans-serif;text-align:center;margin-top:40vh">${sessionToken ? 'Đăng nhập thành công, hãy quay lại ứng dụng.' : 'Lỗi: ' + errorMsg.replace(/</g, '&lt;')}</p>`);
});

router.get('/google/bridge', (req, res) => {
  const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
  const hostIp = req.hostname && req.hostname !== 'localhost' ? req.hostname : '192.168.1.11';
  if (code) {
    res.redirect(302, `exp://${hostIp}:8081/--/auth/callback?code=${encodeURIComponent(code)}`);
    return;
  }
  const sid =
    typeof req.query.sid === 'string' && req.query.sid.trim()
      ? req.query.sid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
      : 'latest';
  const appUrl = typeof req.query.app === 'string' && /^(exp|vivuai):\/\//i.test(req.query.app) ? req.query.app : '';
  sendBridgePage(res, sid, appUrl);
});

function sendBridgePage(res: import('express').Response, sid: string, appUrl: string) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Vivu AI — Đăng nhập Google</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #F1F5F9; color: #0F172A; padding: 20px; box-sizing: border-box; }
    .card { background: #fff; border-radius: 20px; padding: 28px 24px; max-width: 360px; width: 100%; text-align: center; box-shadow: 0 10px 30px rgba(15,23,42,0.08); }
    .icon { font-size: 42px; margin-bottom: 12px; }
    h2 { margin: 0 0 8px; font-size: 19px; }
    p { margin: 0 0 18px; font-size: 14px; color: #475569; line-height: 1.5; }
    .btn { display: inline-block; background: #2563EB; color: #fff; text-decoration: none; font-weight: 700; padding: 12px 20px; border-radius: 12px; font-size: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon" id="icon">⏳</div>
    <h2 id="title">Đang quay lại Vivu AI...</h2>
    <p id="desc">Vui lòng chờ trong giây lát.</p>
    <a id="openBtn" class="btn" style="display:none" href="#">Quay lại Vivu AI</a>
  </div>
  <script>
    (async function () {
      const sid = ${JSON.stringify(sid)};
      const appUrl = ${JSON.stringify(appUrl)};
      const rawHash = (window.location.hash || '').replace(/^#/, '');
      const rawQuery = (window.location.search || '').replace(/^\\?/, '');
      const params = new URLSearchParams(rawHash || rawQuery);
      const providerToken = params.get('provider_token') || '';
      const errorDesc = params.get('error_description') || params.get('error') || '';
      const iconEl = document.getElementById('icon');
      const titleEl = document.getElementById('title');
      const descEl = document.getElementById('desc');
      const btnEl = document.getElementById('openBtn');

      // Chuyển thẳng về app ngay lập tức (Expo tự đóng tab trình duyệt)
      if (appUrl && providerToken && !errorDesc) {
        try {
          fetch('/api/auth/google/bridge', {
            method: 'POST',
            keepalive: true,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sid, accessToken: providerToken, error: '' })
          });
        } catch (e) {}
        const target = appUrl + '#provider_token=' + encodeURIComponent(providerToken);
        btnEl.href = target;
        window.location.replace(target);
        setTimeout(function () { btnEl.style.display = 'inline-block'; }, 1500);
        return;
      }

      try {
        await fetch('/api/auth/google/bridge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sid, accessToken: providerToken, error: errorDesc })
        });
      } catch (e) {}

      if (errorDesc || !providerToken) {
        iconEl.textContent = '⚠️';
        titleEl.textContent = 'Đăng nhập chưa thành công';
        descEl.textContent = errorDesc || 'Không nhận được Google token. Hãy đóng cửa sổ này và thử lại.';
        return;
      }

      iconEl.textContent = '✅';
      titleEl.textContent = 'Đăng nhập Google thành công!';
      descEl.textContent = 'Hãy quay lại ứng dụng Vivu AI.';
    })();
  </script>
</body>
</html>`);
}

router.post('/google/bridge', (req, res) => {
  cleanupPendingGoogleLogins();
  const sid =
    typeof req.body?.sid === 'string' && req.body.sid.trim()
      ? req.body.sid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
      : 'latest';
  const accessToken = typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
  const error = typeof req.body?.error === 'string' ? req.body.error.trim() : '';
  const payload = {
    accessToken: accessToken || undefined,
    error: error || undefined,
    expiresAt: Date.now() + 2 * 60 * 1000,
  };
  pendingMobileGoogleLogins.set(sid, payload);
  pendingMobileGoogleLogins.set('latest', payload);
  res.json({ success: true, data: { received: true } });
});

router.get('/google/bridge/:sid', (req, res) => {
  cleanupPendingGoogleLogins();
  const sid = String(req.params.sid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const entry = pendingMobileGoogleLogins.get(sid);
  if (!entry) {
    res.json({ success: true, data: { ready: false } });
    return;
  }
  pendingMobileGoogleLogins.delete(sid);
  res.json({
    success: true,
    data: { ready: true, accessToken: entry.accessToken, sessionToken: entry.sessionToken, error: entry.error },
  });
});

router.get('/me', requireAuth, (_req, res) => { res.json({ success: true, data: res.locals.user }); });
export default router;
