'use client';

import { useEffect, useRef } from 'react';
import { playAppSound } from '@/lib/app-audio';
import type { GameChallenge } from '@/services/game-challenges/game-challenges-api';

const announcedChallenges = new Set<string>();

export function useWinnerSound(hasWon: boolean, challengeId?: string) {
  const playedRef = useRef(false);

  useEffect(() => {
    if (!hasWon) {
      playedRef.current = false;
      return;
    }
    if (challengeId ? announcedChallenges.has(challengeId) : playedRef.current) return;
    playedRef.current = true;
    if (challengeId) {
      announcedChallenges.add(challengeId);
      if (announcedChallenges.size > 100) {
        const first = announcedChallenges.values().next().value;
        if (first !== undefined) announcedChallenges.delete(first);
      }
    }
    void playAppSound('victory');
  }, [hasWon, challengeId]);
}

export function didWinChallenge(challenge: Pick<GameChallenge, 'status' | 'winnerEmail' | 'scores' | 'challengerUserEmail' | 'opponentUserEmail'> | null, userEmail?: string | null) {
  const email = userEmail?.trim().toLowerCase();
  if (!email || challenge?.status !== 'completed' || challenge.winnerEmail?.trim().toLowerCase() !== email) return false;
  if (!challenge.scores) return true;
  const opponent = [challenge.challengerUserEmail, challenge.opponentUserEmail].map((player) => player.trim().toLowerCase()).find((player) => player !== email);
  return Boolean(opponent && (challenge.scores[email] ?? 0) > (challenge.scores[opponent] ?? 0));
}
