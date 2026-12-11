'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { apiClient } from '@/lib/api';
import { formatCurrency } from '@/lib/utils';

type PriceChange = {
  id: string;
  productName: string;
  previousPrice: number;
  price: number;
  previousCost: number;
  cost: number;
  actorName: string;
  reason: string | null;
  createdAt: string;
};

export function PriceHistoryReport() {
  const [rows, setRows] = useState<PriceChange[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = async () => {
    setStatus('loading');
    try {
      setRows(await apiClient.get<PriceChange[]>('/api/canteen/products/price-history', { cache: 'no-store' }));
      setStatus('ready');
    } catch {
      setRows([]);
      setStatus('error');
    }
  };
  const filtered = rows.filter((row) => row.productName.toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR')));

  return (
    <Dialog onOpenChange={(open) => { if (open) void load(); }}>
      <DialogTrigger asChild><Button variant="outline">Histórico de preços</Button></DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-3xl" aria-describedby={undefined}>
        <DialogHeader><DialogTitle>Histórico de preços e custos</DialogTitle></DialogHeader>
        {status === 'loading' && <p role="status">Carregando histórico…</p>}
        {status === 'error' && <div className="space-y-2"><p role="alert">Não foi possível carregar o histórico.</p><Button onClick={() => void load()}>Tentar novamente</Button></div>}
        {status === 'ready' && <>
          <Input aria-label="Filtrar por produto" placeholder="Filtrar por produto" value={search} onChange={(event) => setSearch(event.target.value)} />
          {!filtered.length ? <p role="status">Nenhuma alteração encontrada.</p> : (
            <ul className="divide-y divide-border">
              {filtered.map((row) => (
                <li key={row.id} className="space-y-1 py-3 text-sm">
                  <p className="font-semibold">{row.productName}</p>
                  <p>{new Date(row.createdAt).toLocaleString('pt-BR')} · {row.actorName}</p>
                  {row.previousPrice !== row.price && <p>Preço de {formatCurrency(row.previousPrice)} para {formatCurrency(row.price)}</p>}
                  {row.previousCost !== row.cost && <p>Custo de {formatCurrency(row.previousCost)} para {formatCurrency(row.cost)}</p>}
                  {row.reason && <p>{row.reason}</p>}
                </li>
              ))}
            </ul>
          )}
        </>}
      </DialogContent>
    </Dialog>
  );
}
