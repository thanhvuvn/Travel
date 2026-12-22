import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { HttpError } from './http';

export const uploadDir = resolve(process.env.PLACE_UPLOAD_DIR || 'var/place-images');
export async function storePhoto(input: string): Promise<string> {
  if (!input.startsWith('data:')) return input;
  const match = /^data:image\/(jpeg|png|webp);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(input);
  if (!match || match[2].length > 4_194_304) throw new HttpError(400, 'Ảnh không hợp lệ hoặc vượt quá 3 MB.');
  const bytes = Buffer.from(match[2], 'base64');
  const type = match[1];
  const valid = type === 'jpeg' ? bytes.subarray(0, 3).toString('hex') === 'ffd8ff'
    : type === 'png' ? bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
    : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (!valid) throw new HttpError(400, 'Nội dung ảnh không khớp định dạng.');
  const filename = createHash('sha256').update(bytes).digest('hex') + '.' + type;
  const project = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key && !project) {
    await mkdir(uploadDir, { recursive: true });
    await writeFile(resolve(uploadDir, filename), bytes, { flag: 'wx' }).catch(error => {
      if (error.code !== 'EEXIST') throw error;
    });
    return '/api/place-images/' + filename;
  }
  if (!key || !project || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(project)) {
    throw new HttpError(503, 'Kiểm tra cấu hình Supabase Storage trên máy chủ.');
  }
  const path = 'place-images/' + filename;
  const response = await fetch(project + '/storage/v1/object/' + path, {
    method: 'POST', body: bytes, redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'image/' + type, 'x-upsert': 'true' },
  });
  if (!response.ok) throw new HttpError(502, 'Không thể lưu ảnh vào bucket place-images.');
  return project + '/storage/v1/object/public/' + path;
}
