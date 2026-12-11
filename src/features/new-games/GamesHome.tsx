"use client";

import { useRouter } from "next/navigation";
import { Swords } from "lucide-react";
import { challengeGameIds, gamesCatalog } from "@/features/new-games/catalog";
import { GameChallengesButton } from '@/features/game-challenges/GameChallengesDrawer';

export function GamesHome() {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-background">
      <header className="px-4 pb-4 pt-8">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-1 text-4xl">✝️</div>
            <h1 className="font-display text-3xl font-bold text-foreground">Jogos Bíblicos</h1>
            <p className="mt-1 text-sm text-muted-foreground">Aprenda e divirta-se com a Palavra</p>
          </div>
          <GameChallengesButton />
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 pb-8">
        <div className="grid grid-cols-2 gap-3">
          {gamesCatalog.map((game, index) => (
            <button
              key={game.id}
              onClick={() => router.push(game.id === 'quiz' ? '/quiz' : `/jogos-novos/${game.id}`)}
              className="game-card relative animate-fade-in flex flex-col gap-2 text-left"
              style={{ animationDelay: `${index * 50}ms`, animationFillMode: "both" }}
            >
              {challengeGameIds.has(game.id) ? <span role="img" aria-label="Permite desafio online" title="Permite desafio online" className="absolute right-3 top-3 rounded-md border border-primary/20 bg-primary/10 p-1.5 text-primary"><Swords aria-hidden="true" className="h-4 w-4" /></span> : null}
              <div className={`flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br ${game.color} text-xl`}>
                {game.emoji}
              </div>
              <h2 className="font-display text-sm font-bold leading-tight text-foreground">{game.name}</h2>
              <p className="text-xs leading-snug text-muted-foreground">{game.desc}</p>
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}
