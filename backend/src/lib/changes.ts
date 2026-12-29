import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { asyncRoute } from './http';

// PostgreSQL updates xmin on every row write, including moderation actions.
// Share one short read across listeners, never hold a DB connection while waiting.
export function changes(admin: boolean) {
  const scope = admin ? Prisma.sql`
    SELECT 'p' k,id,xmin::text v FROM places
    UNION ALL SELECT 'r',id,xmin::text FROM reviews
    UNION ALL SELECT 's',id,xmin::text FROM suggestions
    UNION ALL SELECT 'f',id,xmin::text FROM reports
    UNION ALL SELECT 'u',id,xmin::text FROM users
  ` : Prisma.sql`
    SELECT 'p' k,id,xmin::text v FROM places WHERE is_active
    UNION ALL SELECT 'r',id,xmin::text FROM reviews WHERE status='approved'
  `;
  let pending: Promise<string> | undefined;
  function revision() {
    if (!pending) {
      pending = prisma.$queryRaw<{version:string}[]>`
        SELECT md5(coalesce(string_agg(k || id || ':' || v, ',' ORDER BY k,id),'')) version
        FROM (${scope}) visible
      `.then(rows => rows[0].version).finally(() => {
        setTimeout(() => { pending = undefined; }, 1200).unref();
      });
    }
    return pending;
  }
  return asyncRoute(async (req,res) => {
    const deadline = Date.now() + 18000;
    while (!res.destroyed) {
      const version = await revision();
      if (version !== req.query.since || Date.now() >= deadline) {
        res.json({success:true, data:{version}});
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
  });
}
