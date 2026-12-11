import { generateId } from '@/lib/id';
import { NotFoundError, ValidationError } from '@/lib/http/errors';
import { saveTenantDataUrl } from '@/lib/server/tenant-file-storage';
import { CanteenProductsRepository } from './products.repository';
import { PRODUCT_RECOMMENDATION_DAYS } from '@/lib/canteen/product-recommendation';

type ProductInput = {
  name?: unknown; description?: unknown; imageUrl?: unknown; price?: unknown; cost?: unknown;
  stock?: unknown; minStock?: unknown; category?: unknown; active?: unknown; availableToday?: unknown;
};

function text(value: unknown, fallback = '') {
  return typeof value === 'string' ? value.trim() : fallback;
}

function money(value: unknown, label: string) {
  const result = typeof value === 'number' || typeof value === 'string' ? Number(value) : 0;
  if (!Number.isFinite(result) || result < 0) throw new ValidationError(`${label} deve ser maior ou igual a zero.`);
  return result;
}

function quantity(value: unknown, label: string) {
  const result = money(value, label);
  if (!Number.isInteger(result)) throw new ValidationError(`${label} deve ser um número inteiro.`);
  return result;
}

export class CanteenProductsService {
  constructor(private readonly repository: CanteenProductsRepository, private readonly tenantSlug: string) {}

  /** Recomenda os líderes em unidades vendidas entre produtos disponíveis no catálogo.
   * Retorna apenas o destaque, sem expor vendas, compradores ou faturamento ao membro. */
  async list() {
    const now = new Date();
    const from = new Date(now.getTime() - PRODUCT_RECOMMENDATION_DAYS * 24 * 60 * 60 * 1000);
    const [products, sales] = await Promise.all([
      this.repository.list(),
      this.repository.listConfirmedSaleItems(from, now),
    ]);
    const quantities = new Map<string, number>();
    for (const sale of sales) {
      let items: unknown;
      try { items = JSON.parse(sale.items); } catch { continue; }
      if (!Array.isArray(items)) continue;
      for (const item of items) {
        if (!item || typeof item.productId !== 'string' || !Number.isSafeInteger(item.quantity) || item.quantity <= 0) continue;
        quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
      }
    }
    const available = products.filter((product) => product.active && product.availableToday && product.stock > 0);
    const highest = available.reduce((max, product) => Math.max(max, quantities.get(product.id) ?? 0), 0);
    const leaders = new Set(available.filter((product) => highest > 0 && quantities.get(product.id) === highest).map((product) => product.id));
    return products.map((product) => ({ ...product, recommended: leaders.has(product.id), recommendationCalculatedAt: now.toISOString() }));
  }

  async create(input: unknown) {
    const data = await this.normalize(input, true);
    const body = (input && typeof input === 'object' ? input : {}) as ProductInput & { id?: unknown };
    const id = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : generateId();
    return this.repository.create({ id, ...data });
  }

  async update(id: string, input: unknown, actor: { id?: string | null; name: string } = { name: 'Sistema' }) {
    await this.assertExists(id);
    const data = await this.normalize(input, false);
    const { reason } = (input && typeof input === 'object' ? input : {}) as { reason?: unknown };
    return this.repository.update(id, data, { ...actor, reason: text(reason).slice(0, 500) || null });
  }

  listPriceChanges() { return this.repository.listPriceChanges(); }

  async remove(id: string) {
    // Exclusões podem ser reenviadas pela fila offline. Se o produto já foi
    // removido por outro dispositivo ou por uma tentativa anterior, a operação
    // já atingiu o estado desejado e deve ser considerada bem-sucedida.
    const product = await this.repository.findById(id);
    if (!product) return { success: true, alreadyRemoved: true };
    await this.repository.softDelete(id);
    return { success: true };
  }

  private async normalize(input: unknown, creating: true): Promise<{
    name: string; category: string; imageUrl: string | null; description: string | null;
    price: number; cost: number; stock: number; minStock: number; active: boolean; availableToday: boolean;
  }>;
  private async normalize(input: unknown, creating: false): Promise<{
    name?: string; category?: string; imageUrl?: string | null; description?: string;
    price?: number; cost?: number; stock?: number; minStock?: number; active?: boolean; availableToday?: boolean;
  }>;
  private async normalize(input: unknown, creating: boolean) {
    const body = (input && typeof input === 'object' ? input : {}) as ProductInput;
    const name = text(body.name);
    const category = text(body.category);
    if (creating && !name) throw new ValidationError('Nome do produto é obrigatório.');
    if (creating && !category) throw new ValidationError('Categoria do produto é obrigatória.');

    let imageUrl: string | null | undefined;
    if (typeof body.imageUrl === 'string' && body.imageUrl.startsWith('data:image/')) {
      imageUrl = await saveTenantDataUrl(this.tenantSlug, 'products', body.imageUrl);
    } else if (typeof body.imageUrl === 'string' || body.imageUrl === null) {
      imageUrl = body.imageUrl;
    }

    if (creating) {
      return {
        name, category, imageUrl: imageUrl ?? null,
        description: typeof body.description === 'string' ? body.description.trim() : null,
        price: money(body.price, 'Preço'), cost: money(body.cost, 'Custo'),
        stock: quantity(body.stock, 'Estoque'), minStock: quantity(body.minStock, 'Estoque mínimo'),
        active: body.active !== false, availableToday: body.availableToday !== false,
      };
    }

    return {
      ...(typeof body.name === 'string' ? { name } : {}),
      ...(typeof body.category === 'string' ? { category } : {}),
      ...(typeof body.description === 'string' ? { description: body.description.trim() } : {}),
      ...(typeof body.price === 'number' ? { price: money(body.price, 'Preço') } : {}),
      ...(typeof body.cost === 'number' ? { cost: money(body.cost, 'Custo') } : {}),
      ...(typeof body.stock === 'number' ? { stock: quantity(body.stock, 'Estoque') } : {}),
      ...(typeof body.minStock === 'number' ? { minStock: quantity(body.minStock, 'Estoque mínimo') } : {}),
      ...(typeof body.active === 'boolean' ? { active: body.active } : {}),
      ...(typeof body.availableToday === 'boolean' ? { availableToday: body.availableToday } : {}),
      ...(typeof imageUrl !== 'undefined' ? { imageUrl } : {}),
    };
  }

  private async assertExists(id: string) {
    if (!(await this.repository.findById(id))) throw new NotFoundError('Produto não encontrado.');
  }
}
