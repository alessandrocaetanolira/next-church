import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Dashboard from '@/app/page';

const runtime = vi.hoisted(() => ({
  user: { id: 'leader-a', tenantId: 'igreja-a', role: 'PASTOR', planFeatures: ['engagement', 'games'], isPlatformAdmin: false },
  profile: vi.fn(),
  openDrawer: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), redirect: vi.fn() }));
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: runtime.user }, status: 'authenticated' }) }));
vi.mock('@/components/PageTitle', () => ({ PageTitle: () => null }));
vi.mock('@/components/providers/DrawerProvider', () => ({ useDrawer: () => ({ openDrawer: runtime.openDrawer, closeDrawer: vi.fn() }) }));
vi.mock('@/features/dashboard/hooks/use-dashboard-summary', () => ({ useDashboardSummary: () => ({ summary: null, loading: false }) }));
vi.mock('@/services/engagement/engagement-api', () => ({ getEngagementProfile: runtime.profile }));

beforeEach(() => {
  vi.clearAllMocks();
  runtime.user.tenantId = 'igreja-a';
  runtime.user.isPlatformAdmin = false;
  runtime.user.planFeatures = ['engagement', 'games'];
  runtime.profile.mockResolvedValue({
    leaderboard: [{ memberId: 'membro-a', memberName: 'Joana', userEmail: 'joana@example.test', points: 50 }],
  });
});

afterEach(cleanup);

describe('ranking e desafios no painel de liderança', () => {
  it.each(['ADMIN', 'PASTOR'])('mostra ranking da igreja e abre os desafios para %s', async (role) => {
    runtime.user.role = role;
    render(<Dashboard />);
    expect(screen.getByRole('heading', { name: 'Ranking da igreja' })).toBeTruthy();
    expect(await screen.findByText('Joana')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Jogos' }).getAttribute('href')).toBe('/jogos-novos');
    fireEvent.click(screen.getByRole('button', { name: 'Desafios' }));
    expect(runtime.openDrawer).toHaveBeenCalledOnce();
  });

  it('não consulta o ranking se o plano do pastor não inclui engajamento', () => {
    runtime.user.role = 'PASTOR';
    runtime.user.planFeatures = ['games'];
    render(<Dashboard />);
    expect(screen.getByRole('button', { name: 'Desafios' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Ranking da igreja' })).toBeNull();
    expect(runtime.profile).not.toHaveBeenCalled();
  });

  it('mantém o administrador da plataforma fora do ranking da igreja', () => {
    runtime.user.role = 'ADMIN';
    runtime.user.isPlatformAdmin = true;
    runtime.user.tenantId = '';
    render(<Dashboard />);
    expect(screen.queryByRole('heading', { name: 'Ranking da igreja' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Desafios' })).toBeNull();
    expect(runtime.profile).not.toHaveBeenCalled();
  });
});
