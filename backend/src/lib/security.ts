import { createHmac, randomInt } from 'node:crypto';
import { TOTP } from 'otpauth';
import { prisma } from './prisma';
import { jwtSecret } from './auth';
import { HttpError } from './http';

export const security = {
  async revoked(id:string) {
    const rows = await prisma.$queryRaw<{id:string}[]>`SELECT session_id AS id FROM vivu_private.revoked_sessions WHERE session_id=${id} AND expires_at>now()`;
    return rows.length > 0;
  },
  async revoke(id:string, exp:number) {
    await prisma.$executeRaw`INSERT INTO vivu_private.revoked_sessions(session_id,expires_at) VALUES(${id},${new Date(exp*1000)}) ON CONFLICT DO NOTHING`;
    await prisma.$executeRaw`DELETE FROM vivu_private.revoked_sessions WHERE expires_at<=now()`;
  },
  async reserve(key:string, limit:number, seconds:number) {
    const bucket = createHmac('sha256', jwtSecret()).update(key).digest('hex');
    const [row] = await prisma.$queryRaw<{requests:number}[]>`
      INSERT INTO vivu_private.security_limits AS l(bucket,requests,expires_at)
      VALUES (${bucket},1,now()+${seconds}::int * interval '1 second')
      ON CONFLICT (bucket) DO UPDATE SET
        requests=CASE WHEN l.expires_at<=now() THEN 1 ELSE l.requests+1 END,
        expires_at=CASE WHEN l.expires_at<=now() THEN excluded.expires_at ELSE l.expires_at END
      WHERE l.expires_at<=now() OR l.requests<${limit}
      RETURNING requests`;
    if (randomInt(100)===0) await prisma.$executeRaw`DELETE FROM vivu_private.security_limits WHERE expires_at<=now()`;
    return !!row;
  },
};

export function adminSecret(user:{id:string;role:string}) {
  if (user.role!=='admin') return;
  const secrets: Record<string,string> = JSON.parse(process.env.ADMIN_TOTP_SECRETS || '{}');
  const secret = Object.hasOwn(secrets,user.id) ? secrets[user.id] : undefined;
  if (!secret) {
    if (process.env.REQUIRE_ADMIN_2FA === 'true') throw new HttpError(403,'Tài khoản quản trị chưa thiết lập xác thực hai bước.');
    return;
  }
  return secret;
}

export async function verifyAdminFactor(user:{id:string;role:string}, code:unknown) {
  const secret = adminSecret(user);
  if (!secret) return false;
  const totp = new TOTP({secret,algorithm:'SHA1',digits:6,period:30});
  const timestamp = Date.now();
  const delta = typeof code==='string' && /^\d{6}$/.test(code) ? totp.validate({token:code,window:1,timestamp}) : null;
  if (delta===null || !await security.reserve('otp:'+user.id+':'+(Math.floor(timestamp/30000)+delta),1,120))
    throw new HttpError(401,'Cần mã xác thực mới từ ứng dụng Authenticator.');
  return true;
}

