import { Prisma } from '@prisma/client';
import { Response } from 'express';
import { HttpError } from './http';
import { prisma } from './prisma';

export function rejectionReason(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 500) {
    throw new HttpError(400, 'Nhập lý do từ chối từ 1 đến 500 ký tự.');
  }
  return value.trim();
}

export function audit(tx: Prisma.TransactionClient, res: Response, action: string, id: string, name: string, reason?: string) {
  const actor = res.locals.user;
  return tx.$executeRaw`INSERT INTO vivu_private.admin_activity
    (actor_id, actor_name, action, target_id, target_name, reason)
    VALUES (${actor.id}, ${actor.name}, ${action}, ${id}, ${name.slice(0, 200)}, ${reason ?? null})`;
}

export function logged<T extends { id: string; name?: string }>(
  res: Response, action: string, change: (tx: Prisma.TransactionClient) => Promise<T>,
  reason?: string, label?: string,
) {
  return prisma.$transaction(async tx => {
    const result = await change(tx);
    await audit(tx, res, action, result.id, label || result.name || result.id, reason);
    return result;
  });
}
