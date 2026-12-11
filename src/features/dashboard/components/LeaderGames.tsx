'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Gamepad2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GameChallengesButton } from '@/features/game-challenges/GameChallengesDrawer';
import { getEngagementProfile, type EngagementProfile } from '@/services/engagement/engagement-api';
import { ChurchLeaderboard } from './ChurchLeaderboard';

type Ranking = { status: 'loading' | 'ready' | 'error'; entries: NonNullable<EngagementProfile['leaderboard']> };

export function LeaderGames({ email, showRanking }: { email?: string | null; showRanking: boolean }) {
  const [ranking, setRanking] = useState<Ranking>({ status: 'loading', entries: [] });

  useEffect(() => {
    if (!showRanking) return;
    let active = true;
    void getEngagementProfile().then((profile) => {
      if (active) setRanking({ status: 'ready', entries: profile.leaderboard ?? [] });
    }).catch(() => {
      if (active) setRanking({ status: 'error', entries: [] });
    });
    return () => { active = false; };
  }, [showRanking]);

  return (
    <section aria-label="Jogos e desafios" className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm" className="gap-2 rounded-xl">
          <Link href="/jogos-novos"><Gamepad2 className="h-4 w-4" />Jogos</Link>
        </Button>
        <GameChallengesButton />
      </div>
      {showRanking && <ChurchLeaderboard email={email} entries={ranking.entries} status={ranking.status} />}
    </section>
  );
}
