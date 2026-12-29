import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { EXTRA_PLACES } from '../src/data/extraPlaces';

const prisma = new PrismaClient();

async function main() {
  // Only insert destinations. Never restore hidden rows, overwrite edits or seed accounts.
  const existing = await prisma.place.findMany({
    select: { id: true, name: true, area: true },
  });
  const key = (p: { area: string; name: string }) =>
    p.area + ':' + p.name.trim().normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
  const names = new Set(existing.map(key));
  const ids = new Set(existing.map(place => place.id));
  const missing = EXTRA_PLACES.filter(place => !ids.has(place.id) && !names.has(key(place)));
  const { count } = missing.length
    ? await prisma.place.createMany({ data: missing, skipDuplicates: true })
    : { count: 0 };
  console.log(`Đã thêm ${count} địa điểm. Bỏ qua ${EXTRA_PLACES.length - count} điểm đã có.`);
}

main().catch(() => {
  console.error('Không thể thêm địa điểm. Kiểm tra kết nối PostgreSQL, quyền ghi và cấu trúc bảng places.');
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
