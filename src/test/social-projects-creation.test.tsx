import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SocialProjectsPage from '@/app/social-projects/page';

const runtime = vi.hoisted(() => ({
  user: { role: 'ADMIN', permissions: [] as string[] },
  push: vi.fn(), listGroups: vi.fn(), listFundraising: vi.fn(), createGroup: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: runtime.push }) }));
vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ user: runtime.user }) }));
vi.mock('@/services/groups/groups-api', () => ({
  listGroups: runtime.listGroups, listFundraising: runtime.listFundraising, createGroup: runtime.createGroup,
  listMembers: async () => [], publishGroupPost: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  runtime.user.role = 'ADMIN';
  runtime.user.permissions = [];
  runtime.listGroups.mockResolvedValue([]);
  runtime.listFundraising.mockResolvedValue([]);
  runtime.createGroup.mockResolvedValue({ id: 'projeto-a' });
});

afterEach(cleanup);

describe('cadastro de projetos sociais', () => {
  it('permite criar o primeiro projeto como administrador e abre a tela de arrecadação do grupo', async () => {
    render(<SocialProjectsPage />);
    expect(screen.queryByRole('button', { name: 'Publicar no Feed' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Novo projeto social' }));
    const drawer = await screen.findByRole('dialog');
    fireEvent.change(within(drawer).getByPlaceholderText('Nome do grupo'), { target: { value: 'Campanha de alimentos' } });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Criar projeto social' }));
    await waitFor(() => expect(runtime.push).toHaveBeenCalledWith('/groups/projeto-a'));
    expect(runtime.createGroup).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Campanha de alimentos', type: 'social_project', capabilities: ['fundraising'],
    }));
  });

  it('lista um projeto recém-criado na tabela web mesmo sem metas', async () => {
    runtime.listGroups.mockResolvedValue([{ id: 'projeto-a', name: 'Campanha de alimentos', members: [] }]);
    render(<SocialProjectsPage />);
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('link', { name: 'Campanha de alimentos' }).getAttribute('href')).toBe('/groups/projeto-a');
    expect(within(table).getByText('Nenhuma meta cadastrada.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Publicar no Feed' })).toBeTruthy();
  });

  it('esconde o cadastro quando o perfil só pode visualizar projetos', async () => {
    runtime.user.role = 'MEMBER';
    runtime.user.permissions = ['social_projects:view', 'groups:view'];
    render(<SocialProjectsPage />);
    await waitFor(() => expect(runtime.listGroups).toHaveBeenCalledWith('social_project'));
    expect(screen.queryByRole('button', { name: 'Novo projeto social' })).toBeNull();
  });
});
