import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import GameLayout from "@/features/new-games/components/GameLayout";
import { recordGameScore } from "@/services/engagement/engagement-api";
import { useWinnerSound } from "@/features/new-games/hooks/use-winner-sound";
import { useBombClockSound } from "@/features/new-games/hooks/use-bomb-clock-sound";
import { PendingGameChallengesNotice } from "@/features/game-challenges/GameChallengesDrawer";
import {
  acceptGameChallenge,
  cancelGameChallenge,
  createQuizChallengeInvite,
  declineGameChallenge,
  getGameChallenge,
  listQuizChallengeInvitees,
  openGameChallengeStream,
  playGameChallenge,
  type GameChallenge,
  type QuizChallengeInvitee,
} from "@/services/game-challenges/game-challenges-api";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { playConfirmationSound } from "@/lib/notification-sound";
import { BOMB_QUIZ_QUESTION_COUNT, BOMB_QUIZ_TURN_SECONDS } from "@/lib/games/bomb-quiz-rules";
import { Volume2, VolumeX } from "lucide-react";

const QUESTIONS = [
  { q: "Quem matou Golias?", options: ["Saul", "Davi", "Josué", "Sansão"], answer: 1 },
  { q: "Quantos dias durou o dilúvio?", options: ["7", "30", "40", "100"], answer: 2 },
  { q: "Quem foi jogado na cova dos leões?", options: ["Elias", "Daniel", "Jonas", "Moisés"], answer: 1 },
  { q: "Qual o primeiro milagre de Jesus?", options: ["Andar sobre águas", "Água em vinho", "Multiplicar pães", "Cura de cego"], answer: 1 },
  { q: "Quem negou Jesus 3 vezes?", options: ["Judas", "Tomé", "Pedro", "João"], answer: 2 },
  { q: "Quantas tribos de Israel?", options: ["7", "10", "12", "14"], answer: 2 },
  { q: "Quem foi engolido por um peixe?", options: ["Pedro", "Jonas", "Paulo", "Elias"], answer: 1 },
  { q: "Onde Jesus nasceu?", options: ["Nazaré", "Jerusalém", "Belém", "Cafarnaum"], answer: 2 },
  { q: "Qual a montanha dos 10 mandamentos?", options: ["Sião", "Sinai", "Carmelo", "Oliveiras"], answer: 1 },
  { q: "Quem batizou Jesus?", options: ["Pedro", "João Batista", "Elias", "Paulo"], answer: 1 },
  { q: "Quantos livros tem o Novo Testamento?", options: ["22", "25", "27", "30"], answer: 2 },
  { q: "Quem escreveu Apocalipse?", options: ["Paulo", "Pedro", "João", "Lucas"], answer: 2 },
  { q: "Qual fruto do Espírito vem primeiro?", options: ["Paz", "Amor", "Alegria", "Fé"], answer: 1 },
  { q: "Quem vendeu a primogenitura por sopa?", options: ["Jacó", "Esaú", "Ismael", "Caim"], answer: 1 },
  { q: "Quantos dias Jesus ficou no deserto?", options: ["7", "21", "40", "70"], answer: 2 },
  { q: "Quem era o irmão de Moisés?", options: ["Arão", "Josué", "Calebe", "Levi"], answer: 0 },
  { q: "Qual o menor livro da Bíblia?", options: ["Judas", "Filemom", "3 João", "Obadias"], answer: 3 },
  { q: "Quem sonhou com escada ao céu?", options: ["Abraão", "Jacó", "José", "Daniel"], answer: 1 },
  { q: "Qual rio o povo atravessou com Josué?", options: ["Nilo", "Jordão", "Eufrates", "Tigre"], answer: 1 },
  { q: "Quem construiu o primeiro templo?", options: ["Davi", "Salomão", "Moisés", "Esdras"], answer: 1 },
];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const BOMB_TIME = 8;

function OnlineBombChallenge({ onBack, soundEnabled, onToggleSound }: { onBack: () => void; soundEnabled: boolean; onToggleSound: () => void }) {
  const router = useRouter();
  const { data: session } = useSession();
  const userEmail = session?.user?.email?.trim().toLowerCase() ?? "";
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<GameChallenge | null>(null);
  const [invitees, setInvitees] = useState<QuizChallengeInvitee[]>([]);
  const [selectedInvitee, setSelectedInvitee] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [answering, setAnswering] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [clockNow, setClockNow] = useState(Date.now());
  const [serverClockOffset, setServerClockOffset] = useState(0);
  const timeoutSent = useRef<string | null>(null);

  useBombClockSound(challenge?.status === "active", soundEnabled);

  useEffect(() => {
    setChallengeId(new URLSearchParams(window.location.search).get("challenge"));
  }, []);

  const refreshChallenge = useCallback(async (id: string) => {
    const snapshot = await getGameChallenge(id);
    if (snapshot.gameType !== "quiz-bomba") throw new Error("Este convite não é uma partida do Quiz Bomba.");
    if (snapshot.serverNow) setServerClockOffset(new Date(snapshot.serverNow).getTime() - Date.now());
    setChallenge(snapshot);
    setSelectedAnswer(null);
  }, []);

  useEffect(() => {
    if (!challengeId) {
      setChallenge(null);
      setLoading(false);
      void listQuizChallengeInvitees().then(setInvitees).catch(() => setInvitees([]));
      return;
    }
    let active = true;
    let closeStream: (() => void) | undefined;
    setLoading(true);
    void getGameChallenge(challengeId).then((snapshot) => {
      if (!active) return;
      if (snapshot.gameType !== "quiz-bomba") throw new Error("Este convite não é uma partida do Quiz Bomba.");
      if (snapshot.serverNow) setServerClockOffset(new Date(snapshot.serverNow).getTime() - Date.now());
      setChallenge(snapshot);
      closeStream = openGameChallengeStream(challengeId, (event) => {
        try {
          const data = JSON.parse(event.data) as { snapshot?: GameChallenge; payload?: { snapshot?: GameChallenge } };
          const updated = data.payload?.snapshot ?? data.snapshot;
          if (updated?.gameType === "quiz-bomba") {
            if (updated.serverNow) setServerClockOffset(new Date(updated.serverNow).getTime() - Date.now());
            setChallenge(updated);
            setSelectedAnswer(null);
          }
        } catch { /* ignora eventos malformados */ }
      });
    }).catch((error) => {
      if (active) toast.error(error instanceof Error ? error.message : "Não foi possível carregar o desafio.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; closeStream?.(); };
  }, [challengeId]);

  useEffect(() => {
    if (challenge?.status !== "active") return;
    const interval = window.setInterval(() => setClockNow(Date.now()), 200);
    return () => window.clearInterval(interval);
  }, [challenge?.status]);

  const isMyTurn = challenge?.currentTurnEmail?.toLowerCase() === userEmail;
  const secondsLeft = challenge?.turnExpiresAt
    ? Math.max(0, Math.ceil((new Date(challenge.turnExpiresAt).getTime() - (clockNow + serverClockOffset)) / 1000))
    : BOMB_QUIZ_TURN_SECONDS;
  const challengeVersion = challenge?.stateVersion ?? 0;

  const timeoutTurn = useCallback(async (id: string, version: number) => {
    try {
      await playGameChallenge(id, { action: "timeout", version });
    } catch {
      // Outro participante pode ter registrado a mesma expiração primeiro.
    }
    try { await refreshChallenge(id); } catch { /* SSE ou nova leitura atualizará o estado */ }
  }, [refreshChallenge]);

  useEffect(() => {
    if (!challengeId || challenge?.status !== "active" || secondsLeft > 0) return;
    const timeoutKey = `${challengeId}:${challengeVersion}`;
    if (timeoutSent.current === timeoutKey) return;
    timeoutSent.current = timeoutKey;
    void timeoutTurn(challengeId, challengeVersion);
  }, [challengeId, challenge?.status, challengeVersion, secondsLeft, timeoutTurn]);

  const sendInvite = async () => {
    if (!selectedInvitee) return;
    setSending(true);
    try {
      const invite = await createQuizChallengeInvite(selectedInvitee, "quiz-bomba");
      setChallengeId(invite.id);
      router.replace(`/jogos-novos/quiz-bomba?challenge=${encodeURIComponent(invite.id)}`);
      toast.success("Convite do Quiz Bomba enviado.");
      window.dispatchEvent(new CustomEvent("church:game-challenge-updated"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar o convite.");
    } finally { setSending(false); }
  };

  const answer = async (answerIndex: number) => {
    if (!challenge || !isMyTurn || answering || selectedAnswer !== null) return;
    setSelectedAnswer(answerIndex);
    setAnswering(true);
    try {
      const result = await playGameChallenge(challenge.id, { answerIndex, version: challengeVersion });
      if (result.correct) playConfirmationSound();
      await refreshChallenge(challenge.id);
    } catch (error) {
      setSelectedAnswer(null);
      toast.error(error instanceof Error ? error.message : "A resposta não foi registrada.");
      try { await refreshChallenge(challenge.id); } catch { /* mantém o estado atual até o SSE */ }
    } finally { setAnswering(false); }
  };

  const accept = async () => {
    if (!challenge) return;
    setAnswering(true);
    try {
      const snapshot = await acceptGameChallenge(challenge.id);
      if (snapshot.serverNow) setServerClockOffset(new Date(snapshot.serverNow).getTime() - Date.now());
      setChallenge(snapshot);
      playConfirmationSound();
      toast.success("Desafio aceito! A partida começou.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível aceitar o desafio."); }
    finally { setAnswering(false); }
  };

  const dismiss = async (action: "decline" | "cancel") => {
    if (!challenge) return;
    try {
      if (action === "decline") await declineGameChallenge(challenge.id);
      else await cancelGameChallenge(challenge.id);
      window.dispatchEvent(new CustomEvent("church:game-challenge-updated"));
      onBack();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível encerrar o convite."); }
  };

  const scores = challenge?.scores ?? {};
  const challengerEmail = challenge?.challengerUserEmail.toLowerCase() ?? "";
  const opponentEmail = challenge?.opponentUserEmail.toLowerCase() ?? "";
  const myName = challenge?.challengerUserEmail.toLowerCase() === userEmail ? challenge.challengerName : challenge?.opponentName;
  const opponentName = challenge
    ? (challenge.challengerUserEmail.toLowerCase() === userEmail ? challenge.opponentName : challenge.challengerName)
    : "outro jogador";
  const winnerName = challenge?.winnerEmail
    ? challenge.winnerEmail.toLowerCase() === challengerEmail ? challenge.challengerName : challenge.winnerEmail.toLowerCase() === opponentEmail ? challenge.opponentName : null
    : null;

  if (!challengeId) {
    return <GameLayout title="Quiz Bomba · Desafio" emoji="💣">
      <div className="mx-auto max-w-lg space-y-4 px-1 animate__animated animate__fadeIn">
        <PendingGameChallengesNotice gameType="quiz-bomba" />
        <div className="rounded-xl border border-border bg-card p-5 text-center">
          <div className="mb-3 text-5xl">💣</div>
          <h2 className="font-display text-xl font-bold">Desafie alguém</h2>
          <p className="mt-2 text-sm text-muted-foreground">Cada jogador responde na sua vez. Um erro ou 8 segundos sem resposta explode a bomba.</p>
          {invitees.length > 0 ? <div className="mt-5 flex gap-2">
            <select value={selectedInvitee} onChange={(event) => setSelectedInvitee(event.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm">
              <option value="">Selecione um participante</option>
              {invitees.map((invitee) => <option key={invitee.email} value={invitee.email}>{invitee.name}</option>)}
            </select>
            <Button disabled={!selectedInvitee || sending} onClick={() => void sendInvite()}>{sending ? "Enviando..." : "Convidar"}</Button>
          </div> : <p className="mt-4 text-sm text-muted-foreground">Nenhum participante disponível para desafio.</p>}
          <Button variant="outline" className="mt-4 w-full" onClick={onBack}>Voltar ao jogo solo</Button>
        </div>
      </div>
    </GameLayout>;
  }

  if (loading || !challenge) {
    return <GameLayout title="Quiz Bomba · Desafio" emoji="💣"><p className="py-12 text-center text-sm text-muted-foreground">{loading ? "Carregando desafio..." : "Desafio indisponível."}</p><Button variant="outline" className="mx-auto" onClick={onBack}>Voltar</Button></GameLayout>;
  }

  if (challenge.status === "pending") {
    const isOpponent = challenge.opponentUserEmail.toLowerCase() === userEmail;
    const otherName = isOpponent ? challenge.challengerName : challenge.opponentName;
    return <GameLayout title="Quiz Bomba · Desafio" emoji="💣">
      <div className="mx-auto mt-8 max-w-lg rounded-xl border border-primary/30 bg-primary/5 p-5 text-center animate__animated animate__bounceIn">
        <div className="mb-3 text-6xl">💣</div>
        <h2 className="font-display text-xl font-bold">{isOpponent ? `${otherName} desafiou você` : `Convite enviado para ${otherName}`}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{isOpponent ? "Aceite para começar. O desafiante responde primeiro." : "Aguardando o aceite do participante."}</p>
        <div className="mt-5 flex flex-col gap-2">
          {isOpponent ? <Button disabled={answering} onClick={() => void accept()}>{answering ? "Aceitando..." : "Aceitar desafio"}</Button> : null}
          <Button variant="outline" disabled={answering} onClick={() => void dismiss(isOpponent ? "decline" : "cancel")}>{isOpponent ? "Recusar" : "Cancelar convite"}</Button>
        </div>
      </div>
    </GameLayout>;
  }

  if (challenge.status === "completed") {
    const myScore = scores[userEmail] ?? 0;
    const opponentScore = scores[(challenge.challengerUserEmail.toLowerCase() === userEmail ? opponentEmail : challengerEmail)] ?? 0;
    return <GameLayout title="Quiz Bomba · Resultado" emoji="💣">
      <div className="mx-auto mt-8 max-w-lg rounded-xl border border-primary/30 bg-card p-6 text-center animate__animated animate__bounceIn">
        <div className="mb-3 text-6xl">{winnerName ? winnerName === myName ? "🏆" : "💥" : "🤝"}</div>
        <h2 className="font-display text-2xl font-bold">{winnerName ? winnerName === myName ? "Você venceu!" : `${winnerName} venceu` : "Empate!"}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{myName} {myScore} × {opponentScore} {opponentName}</p>
        <p className="mt-2 text-xs text-muted-foreground">A pontuação foi registrada no ranking geral.</p>
        <Button className="mt-5 w-full" onClick={onBack}>Voltar ao Quiz Bomba</Button>
      </div>
    </GameLayout>;
  }

  const turnQuestion = challenge.currentQuestionData;
  return <GameLayout title="Quiz Bomba · Online" emoji="💣">
    <div className="mx-auto max-w-lg space-y-4 px-1">
      <div className="flex items-center justify-between gap-3">
        <div><p className="font-semibold">{isMyTurn ? "Sua vez" : `Vez de ${opponentName}`}</p><p className="text-xs text-muted-foreground">{challenge.challengerName} × {challenge.opponentName} · pergunta {(challenge.currentQuestion ?? 0) + 1}/{BOMB_QUIZ_QUESTION_COUNT}</p></div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" aria-label={soundEnabled ? "Silenciar relógio" : "Ativar relógio"} onClick={onToggleSound}>{soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}</Button>
          <span className={`min-w-16 rounded-lg px-3 py-2 text-center text-xl font-bold ${secondsLeft <= 3 ? "bg-destructive/10 text-destructive animate-pulse" : "bg-secondary text-secondary-foreground"}`}>💣 {secondsLeft}s</span>
        </div>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full transition-all duration-300 ${secondsLeft <= 3 ? "bg-destructive" : "bg-orange-500"}`} style={{ width: `${Math.max(0, secondsLeft / BOMB_QUIZ_TURN_SECONDS * 100)}%` }} /></div>
      <div key={`bomb-question-${challenge.currentQuestion}`} className="space-y-3 animate__animated animate__fadeInRight">
        <div className="rounded-xl border border-border bg-card p-5 text-center shadow-sm"><p className="font-display text-lg font-bold">{turnQuestion?.question ?? "Preparando a pergunta..."}</p></div>
        <div className="space-y-2">
          {turnQuestion?.options.map((option, index) => <Button key={`${challenge.currentQuestion}-${index}`} variant="outline" disabled={!isMyTurn || answering || selectedAnswer !== null} className="h-auto min-h-12 w-full justify-start whitespace-normal py-3 text-left animate__animated animate__fadeInUp" style={{ animationDelay: `${index * 70}ms`, animationFillMode: "both" }} onClick={() => void answer(index)}>{option}</Button>)}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/50 p-3 text-sm"><p>{challenge.challengerName}: <strong>{scores[challengerEmail] ?? 0} pts</strong></p><p>{challenge.opponentName}: <strong>{scores[opponentEmail] ?? 0} pts</strong></p></div>
    </div>
  </GameLayout>;
}

const BombQuiz = () => {
  const router = useRouter();
  const [onlineMode, setOnlineMode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [questions] = useState(() => shuffle(QUESTIONS));
  const [current, setCurrent] = useState(0);
  const [timer, setTimer] = useState(BOMB_TIME);
  const [streak, setStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [exploded, setExploded] = useState(false);
  const [finished, setFinished] = useState(false);
  const [abandoned, setAbandoned] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [started, setStarted] = useState(false);
  const [runId, setRunId] = useState(() => `bomb-${Date.now()}-${Math.random().toString(36).slice(2)}`);

  useWinnerSound(finished && !abandoned);
  useBombClockSound(started && !exploded && !finished && !onlineMode, soundEnabled);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("challenge")) setOnlineMode(true);
  }, []);

  useEffect(() => {
    if (!started || exploded || finished || selected !== null) return;
    if (timer <= 0) { setExploded(true); return; }
    const t = setTimeout(() => setTimer(ti => ti - 1), 1000);
    return () => clearTimeout(t);
  }, [timer, started, exploded, finished, selected]);

  useEffect(() => {
    if (!started || (!exploded && !finished)) return;
    void recordGameScore({ gameId: 'quiz-bomba', runId, score });
  }, [exploded, finished, score, runId, started]);

  const handleAnswer = (i: number) => {
    if (selected !== null || exploded) return;
    setSelected(i);

    if (i === questions[current].answer) {
      const newStreak = streak + 1;
      const points = 10 + newStreak;
      setStreak(newStreak);
      setScore((value) => value + points);
      if (newStreak > best) setBest(newStreak);
      setTimeout(() => {
        if (current + 1 >= questions.length) { setFinished(true); return; }
        setCurrent(c => c + 1);
        setSelected(null);
        setTimer(Math.max(BOMB_TIME - Math.floor(newStreak / 3), 4)); // gets harder
      }, 600);
    } else {
      setExploded(true);
    }
  };

  const restart = () => {
    setCurrent(0);
    setTimer(BOMB_TIME);
    setStreak(0);
    setScore(0);
    setExploded(false);
    setFinished(false);
    setAbandoned(false);
    setSelected(null);
    setStarted(true);
    setRunId(`bomb-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  };

  const returnToSolo = () => {
    router.replace("/jogos-novos/quiz-bomba");
    setOnlineMode(false);
    setStarted(false);
  };

  if (onlineMode) {
    return <OnlineBombChallenge
      soundEnabled={soundEnabled}
      onToggleSound={() => setSoundEnabled((enabled) => !enabled)}
      onBack={returnToSolo}
    />;
  }

  if (!started) {
    return (
      <GameLayout title="Quiz Bomba" emoji="💣">
        <div className="text-center mt-10 animate-fade-in">
          <div className="text-6xl mb-4 animate-pulse">💣</div>
          <p className="font-display text-xl font-bold mb-2">Quiz Bomba!</p>
          <p className="text-muted-foreground text-sm mb-6">
            Responda antes que a bomba exploda!<br/>
            Um erro = GAME OVER 💥
          </p>
          <PendingGameChallengesNotice gameType="quiz-bomba" />
          <div className="mx-auto flex max-w-sm flex-col gap-2">
            <button onClick={restart} className="btn-game text-lg px-8 py-3 bg-gradient-to-r from-red-500 to-orange-500">💣 Começar solo</button>
            <Button variant="outline" onClick={() => setOnlineMode(true)}>Desafiar alguém online</Button>
          </div>
        </div>
      </GameLayout>
    );
  }

  if (exploded || finished) {
    return (
      <GameLayout title="Quiz Bomba" emoji="💣">
        <div className="text-center mt-10 animate-fade-in">
          <div className="text-7xl mb-4">{finished && !abandoned ? "🏆" : abandoned ? "⏹️" : "💥"}</div>
          <p className="font-display text-2xl font-bold">{finished && !abandoned ? "Partida concluída!" : abandoned ? "Partida encerrada" : "BOOM!"}</p>
          <p className="text-muted-foreground mt-2">Pontos: {score}</p>
          <p className="text-sm text-muted-foreground">Sequência: {streak} acerto{streak !== 1 ? "s" : ""} · Melhor: {best}</p>
          <button onClick={restart} className="btn-game mt-6 bg-gradient-to-r from-red-500 to-orange-500">💣 Tentar Novamente</button>
        </div>
      </GameLayout>
    );
  }

  const question = questions[current];

  return (
    <GameLayout title="Quiz Bomba" emoji="💣">
      <div className="flex justify-between items-center mb-3">
        <span className="text-sm font-semibold">🔥 Streak: {streak} · ⭐ {score} pts</span>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" aria-label={soundEnabled ? "Silenciar relógio" : "Ativar relógio"} onClick={() => setSoundEnabled((enabled) => !enabled)}>{soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}</Button>
          <span className={`text-2xl font-bold ${timer <= 3 ? "text-destructive animate-pulse" : ""}`}>💣 {timer}s</span>
        </div>
      </div>

      {/* Fuse animation */}
      <div className="w-full bg-muted rounded-full h-3 mb-4 overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-1000 ${timer <= 3 ? "bg-destructive" : "bg-orange-500"}`}
          style={{ width: `${(timer / BOMB_TIME) * 100}%` }} />
      </div>

      <div key={`solo-question-${current}`} className="bg-card rounded-xl p-5 shadow-md border border-border mb-4 animate__animated animate__fadeInRight">
        <p className="font-display text-lg font-bold text-center">{question.q}</p>
      </div>

      <div className="space-y-2">
        {question.options.map((opt, i) => {
          let cls = "border-border bg-card";
          if (selected !== null) {
            if (i === question.answer) cls = "!border-primary !bg-primary/10";
            else if (i === selected) cls = "!border-destructive !bg-destructive/10";
          }
          return (
            <button key={i} onClick={() => handleAnswer(i)}
              style={{ animationDelay: `${i * 70}ms`, animationFillMode: "both" }}
              className={`w-full p-4 rounded-lg border-2 text-left font-body font-semibold transition-all active:scale-95 animate__animated animate__fadeInUp ${cls}`}>
              {opt}
            </button>
          );
        })}
      </div>
      <button type="button" onClick={() => { setAbandoned(true); setFinished(true); }} className="mt-5 w-full rounded-lg border border-border px-4 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary">Desistir da partida</button>
    </GameLayout>
  );
};

export default BombQuiz;
