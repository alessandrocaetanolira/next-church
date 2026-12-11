import { inTenantTransaction, type TenantDatabase } from '@/infra/database/tenant-transaction';
import { ConflictError, NotFoundError } from '@/lib/http/errors';
import { generateId } from '@/lib/id';

type PriceChangeActor = { id?: string | null; name: string; reason?: string | null };

type PriceChangeRow = {
  id: string; productId: string; productName: string; previousPrice: number; price: number;
  previousCost: number; cost: number; actorName: string; reason: string | null; createdAt: Date;
};

export class CanteenProductsRepository {
  constructor(private readonly prisma: TenantDatabase) {}

  list() {
    return this.prisma.product.findMany({ where: { deletedAt: null }, orderBy: { name: 'asc' } });
  }

  /** Histórico completo do período no banco do tenant, não a lista operacional limitada a 50 vendas.
   * Arquivar um pedido pronto não desfaz a venda; por isso deletedAt não exclui seu histórico. */
  listConfirmedSaleItems(from: Date, to: Date) {
    return this.prisma.sale.findMany({
      where: {
        createdAt: { gte: from, lte: to },
        paymentMethod: { notIn: ['pending', 'cancelled'] },
        OR: [{ orderStatus: null }, { orderStatus: { not: 'cancelled' } }],
      },
      select: { items: true },
    });
  }

  findById(id: string) {
    return this.prisma.product.findFirst({ where: { id, deletedAt: null } });
  }

  create(data: {
    id: string; name: string; description: string | null; imageUrl: string | null;
    price: number; cost: number; stock: number; minStock: number; category: string;
    active: boolean; availableToday: boolean;
  }) {
    return this.prisma.product.create({ data });
  }

  update(id: string, data: {
    name?: string; description?: string | null; imageUrl?: string | null; price?: number;
    cost?: number; stock?: number; minStock?: number; category?: string; active?: boolean; availableToday?: boolean;
  }, actor: PriceChangeActor) {
    if (data.price === undefined && data.cost === undefined) return this.prisma.product.update({ where: { id, deletedAt: null }, data });
    return inTenantTransaction(this.prisma, async (tx) => {
      const current = await tx.product.findFirst({ where: { id, deletedAt: null } });
      if (!current) throw new NotFoundError('Produto não encontrado.');
      const price = data.price ?? current.price;
      const cost = data.cost ?? current.cost;
      const changed = price !== current.price || cost !== current.cost;
      if (price !== current.price) {
        const settings = await tx.canteenSettings.findUnique({ where: { id: 'default' }, select: { isOpen: true } });
        if (settings?.isOpen) throw new ConflictError('Feche a Cantina antes de alterar o preço de venda.');
      }
      const product = await tx.product.update({ where: { id, deletedAt: null }, data });
      if (changed) {
        await tx.$executeRaw`
          INSERT INTO "CanteenPriceChange" ("id", "productId", "productName", "previousPrice", "price", "previousCost", "cost", "actorId", "actorName", "reason", "createdAt")
          VALUES (${generateId()}, ${id}, ${product.name}, ${current.price}, ${price}, ${current.cost}, ${cost}, ${actor.id ?? null}, ${actor.name}, ${actor.reason ?? null}, ${new Date().toISOString()})
        `;
      }
      return product;
    });
  }

  listPriceChanges() {
    return this.prisma.$queryRaw<PriceChangeRow[]>`
      SELECT "id", "productId", "productName", "previousPrice", "price", "previousCost", "cost", "actorName", "reason", "createdAt"
      FROM "CanteenPriceChange" ORDER BY "createdAt" DESC, "id" DESC
    `;
  }

  softDelete(id: string) {
    return this.prisma.product.update({ where: { id }, data: { deletedAt: new Date() } });
  }
}
