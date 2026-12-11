import type { PrismaClient as TenantPrismaClient } from '@/generated/prisma-tenant';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/http/errors';
import type { TenantDatabase } from '@/infra/database/tenant-transaction';
import type { MaterialScope } from './materials.policy';

async function resolveCategory(db: TenantDatabase, name: string) {
  const [category] = await db.$queryRaw<{ name: string }[]>`SELECT "name" FROM "MaterialCategory" WHERE "name" = ${name}`;
  if (!category) throw new ValidationError('A categoria informada não está disponível. Atualize a lista de categorias.');
  return category.name;
}

export class MaterialsRepository {
  constructor(private readonly prisma: TenantPrismaClient) {}

  list(teamIds?: string[]) {
    return this.prisma.material.findMany({
      where: { deletedAt: null, ...(teamIds ? { OR: [{ teamId: null }, { teamId: { in: teamIds } }] } : {}) },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  findById(id: string) {
    return this.prisma.material.findFirst({ where: { id, deletedAt: null } });
  }

  create(data: { id: string; name: string; category: string; quantity: number; minQuantity: number; unit: string }) {
    return this.prisma.$transaction(async (tx) => {
      const category = await resolveCategory(tx, data.category);
      return tx.material.create({ data: { ...data, category } });
    });
  }

  update(id: string, data: { name?: string; category?: string; quantity?: number; minQuantity?: number; unit?: string; teamId?: string | null }) {
    const where = { id, deletedAt: null };
    const enteredCategory = data.category;
    if (enteredCategory === undefined) return this.prisma.material.update({ where, data });
    return this.prisma.$transaction(async (tx) => {
      const category = await resolveCategory(tx, enteredCategory);
      return tx.material.update({ where, data: { ...data, category } });
    });
  }

  async moveStock(id: string, delta: number, scope: MaterialScope) {
    const where = { id, deletedAt: null, ...(scope.hasGlobalAccess ? {} : { OR: [{ teamId: null }, { teamId: { in: scope.accessibleTeamIds } }] }) };
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.material.updateMany({
        where: { ...where, quantity: delta < 0 ? { gte: -delta } : { lte: 2_147_483_647 - delta } },
        data: { quantity: { increment: delta } },
      });
      const material = await tx.material.findFirst({ where });
      if (!material) throw new NotFoundError('Material não encontrado.');
      if (result.count !== 1) throw new ConflictError(delta < 0 ? 'Estoque insuficiente para essa baixa.' : 'A quantidade ultrapassa o limite do estoque.');
      return material;
    });
  }

  softDelete(id: string) {
    return this.prisma.material.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  async findTeamId(id: string) {
    const material = await this.prisma.material.findUnique({ where: { id }, select: { teamId: true } });
    return material?.teamId ?? null;
  }
}
