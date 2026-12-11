import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useOverlayResumeRecovery } from '@/hooks/use-overlay-resume-recovery';

function Fixture({ open = false }: { open?: boolean }) {
  useOverlayResumeRecovery();
  return <>
    <nav aria-label="Navegação principal"><button>Mais</button></nav>
    <Dialog open={open}>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Usar material</DialogTitle>
        <input aria-label="Quantidade usada" defaultValue="3" />
      </DialogContent>
    </Dialog>
  </>;
}

beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
});

afterEach(() => {
  cleanup();
  document.body.removeAttribute('style');
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  vi.useRealTimers();
});

describe('interação depois de retomar o app', () => {
  it('remove somente o bloqueio de toque órfão e preserva os outros estilos', async () => {
    render(<Fixture />);
    document.body.style.pointerEvents = 'none';
    document.body.style.overflow = 'hidden';
    fireEvent(window, new Event('pageshow'));
    await act(() => vi.advanceTimersByTimeAsync(32));
    expect(document.body.style.pointerEvents).toBe('');
    expect(document.body.style.overflow).toBe('hidden');
    expect(screen.getByRole('button', { name: 'Mais' })).toBeTruthy();
  });

  it('mantém o bloqueio e os dados quando existe um formulário modal aberto', async () => {
    render(<Fixture open />);
    expect(document.body.style.pointerEvents).toBe('none');
    fireEvent(document, new Event('visibilitychange'));
    await act(() => vi.advanceTimersByTimeAsync(700));
    expect(document.body.style.pointerEvents).toBe('none');
    expect((screen.getByLabelText('Quantidade usada') as HTMLInputElement).value).toBe('3');
  });

  it('aguarda o documento voltar e corrige um bloqueio restaurado no fim da animação', async () => {
    render(<Fixture />);
    document.body.style.pointerEvents = 'none';
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    fireEvent(document, new Event('visibilitychange'));
    await act(() => vi.advanceTimersByTimeAsync(700));
    expect(document.body.style.pointerEvents).toBe('none');

    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    fireEvent(document, new Event('visibilitychange'));
    await act(() => vi.advanceTimersByTimeAsync(32));
    document.body.style.pointerEvents = 'none';
    await act(() => vi.advanceTimersByTimeAsync(650));
    expect(document.body.style.pointerEvents).toBe('');
  });
});
