import type { PrismaClient as TenantPrismaClient } from '@/generated/prisma-tenant';
import { serverLogger } from '@/lib/server/logger';

export class PushSubscriptionsRepository {
  constructor(private readonly prisma: TenantPrismaClient) {}

  findUserIdByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email }, select: { id: true } });
  }

  upsert(userId: string, endpoint: string, p256dh: string, auth: string) {
    serverLogger.info('push-server', 'repository executando upsert', { userId, endpoint: endpoint.slice(0, 80), p256dhLength: p256dh.length, authLength: auth.length });
    const now = new Date().toISOString();
    return this.prisma.$executeRawUnsafe(
      `INSERT INTO "PushSubscription" (id, userId, endpoint, p256dh, auth, createdAt, updatedAt)
       VALUES (lower(hex(randomblob(16))), ?, ?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET userId = excluded.userId, p256dh = excluded.p256dh, auth = excluded.auth, updatedAt = excluded.updatedAt`,
      userId, endpoint, p256dh, auth, now, now,
    );
  }

  remove(userId: string, endpoint: string) {
    return this.prisma.$executeRawUnsafe('DELETE FROM "PushSubscription" WHERE userId = ? AND endpoint = ?', userId, endpoint);
  }

  removeMany(ids: string[]) {
    if (!ids.length) return { count: 0 };
    return this.prisma.$executeRawUnsafe(`DELETE FROM "PushSubscription" WHERE id IN (${ids.map(() => '?').join(',')})`, ...ids);
  }

  listByEmails(emails: string[]) {
    if (!emails.length) return [];
    return this.prisma.$queryRawUnsafe<Array<{ id: string; endpoint: string; p256dh: string; auth: string; userEmail: string }>>(
      `SELECT p.id, p.endpoint, p.p256dh, p.auth, lower(trim(u.email)) AS userEmail FROM "PushSubscription" p JOIN "User" u ON u.id = p.userId WHERE lower(trim(u.email)) IN (${emails.map(() => '?').join(',')})`,
      ...emails.map((email) => email.toLowerCase()),
    ).then((subscriptions) => {
      serverLogger.info('push-server', 'subscriptions listadas', { emails, count: subscriptions.length });
      return subscriptions;
    });
  }
}
