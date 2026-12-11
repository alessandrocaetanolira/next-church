import { Trophy } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import type { EngagementProfile } from '@/services/engagement/engagement-api';

export function ChurchLeaderboard({ entries, email, status = 'ready' }: {
  entries: NonNullable<EngagementProfile['leaderboard']>;
  email?: string | null;
  status?: 'loading' | 'ready' | 'error';
}) {
  const currentEmail = email?.trim().toLowerCase();
  return (
    <Card className="animate__animated animate__fadeIn border-border">
      <div className="flex items-center justify-between border-b border-border px-3 py-3 sm:px-4">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-warning" />
          <h3 className="text-sm font-semibold">Ranking da igreja</h3>
        </div>
        <span className="text-[10px] text-muted-foreground">Desafios + jogos</span>
      </div>
      <div className="space-y-2 p-3 sm:p-4">
        {status === 'loading' && <p role="status" className="py-2 text-center text-xs text-muted-foreground">Carregando ranking…</p>}
        {status === 'error' && <p role="alert" className="py-2 text-center text-xs text-muted-foreground">Não foi possível carregar o ranking.</p>}
        {status === 'ready' && entries.slice(0, 5).map((member, index) => (
          <div key={member.memberId} className={`flex items-center gap-2 rounded-lg px-2.5 py-2 ${member.userEmail?.trim().toLowerCase() === currentEmail && currentEmail ? 'bg-primary/10 ring-1 ring-primary/20' : 'bg-muted/40'}`}>
            <span className="w-5 text-center text-xs font-bold text-muted-foreground">{index + 1}</span>
            <span className="min-w-0 flex-1 truncate text-xs font-medium">{member.memberName}</span>
            <Badge variant={index < 3 ? 'default' : 'secondary'} className="text-[10px]">{member.points} pts</Badge>
          </div>
        ))}
        {status === 'ready' && entries.length === 0 && <p className="py-2 text-center text-xs text-muted-foreground">Nenhum membro aprovado no ranking.</p>}
      </div>
    </Card>
  );
}
