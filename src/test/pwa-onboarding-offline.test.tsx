import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const runtime = vi.hoisted(() => ({
  push: { statusChecked: true, supported: true, subscribed: false, permission: 'granted', phase: 'pending', subscribe: vi.fn() },
  supportsAudio: vi.fn(), setPreference: vi.fn(),
}));
vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ isAuthenticated: true, user: { id: 'u', tenantId: 't' } }) }));
vi.mock('@/hooks/use-push-subscription', () => ({ usePushSubscription: () => runtime.push }));
vi.mock('@/lib/app-audio', () => ({
  getAppAudioPreference: () => null, setAppAudioPreference: runtime.setPreference, supportsAppAudio: runtime.supportsAudio,
}));
vi.mock('@/components/providers/AppSettingsProvider', () => ({ useAppSettings: () => ({ settings: { appName: 'Igreja A' } }) }));
vi.mock('@/components/shared/AppLogo', () => ({ AppLogo: () => <div>Logo do tenant</div> }));
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, children }: { open: boolean; children: ReactNode }) => open ? <div role="dialog">{children}</div> : null,
  DialogContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogHeader: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
  DialogDescription: ({ children }: { children: ReactNode }) => <p>{children}</p>,
  DialogFooter: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
import { PwaOnboarding } from '@/components/pwa/PwaOnboarding';

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production'); localStorage.clear();
  runtime.push.permission = 'granted';
  runtime.push.subscribed = false;
  runtime.push.subscribe.mockReset().mockResolvedValue(true);
  runtime.supportsAudio.mockReturnValue(false);
  runtime.setPreference.mockClear();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('modal inicial de PWA e notificações', () => {
  it('não pede sincronização sem conexão; volta a oferecer ao reconectar', () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(<PwaOnboarding />);
    expect(screen.queryByRole('dialog')).toBeNull();
    online.mockReturnValue(true); fireEvent(window, new Event('online'));
    expect(screen.getByText('Sincronizar notificações')).toBeDefined();
    expect(screen.getByText('Logo do tenant')).toBeDefined();
    online.mockReturnValue(false); fireEvent(window, new Event('offline'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each(['Mozilla/5.0 (Linux; Android 15)', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'])(
    'pede áudio e notificações no primeiro acesso do PWA em %s', (userAgent) => {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
      runtime.push.permission = 'default';
      runtime.supportsAudio.mockReturnValue(true);
      render(<PwaOnboarding />);
      expect(screen.getByText('Ativar notificações e sons')).toBeTruthy();
      expect(runtime.push.subscribe).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Confirmar permissões' }));
      expect(runtime.setPreference).toHaveBeenCalledWith(true);
      expect(runtime.push.subscribe).toHaveBeenCalledOnce();
    },
  );

  it('oferece só os sons se o Push já estiver ativo', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    runtime.push.subscribed = true;
    runtime.supportsAudio.mockReturnValue(true);
    render(<PwaOnboarding />);
    expect(screen.getByText('Ativar sons')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar permissões' }));
    expect(runtime.setPreference).toHaveBeenCalledWith(true);
    expect(runtime.push.subscribe).not.toHaveBeenCalled();
  });
});
