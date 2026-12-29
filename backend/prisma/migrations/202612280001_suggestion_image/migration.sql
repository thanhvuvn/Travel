-- Older local databases may already have the field from prisma db push.
ALTER TABLE "suggestions" ADD COLUMN IF NOT EXISTS "image" TEXT;
