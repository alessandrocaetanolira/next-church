import type { TenantDatabase } from '@/infra/database/tenant-transaction';
import { hasActionPermission } from '@/lib/access-control';

type Shift = {
  id: string; teamId: string | null; openedAt: Date; revision: number;
};
type Team = { id: string; name: string };
type User = {
  id: string; name: string; email: string; role: string; permissions: string | null;
};

export class CanteenShiftRepository {
  constructor(private readonly db: TenantDatabase) {}

  async active() {
    const [shift] = await this.db.$queryRaw<Shift[]>`
      SELECT "id", "teamId", "openedAt", "revision" FROM "CanteenShift" WHERE "closedAt" IS NULL
    `;
    return shift ?? null;
  }

  teams() {
    return this.db.$queryRaw<Team[]>`
      SELECT "id", "name" FROM "Group" WHERE "type" = 'team' AND "active" = 1 AND "deletedAt" IS NULL
      UNION ALL
      SELECT t."id", t."name" FROM "Team" t WHERE t."deletedAt" IS NULL
        AND NOT EXISTS (SELECT 1 FROM "Group" g WHERE g."id" = t."id")
      ORDER BY "name"
    `;
  }

  async candidates() {
    const users = await this.db.$queryRaw<(User & { teamIds: string })[]>`
      SELECT u."id", u."name", u."email", u."role", u."permissions",
        CASE WHEN m."active" = 1 AND m."approved" = 1 AND m."deletedAt" IS NULL THEN
          COALESCE(m."teamIds", '') || ',' || COALESCE(
            (SELECT GROUP_CONCAT(gm."groupId") FROM "GroupMember" gm WHERE gm."memberId" = m."id" AND gm."deletedAt" IS NULL), '')
        ELSE '' END AS "teamIds"
      FROM "User" u LEFT JOIN "Member" m ON m."id" = u."linkedMemberId"
      WHERE u."active" = 1 AND u."deletedAt" IS NULL ORDER BY u."name", u."id"
    `;
    return users.flatMap((user) => {
      const canOperate = hasActionPermission(user, 'canteen', 'operate');
      if (!canOperate && !hasActionPermission(user, 'canteen', 'sell')) return [];
      return [{ id: user.id, name: user.name, canOperate, teamIds: [...new Set(user.teamIds.split(',').map((id) => id.trim()).filter(Boolean))] }];
    });
  }

  async memberIds(shiftId: string) {
    const members = await this.db.$queryRaw<{ userId: string }[]>`
      SELECT "userId" FROM "CanteenShiftMember" WHERE "shiftId" = ${shiftId}
    `;
    return members.map(({ userId }) => userId);
  }

  recentChanges(offset: number, limit: number) {
    return this.db.$queryRaw<{ shiftId: string; revision: number; action: 'open' | 'edit' | 'close'; actorName: string; roster: string; createdAt: Date }[]>`
      SELECT "shiftId", "revision", "action", "actorName", "roster", "createdAt"
      FROM "CanteenShiftChange" ORDER BY "createdAt" DESC, "revision" DESC, "shiftId" DESC LIMIT ${limit} OFFSET ${offset}
    `;
  }

  async operatorEmails() {
    const users = await this.db.$queryRaw<User[]>`
      SELECT u."id", u."name", u."email", u."role", u."permissions"
      FROM "CanteenShift" s
      JOIN "CanteenShiftMember" m ON m."shiftId" = s."id"
      JOIN "User" u ON u."id" = m."userId"
      WHERE s."closedAt" IS NULL AND u."active" = 1 AND u."deletedAt" IS NULL
    `;
    return [...new Set(users.filter((user) => hasActionPermission(user, 'canteen', 'operate')).map(({ email }) => email.trim().toLowerCase()).filter(Boolean))];
  }
}
