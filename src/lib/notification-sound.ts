'use client';

import { getAppAudioPreference, playAppSound } from '@/lib/app-audio';

const recentlyPlayed = new Map<string, number>();

export function notificationSoundKey(id: string, type?: string, sourceId?: string | null) {
  if (!sourceId) return id;
  if (['feed.post.created', 'feed.mention', 'announcement', 'group-post'].includes(type ?? '')) return `feed-post:${sourceId}`;
  if (type === 'member-welcome') return `feed-post:member-welcome-${sourceId}`;
  return id;
}

export function playNotificationSound(key: string) {
  if (typeof document === 'undefined' || document.visibilityState !== 'visible' || getAppAudioPreference() !== true) return;
  const now = Date.now();
  for (const [id, playedAt] of recentlyPlayed) {
    if (now - playedAt < 60_000) break;
    recentlyPlayed.delete(id);
  }
  if (recentlyPlayed.has(key)) return;
  recentlyPlayed.set(key, now);
  if (recentlyPlayed.size > 200) {
    const first = recentlyPlayed.keys().next().value;
    if (first !== undefined) recentlyPlayed.delete(first);
  }
  navigator.vibrate?.([35, 25, 45]);
  void playAppSound('notification').then((played) => { if (!played && recentlyPlayed.get(key) === now) recentlyPlayed.delete(key); });
}

export function playConfirmationSound() {
  void playAppSound('notification');
}
