import type { PrismaClient } from '@/generated/prisma-tenant';
import { ConflictError, ValidationError } from '@/lib/http/errors';
import { generateId } from '@/lib/id';
import { CanteenOperationRepository } from './operation.repository';
import { CanteenShiftRepository } from './shift.repository';

type Actor = { id: string; name: string; email?: string | null };
type Roster = { team: { id: string; name: string } | null; members: { id: string; name: string }[] };
const HISTORY_PAGE_SIZE = 50;

export class CanteenShiftService {
  constructor(private readonly db: PrismaClient) {}

  async get() {
    const repository = new CanteenShiftRepository(this.db);
    const [active, teams, candidates, historyPage] = await Promise.all([
      repository.active(), repository.teams(), repository.candidates(), this.history(0),
    ]);
    return {
      active: active ? { ...active, memberIds: await repository.memberIds(active.id) } : null,
      teams, candidates, ...historyPage,
    };
  }

  async history(offset: number) {
    const records = await new CanteenShiftRepository(this.db).recentChanges(offset, HISTORY_PAGE_SIZE + 1);
    return {
      history: records.slice(0, HISTORY_PAGE_SIZE).map((change) => ({ ...change, roster: JSON.parse(change.roster) as Roster })),
      nextHistoryOffset: records.length > HISTORY_PAGE_SIZE ? offset + HISTORY_PAGE_SIZE : null,
    };
  }

  async change(input: unknown, actor: Actor) {
    const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
    const { action } = body;
    if (action !== 'open' && action !== 'edit' && action !== 'close') throw new ValidationError('Ação de escala inválida.');
    const selection = body.memberIds;
    if (action !== 'close' && (!Array.isArray(selection) || selection.length > 100 || selection.some((id) => typeof id !== 'string'))) {
      throw new ValidationError('Escolha até 100 pessoas para a escala.');
    }
    const ids = Array.isArray(selection) ? new Set<string>(selection) : new Set<string>();

    return this.db.$transaction(async (tx) => {
      const repository = new CanteenShiftRepository(tx);
      const operation = new CanteenOperationRepository(tx);
      const current = await repository.active();
      if (action === 'open' && (current || (await operation.getStatus()).isOpen)) {
        throw new ConflictError('Já existe um turno aberto. Atualize a escala.');
      }
      if (action !== 'open' && (!current || current.id !== body.shiftId || current.revision !== body.revision)) {
        throw new ConflictError('A escala mudou. Atualize antes de salvar.');
      }

      const shiftId = current?.id ?? generateId();
      const revision = (current?.revision ?? 0) + 1;
      const now = new Date().toISOString();
      let roster: Roster;
      if (action === 'close') {
        const [previous] = await tx.$queryRaw<{ roster: string }[]>`
          SELECT "roster" FROM "CanteenShiftChange" WHERE "shiftId" = ${shiftId} ORDER BY "revision" DESC LIMIT 1
        `;
        roster = previous ? JSON.parse(previous.roster) as Roster : { team: null, members: [] };
        await tx.$executeRaw`
          UPDATE "CanteenShift" SET "closedAt" = ${now}, "closedById" = ${actor.id}, "revision" = ${revision} WHERE "id" = ${shiftId}
        `;
        await operation.setStatus(false, actor.email ?? actor.name);
      } else {
        const [teams, candidates] = await Promise.all([repository.teams(), repository.candidates()]);
        const team = teams.find(({ id }) => id === body.teamId);
        if (!team) throw new ValidationError('Escolha uma equipe ativa da igreja.');
        const members = candidates.filter(({ id }) => ids.has(id));
        if (members.length !== ids.size) throw new ValidationError('Algumas pessoas não têm acesso operacional à Cantina.');
        if (!members.some(({ canOperate }) => canOperate)) throw new ValidationError('Escale pelo menos uma pessoa com permissão para operar pedidos.');
        roster = { team, members: members.map(({ id, name }) => ({ id, name })) };
        if (action === 'open') {
          const status = await operation.setStatus(true, actor.email ?? actor.name);
          await tx.$executeRaw`
            INSERT INTO "CanteenShift" ("id", "openedById", "teamId", "openedAt", "revision")
            VALUES (${shiftId}, ${actor.id}, ${team.id}, ${status.openedAt?.toISOString() ?? now}, ${revision})
          `;
        } else {
          await tx.$executeRaw`
            UPDATE "CanteenShift" SET "teamId" = ${team.id}, "revision" = ${revision} WHERE "id" = ${shiftId}
          `;
          await tx.$executeRaw`DELETE FROM "CanteenShiftMember" WHERE "shiftId" = ${shiftId}`;
        }
        for (const { id } of members) {
          await tx.$executeRaw`INSERT INTO "CanteenShiftMember" ("shiftId", "userId") VALUES (${shiftId}, ${id})`;
        }
      }
      await tx.$executeRaw`
        INSERT INTO "CanteenShiftChange" ("shiftId", "revision", "action", "actorId", "actorName", "roster", "createdAt")
        VALUES (${shiftId}, ${revision}, ${action}, ${actor.id}, ${actor.name}, ${JSON.stringify(roster)}, ${now})
      `;
      return action;
    });
  }
}
