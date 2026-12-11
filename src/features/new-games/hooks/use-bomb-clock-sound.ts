import { useEffect } from "react";

/** Generates a light alternating clock tick with Web Audio while a bomb round is active. */
export function useBombClockSound(active: boolean, enabled: boolean) {
  useEffect(() => {
    if (!active || !enabled || typeof window === "undefined") return;

    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor) return;

    let context: AudioContext;
    try {
      context = new AudioContextConstructor();
    } catch {
      return;
    }

    let tick = 0;
    const playTick = () => {
      if (context.state === "suspended") void context.resume().catch(() => undefined);
      if (context.state === "closed") return;

      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime;
      oscillator.type = "sine";
      oscillator.frequency.value = tick++ % 2 === 0 ? 880 : 660;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.055, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.1);
    };

    playTick();
    const interval = window.setInterval(playTick, 1000);
    return () => {
      window.clearInterval(interval);
      void context.close().catch(() => undefined);
    };
  }, [active, enabled]);
}
