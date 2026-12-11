import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PwaStartPage from '@/app/pwa-start/page';
import { LAST_TENANT_SLUG, rememberTenantLogin } from '@/lib/login-routing';

const runtime = vi.hoisted(() => ({ replace: vi.fn(), online: true }));
const router = { replace: runtime.replace };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }));
vi.mock('@/hooks/use-connectivity', () => ({ useConnectivity: () => runtime.online }));
vi.mock('@/components/common', () => ({ LoadingState: () => null }));

beforeEach(() => {
  runtime.replace.mockReset();
  runtime.online = true;
  window.history.replaceState(null, '', '/pwa-start');
});

afterEach(() => {
  cleanup();
  localStorage.removeItem(LAST_TENANT_SLUG);
  document.cookie = `${LAST_TENANT_SLUG}=; Path=/; Max-Age=0`;
});

describe('reabertura do PWA sem sessão', () => {
  it('recupera o login da igreja depois de reconectar, mantendo a rota de abertura offline', async () => {
    rememberTenantLogin(' Igreja-A ');
    runtime.online = false;
    const { rerender } = render(<PwaStartPage />);
    expect(screen.getByText('Você está offline')).toBeTruthy();
    expect(window.location.pathname).toBe('/pwa-start');
    expect(runtime.replace).not.toHaveBeenCalled();

    runtime.online = true;
    rerender(<PwaStartPage />);
    await waitFor(() => expect(runtime.replace).toHaveBeenCalledWith('/auth/login?igreja=igreja-a'));
  });

  it('recupera uma instalação anterior que guardou a igreja só no armazenamento local', () => {
    localStorage.setItem(LAST_TENANT_SLUG, 'igreja-a');
    render(<PwaStartPage />);
    expect(runtime.replace).toHaveBeenCalledWith('/auth/login?igreja=igreja-a');
  });

  it('abre o login administrativo quando o atalho é do administrador', () => {
    rememberTenantLogin('igreja-a');
    window.history.replaceState(null, '', '/pwa-start?admin=1');
    render(<PwaStartPage />);
    expect(runtime.replace).toHaveBeenCalledWith('/admin/login');
  });
});
