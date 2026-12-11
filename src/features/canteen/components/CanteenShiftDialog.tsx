'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { apiClient } from '@/lib/api';
import { toast } from 'sonner';
import { playConfirmationSound } from '@/lib/notification-sound';

type Team = { id: string; name: string };
type Person = { id: string; name: string; canOperate: boolean; teamIds: string[] };
type Change = {
  shiftId: string;
  revision: number;
  action: 'open' | 'edit' | 'close';
  actorName: string;
  createdAt: string;
  roster: { team: Team | null; members: { id: string; name: string }[] };
};
type ShiftData = {
  active: { id: string; teamId: string | null; revision: number; memberIds: string[] } | null;
  teams: Team[];
  candidates: Person[];
  history: Change[];
  nextHistoryOffset: number | null;
};

const actionLabels = { open: 'Abertura', edit: 'Escala alterada', close: 'Fechamento' };

export function CanteenShiftDialog({ isOpen, userId, onChanged }: { isOpen: boolean; userId: string; onChanged: () => Promise<unknown> }) {
  const [visible, setVisible] = useState(false);
  const [data, setData] = useState<ShiftData | null>(null);
  const [teamId, setTeamId] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [extras, setExtras] = useState(false);
  const [history, setHistory] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const load = async () => {
    setData(null);
    setError('');
    try {
      const loaded = await apiClient.get<ShiftData>('/api/canteen/shifts', { cache: 'no-store' });
      setData(loaded);
      setTeamId(loaded.active?.teamId ?? (loaded.teams.length === 1 ? loaded.teams[0].id : ''));
      const selected = loaded.active?.memberIds ?? [userId];
      setMemberIds(loaded.candidates.filter(({ id }) => selected.includes(id)).map(({ id }) => id));
    } catch {
      setError('Não foi possível carregar a escala.');
    }
  };

  const save = async (action: 'open' | 'edit' | 'close') => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await apiClient.patch('/api/canteen/shifts', { action, shiftId: data?.active?.id, revision: data?.active?.revision, teamId, memberIds });
      setVisible(false);
      toast.success(action === 'open' ? 'Cantina aberta com a equipe escalada.' : action === 'close' ? 'Cantina fechada.' : 'Escala atualizada.');
      playConfirmationSound();
      await onChanged();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível salvar a escala.');
    } finally {
      setSaving(false);
    }
  };

  const loadMoreHistory = async (offset: number) => {
    setLoadingHistory(true);
    try {
      const page = await apiClient.get<Pick<ShiftData, 'history' | 'nextHistoryOffset'>>('/api/canteen/shifts', { cache: 'no-store', query: { historyOffset: offset } });
      setData((current) => {
        if (!current || current.nextHistoryOffset !== offset) return current;
        const keys = new Set(current.history.map(({ shiftId, revision }) => `${shiftId}:${revision}`));
        return { ...current, history: [...current.history, ...page.history.filter(({ shiftId, revision }) => !keys.has(`${shiftId}:${revision}`))], nextHistoryOffset: page.nextHistoryOffset };
      });
    } catch {
      toast.error('Não foi possível carregar mais alterações.');
    } finally {
      setLoadingHistory(false);
    }
  };

  const candidates = data?.candidates.filter((person) => person.teamIds.includes(teamId) || extras || memberIds.includes(person.id)) ?? [];
  const hasOperator = data?.candidates.some((person) => person.canOperate && memberIds.includes(person.id));

  return (
    <Dialog open={visible} onOpenChange={(open) => {
      if (saving) return;
      setVisible(open);
      if (open) {
        setExtras(false);
        setHistory(false);
        void load();
      }
    }}>
      <DialogTrigger asChild><Button size="sm" variant={isOpen ? 'outline' : 'default'}>{isOpen ? 'Gerenciar escala' : 'Abrir cantina'}</Button></DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{data?.active ? 'Equipe do turno' : 'Abrir cantina'}</DialogTitle>
          <DialogDescription>Escolha quem vai trabalhar neste turno.</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {error && <Button variant="outline" size="sm" onClick={() => void load()}>Atualizar escala</Button>}
        {!data && !error && <p role="status">Carregando escala…</p>}
        {data && <>
          <label className="space-y-1 text-sm font-medium">
            Equipe
            <select className="block w-full rounded-md border bg-background p-2" value={teamId} onChange={(event) => setTeamId(event.target.value)} disabled={saving}>
              <option value="">Selecione uma equipe</option>
              {data.teams.map((team) => <option value={team.id} key={team.id}>{team.name}</option>)}
            </select>
          </label>
          {!data.teams.length && <p className="text-sm text-muted-foreground">Cadastre uma equipe no módulo Equipes para abrir a Cantina.</p>}
          {teamId && <fieldset className="space-y-2" disabled={saving}>
            <legend className="text-sm font-medium">Pessoas escaladas</legend>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={extras} onChange={(event) => setExtras(event.target.checked)} /> Mostrar pessoas de fora da equipe</label>
            {candidates.map((person) => (
              <label className="flex items-start gap-2 rounded-md border p-2 text-sm" key={person.id}>
                <input className="mt-1" type="checkbox" checked={memberIds.includes(person.id)} onChange={(event) => {
                  const selected = event.target.checked;
                  setMemberIds((ids) => selected ? [...ids, person.id] : ids.filter((id) => id !== person.id));
                }} />
                <span>{person.name}<span className="block text-xs text-muted-foreground">{person.canOperate ? 'Atendimento de pedidos' : 'Caixa'}{person.teamIds.includes(teamId) ? '' : ' · Fora da equipe'}</span></span>
              </label>
            ))}
            {!hasOperator && <p className="text-sm text-muted-foreground">Escale pelo menos uma pessoa que possa atender pedidos.</p>}
          </fieldset>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setHistory((shown) => !shown)} aria-expanded={history}>Histórico</Button>
            {data.active && <Button variant="outline" disabled={saving} onClick={() => void save('close')}>Fechar cantina</Button>}
            <Button disabled={saving || !teamId || !hasOperator} onClick={() => void save(data.active ? 'edit' : 'open')}>
              {saving ? 'Salvando…' : data.active ? 'Salvar escala' : 'Confirmar abertura'}
            </Button>
          </div>
          {history && <section aria-label="Histórico do turno" className="space-y-2">
            <h3 className="font-semibold">Alterações recentes</h3>
            {!data.history.length && <p className="text-sm text-muted-foreground">Nenhuma alteração registrada.</p>}
            <ul className="divide-y">
              {data.history.map((change) => <li className="py-2 text-sm" key={`${change.shiftId}:${change.revision}`}>
                <p className="font-medium">{actionLabels[change.action]} · {change.actorName}</p>
                <p className="text-muted-foreground">{new Date(change.createdAt).toLocaleString('pt-BR')}</p>
                {change.roster.team && <p>{change.roster.team.name} · {change.roster.members.map(({ name }) => name).join(', ')}</p>}
              </li>)}
            </ul>
            {typeof data.nextHistoryOffset === 'number' && <Button variant="outline" size="sm" disabled={loadingHistory} onClick={() => void loadMoreHistory(data.nextHistoryOffset!)}>
              {loadingHistory ? 'Carregando…' : 'Ver alterações anteriores'}
            </Button>}
          </section>}
        </>}
      </DialogContent>
    </Dialog>
  );
}
