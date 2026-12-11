import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { didWinChallenge, useWinnerSound } from '@/features/new-games/hooks/use-winner-sound';
import { notificationSoundKey, playConfirmationSound, playNotificationSound } from '@/lib/notification-sound';

const runtime = vi.hoisted(() => ({ play: vi.fn(), preference: true }));
vi.mock('@/lib/app-audio', () => ({ playAppSound: runtime.play, getAppAudioPreference: () => runtime.preference }));

beforeEach(() => {
  runtime.play.mockReset().mockResolvedValue(true);
  runtime.preference = true;
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
});

describe('sons para eventos do aplicativo', () => {
  it('usa o alerta uma vez quando SSE e Push entregam a mesma notificação', () => {
    playNotificationSound('notificacao-a');
    playNotificationSound('notificacao-a');
    expect(runtime.play).toHaveBeenCalledExactlyOnceWith('notification');
  });

  it('usa o mesmo áudio nas confirmações, respeitando a escolha do usuário no reprodutor', () => {
    playConfirmationSound();
    expect(runtime.play).toHaveBeenCalledExactlyOnceWith('notification');
  });

  it('agrupa o aviso e a atualização SSE da mesma publicação', () => {
    expect(notificationSoundKey('sse-id', 'feed.post.created', 'post-a')).toBe(notificationSoundKey('push-id', 'announcement', 'post-a'));
  });

  it('toca Glória só para quem venceu e uma vez por desafio', () => {
    const challenge = { status: 'completed', winnerEmail: 'a@example.test', challengerUserEmail: 'a@example.test', opponentUserEmail: 'b@example.test', scores: { 'a@example.test': 10, 'b@example.test': 5 } };
    expect(didWinChallenge(challenge, challenge.opponentUserEmail)).toBe(false);
    expect(didWinChallenge({ ...challenge, scores: {} }, challenge.challengerUserEmail)).toBe(false);
    const { rerender, unmount } = renderHook(({ won }) => useWinnerSound(won, 'challenge-a'), { initialProps: { won: false } });
    expect(runtime.play).not.toHaveBeenCalled();
    rerender({ won: didWinChallenge(challenge, ' A@example.test ') });
    unmount();
    renderHook(() => useWinnerSound(true, 'challenge-a'));
    expect(runtime.play).toHaveBeenCalledExactlyOnceWith('victory');
  });
});
