'use client';

import { useEffect, useState } from 'react';
import { Switch } from '@/components/ui/switch';
import { getAppAudioPreference, setAppAudioPreference, supportsAppAudio } from '@/lib/app-audio';

export function AppSoundToggle() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    if (supportsAppAudio()) setEnabled(getAppAudioPreference() === true);
  }, []);
  if (enabled === null) return null;
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      Sons no app
      <Switch checked={enabled} onCheckedChange={(value) => {
        setAppAudioPreference(value);
        setEnabled(value);
      }} />
    </label>
  );
}
