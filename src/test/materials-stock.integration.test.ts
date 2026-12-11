import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PrismaClient } from '@/generated/prisma-tenant';
import { GET, PATCH as changeCategory, POST } from '@/app/api/materials/categories/route';
import { PATCH as changeStock } from '@/app/api/materials/[id]/route';
import { MaterialsRepository } from '@/server/materials/materials.repository';

const runtime = vi.hoisted(() => ({ auth: vi.fn(), client: vi.fn() }));
vi.mock('@/auth', () => ({ auth: runtime.auth }));
vi.mock('@/lib/prisma-factory', () => ({ getTenantClient: runtime.client }));

const admin = { role: 'ADMIN', tenantId: 'igreja-a' };
const json = (method: string, body: unknown) => new Request('http://localhost/api/materials', { method, body: JSON.stringify(body) });

describe('categorias e baixas no banco de cada igreja', () => {
  let directory: string;
  let a: PrismaClient;
  let b: PrismaClient;

  beforeAll(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'church-materials-'));
    const firstFile = path.join(directory, 'a.db');
    const secondFile = path.join(directory, 'b.db');
    const require = createRequire(import.meta.url);
    execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy', '--schema=prisma/tenant/schema.prisma'],
      { env: { ...process.env, DATABASE_URL: `file:${firstFile}` }, stdio: 'pipe' });
    fs.copyFileSync(firstFile, secondFile);
    a = new PrismaClient({ datasources: { db: { url: `file:${firstFile}` } } });
    b = new PrismaClient({ datasources: { db: { url: `file:${secondFile}` } } });
    runtime.client.mockImplementation((tenantId: string) => tenantId === 'igreja-a' ? a : b);
  }, 60_000);

  afterAll(async () => {
    await Promise.all([a?.$disconnect(), b?.$disconnect()]);
    if (directory) fs.rmSync(directory, { recursive: true, force: true });
  });

  it('cadastra, renomeia sem perder vínculos e protege categorias em uso', async () => {
    runtime.auth.mockResolvedValue({ user: admin });
    expect((await (await GET()).json())).toContain('Limpeza');
    expect((await POST(json('POST', { name: '  Almoxarifado  ' }))).status).toBe(201);
    expect((await POST(json('POST', { name: 'almoxarifado' }))).status).toBe(409);
    await new MaterialsRepository(a).create({ id: 'paper', name: 'Papel', category: 'almoxarifado', quantity: 10, minQuantity: 1, unit: 'pacotes' });
    expect((await changeCategory(json('PATCH', { action: 'rename', currentName: 'Almoxarifado', name: 'Secretaria' }))).status).toBe(200);
    expect(await a.material.findUnique({ where: { id: 'paper' } })).toMatchObject({ category: 'Secretaria', quantity: 10 });
    expect((await changeCategory(json('PATCH', { action: 'delete', currentName: 'Secretaria' }))).status).toBe(409);
    runtime.auth.mockResolvedValue({ user: { ...admin, tenantId: 'igreja-b' } });
    expect(await (await GET()).json()).not.toContain('Secretaria');
    runtime.auth.mockResolvedValue({ user: { ...admin, role: 'LEADER', permissions: ['materials:view', 'materials:manage'] } });
    expect((await POST(json('POST', { name: 'Outra' }))).status).toBe(403);
  });

  it('baixa a quantidade em estoque e protege contra saldo negativo, falta de permissão e equipe alheia', async () => {
    await a.material.create({ data: { id: 'chair', teamId: 'team-a', name: 'Cadeiras', category: 'Outros', quantity: 5 } });
    const use = (delta: number) => changeStock(json('PATCH', { delta }), { params: Promise.resolve({ id: 'chair' }) });
    runtime.auth.mockResolvedValue({ user: { ...admin, role: 'LEADER', teamIds: ['team-b'], permissions: ['materials:view', 'materials:update'] } });
    expect((await use(-1)).status).toBe(403);
    runtime.auth.mockResolvedValue({ user: { ...admin, role: 'LEADER', teamIds: ['team-a'], permissions: ['materials:view'] } });
    expect((await use(-1)).status).toBe(403);
    runtime.auth.mockResolvedValue({ user: { ...admin, role: 'LEADER', teamIds: ['team-a'], permissions: ['materials:view', 'materials:update'] } });
    expect((await use(-1.5)).status).toBe(422);
    expect(await (await use(-3)).json()).toMatchObject({ quantity: 2 });
    expect((await use(-3)).status).toBe(409);
    expect(await (await use(1)).json()).toMatchObject({ quantity: 3 });
    expect(await b.material.findUnique({ where: { id: 'chair' } })).toBeNull();

    const concurrent = await Promise.all([use(-2), use(-2)]);
    expect(concurrent.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await a.material.findUnique({ where: { id: 'chair' } })).toMatchObject({ quantity: 1 });
  });
});
