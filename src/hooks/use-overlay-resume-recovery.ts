'use client';

import { useEffect } from 'react';
import { logMobileResume } from '@/lib/mobile-resume-diagnostics';

const ACTIVE_INTERACTION_LAYERS = [
  'dialog[open]',
  '[aria-modal="true"]:not([data-state="closed"])',
  '[role="dialog"][data-state="open"]',
  '[role="alertdialog"][data-state="open"]',
  '[role="menu"][data-state="open"]',
  '[role="listbox"][data-state="open"]',
  '[data-vaul-drawer][data-state="open"]',
].join(',');

export function useOverlayResumeRecovery() {
  useEffect(() => {
    let frame = 0;
    let retry = 0;
    const recover = () => {
      if (document.visibilityState !== 'visible' || document.body.style.pointerEvents !== 'none') return;
      if (document.querySelector(ACTIVE_INTERACTION_LAYERS)) return;
      document.body.style.removeProperty('pointer-events');
      logMobileResume('recovered-orphaned-pointer-lock');
    };

    const onResume = () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(retry);
      if (document.visibilityState !== 'visible') return;
      frame = window.requestAnimationFrame(recover);
      // Uma animação suspensa pode restaurar o valor antigo depois do primeiro frame.
      retry = window.setTimeout(recover, 650);
    };

    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('pageshow', onResume);
    window.addEventListener('focus', onResume);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(retry);
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('pageshow', onResume);
      window.removeEventListener('focus', onResume);
    };
  }, []);
}
