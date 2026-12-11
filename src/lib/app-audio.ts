'use client';

import Dexie, { type Table } from 'dexie';

type Sound = 'notification' | 'victory';
type AudioAsset = { sound: Sound; url: string; bytes: ArrayBuffer };
const assets: Record<Sound, string> = { notification: '/sounds/pedido.wav', victory: '/winner.mp3' };
const PREFERENCE_KEY = 'church-app-sounds-v1';
const audioDb = new Dexie('church-app-audio');
audioDb.version(1).stores({ assets: 'sound' });
const assetTable: Table<AudioAsset, Sound> = audioDb.table('assets');
const buffers = new Map<Sound, Promise<AudioBuffer>>();
let fallbackPreference: boolean | null = null;
let context: AudioContext | undefined;

function audioContextConstructor() {
  if (typeof window === 'undefined') return undefined;
  return window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
}

export function supportsAppAudio() {
  return Boolean(audioContextConstructor());
}

export function getAppAudioPreference(): boolean | null {
  try {
    const value = localStorage.getItem(PREFERENCE_KEY);
    return value === 'enabled' ? true : value === 'disabled' ? false : null;
  } catch { return fallbackPreference; }
}

export function setAppAudioPreference(enabled: boolean) {
  fallbackPreference = enabled;
  try { localStorage.setItem(PREFERENCE_KEY, enabled ? 'enabled' : 'disabled'); }
  catch { /* A escolha ainda vale nesta abertura. */ }
  if (enabled) unlockAppAudio();
}

async function readAsset(sound: Sound) {
  const url = assets[sound];
  const stored = await assetTable.get(sound).catch(() => undefined);
  if (stored?.url === url) return stored.bytes;
  const response = await fetch(url);
  if (!response.ok) throw new Error('Áudio indisponível.');
  const bytes = await response.arrayBuffer();
  await assetTable.put({ sound, url, bytes }).catch(() => undefined);
  return bytes;
}

function loadBuffer(sound: Sound, audioContext: AudioContext) {
  const existing = buffers.get(sound);
  if (existing) return existing;
  const pending = readAsset(sound).then((bytes) => audioContext.decodeAudioData(bytes)).catch((error) => {
    buffers.delete(sound);
    throw error;
  });
  buffers.set(sound, pending);
  return pending;
}

export function unlockAppAudio() {
  const AudioContextCtor = audioContextConstructor();
  if (!AudioContextCtor || getAppAudioPreference() !== true) return;
  try {
    context ??= new AudioContextCtor();
    if (context.state !== 'running') void context.resume().catch(() => undefined);
    for (const sound of Object.keys(assets) as Sound[]) void loadBuffer(sound, context).catch(() => undefined);
  } catch { /* A preferência fica disponível para uma próxima tentativa. */ }
}

export async function playAppSound(sound: Sound) {
  const audioContext = context;
  if (getAppAudioPreference() !== true || document.visibilityState !== 'visible' || audioContext?.state !== 'running') return false;
  try {
    const buffer = await loadBuffer(sound, audioContext);
    if (getAppAudioPreference() !== true || document.visibilityState !== 'visible' || audioContext.state !== 'running') return false;
    const source = audioContext.createBufferSource();
    const volume = audioContext.createGain();
    volume.gain.value = sound === 'victory' ? 0.3 : 0.55;
    source.buffer = buffer;
    source.connect(volume);
    volume.connect(audioContext.destination);
    source.onended = () => { source.disconnect(); volume.disconnect(); };
    source.start();
    return true;
  } catch { return false; }
}
