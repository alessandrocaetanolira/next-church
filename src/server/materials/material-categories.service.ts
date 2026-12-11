import type { PrismaClient } from '@/generated/prisma-tenant';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/http/errors';

function categoryName(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 80) {
    throw new ValidationError('Informe um nome de categoria com até 80 caracteres.');
  }
  return value.trim();
}

export class MaterialCategoriesService {
  constructor(private readonly db: PrismaClient) {}

  async list() {
    const rows = await this.db.$queryRaw<{ name: string }[]>`SELECT "name" FROM "MaterialCategory" ORDER BY "name"`;
    return rows.map(({ name }) => name);
  }

  async create(input: unknown) {
    const name = categoryName((input as { name?: unknown } | null)?.name);
    const count = await this.db.$executeRaw`INSERT INTO "MaterialCategory" ("name") VALUES (${name}) ON CONFLICT("name") DO NOTHING`;
    if (count === 0) throw new ConflictError('Já existe uma categoria com esse nome.');
    return { name };
  }

  async change(input: unknown) {
    const body = (input ?? {}) as { action?: unknown; currentName?: unknown; name?: unknown };
    const current = categoryName(body.currentName);
    if (body.action !== 'rename' && body.action !== 'delete') throw new ValidationError('Ação de categoria inválida.');
    const next = body.action === 'rename' ? categoryName(body.name) : null;

    return this.db.$transaction(async (tx) => {
      const [category] = await tx.$queryRaw<{ name: string }[]>`SELECT "name" FROM "MaterialCategory" WHERE "name" = ${current}`;
      if (!category) throw new NotFoundError('Categoria não encontrada.');
      if (next !== null) {
        const [duplicate] = await tx.$queryRaw<{ name: string }[]>`SELECT "name" FROM "MaterialCategory" WHERE "name" = ${next}`;
        if (duplicate && duplicate.name !== category.name) throw new ConflictError('Já existe uma categoria com esse nome.');
        await tx.$executeRaw`UPDATE "MaterialCategory" SET "name" = ${next} WHERE "name" = ${category.name}`;
        await tx.$executeRaw`UPDATE "Material" SET "category" = ${next}, "updatedAt" = ${new Date().toISOString()} WHERE TRIM("category") = ${category.name} COLLATE NOCASE AND "deletedAt" IS NULL`;
      } else {
        const [used] = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Material" WHERE TRIM("category") = ${category.name} COLLATE NOCASE AND "deletedAt" IS NULL LIMIT 1`;
        if (used) throw new ConflictError('Mova os materiais desta categoria antes de excluí-la.');
        await tx.$executeRaw`DELETE FROM "MaterialCategory" WHERE "name" = ${category.name}`;
      }
      return { success: true };
    });
  }
}
