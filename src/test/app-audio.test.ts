import { waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const audio = {
  state: 'running',
  resume: vi.fn().mockResolvedValue(undefined),
  decodeAudioData: vi.fn().mockResolvedValue({}),
  createBufferSource: vi.fn(() => ({ connect: vi.fn(), disconnect: vi.fn(), start: vi.fn() })),
  createGain: vi.fn(() => ({ gain: { value: 0 }, connect: vi.fn(), disconnect: vi.fn() })),
  destination: {},
};

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

it('só busca após consentimento e reutiliza os dois áudios do Dexie na próxima abertura', async () => {
  localStorage.clear();
  audio.decodeAudioData.mockClear();
  vi.stubGlobal('AudioContext', class { constructor() { return audio; } });
  const download = vi.fn(async () => new Response(new Uint8Array([1, 2, 3])));
  vi.stubGlobal('fetch', download);
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  const first = await import('@/lib/app-audio');

  first.unlockAppAudio();
  expect(download).not.toHaveBeenCalled();
  expect(await first.playAppSound('notification')).toBe(false);
  first.setAppAudioPreference(true);
  await waitFor(() => expect(audio.decodeAudioData).toHaveBeenCalledTimes(2));
  expect(download.mock.calls).toEqual(expect.arrayContaining([['/sounds/pedido.wav'], ['/winner.mp3']]));
  expect(await first.playAppSound('notification')).toBe(true);

  vi.resetModules();
  const reopened = await import('@/lib/app-audio');
  expect(reopened.getAppAudioPreference()).toBe(true);
  reopened.unlockAppAudio();
  expect(await reopened.playAppSound('victory')).toBe(true);
  expect(download).toHaveBeenCalledTimes(2);
  reopened.setAppAudioPreference(false);
  expect(await reopened.playAppSound('victory')).toBe(false);
});
