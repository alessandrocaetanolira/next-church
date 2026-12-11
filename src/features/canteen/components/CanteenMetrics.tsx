"use client";

import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BarChart3, CalendarDays, CreditCard, Package, Receipt, ShoppingBag, TrendingUp, UserRound } from 'lucide-react';
import { format, isValid, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useConnectivity } from '@/hooks/use-connectivity';
import { getCanteenAccess } from '@/lib/canteen/access';
import { db } from '@/lib/db';
import { formatCurrency } from '@/lib/utils';
import { syncCanteenSalesFromServer } from '../lib/sync-sales';

type PaymentFilter = 'all' | 'cash' | 'pix' | 'credit' | 'fiado';
type RankedProduct = { id: string; name: string; quantity: number; revenue: number };
type RankedCustomer = { id: string; name: string; purchases: number; total: number };
type PaymentSummary = { method: string; sales: number; total: number };
type PeriodPoint = { key: string; label: string; total: number };

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Dinheiro',
  pix: 'PIX',
  credit: 'Cartão',
  fiado: 'Fiado',
};

function localDateValue(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dateAtLocalStart(value: string) {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return isValid(date) ? date : null;
}

function StatCard({ title, value, detail, icon: Icon }: { title: string; value: string; detail: string; icon: typeof Receipt }) {
  return (
    <Card className="rounded-xl border-border shadow-sm">
      <CardContent className="flex items-center gap-3 p-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{title}</p>
          <p className="truncate text-lg font-bold">{value}</p>
          <p className="text-xs text-muted-foreground">{detail}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function RankingList<T extends { name: string; quantity?: number; purchases?: number; total?: number; revenue?: number }>(
  { rows, kind }: { rows: T[]; kind: 'product' | 'customer' },
) {
  const maxValue = Math.max(1, ...rows.map((row) => kind === 'product' ? row.quantity ?? 0 : row.total ?? 0));
  if (!rows.length) return <p className="py-8 text-center text-sm text-muted-foreground">Sem dados para os filtros selecionados.</p>;

  return (
    <ol className="space-y-4">
      {rows.map((row, index) => {
        const primary = kind === 'product' ? row.quantity ?? 0 : row.total ?? 0;
        const width = Math.max(4, (primary / maxValue) * 100);
        return (
          <li key={`${row.name}-${index}`} className="space-y-1.5">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 truncate"><span className="mr-2 text-muted-foreground">{index + 1}.</span><span className="font-medium">{row.name}</span></span>
              <span className="shrink-0 text-right font-semibold">
                {kind === 'product' ? `${row.quantity} un. · ${formatCurrency(row.revenue ?? 0)}` : formatCurrency(row.total ?? 0)}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${width}%` }} /></div>
            {kind === 'customer' && <p className="text-xs text-muted-foreground">{row.purchases} compras</p>}
          </li>
        );
      })}
    </ol>
  );
}

function CanteenMetricsContent() {
  const { user } = useAuth();
  const online = useConnectivity();
  const access = getCanteenAccess(user);
  const tenantId = user?.tenantId ?? '';
  const sales = useLiveQuery(
    () => access.canViewSales && tenantId
      ? db.sales.filter((sale) => sale.tenantId === tenantId && !sale.deletedAt).toArray()
      : [],
    [access.canViewSales, tenantId],
  );
  const [dateFrom, setDateFrom] = useState(() => localDateValue(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [dateTo, setDateTo] = useState(() => localDateValue(new Date()));
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all');

  useEffect(() => {
    if (access.canViewSales && tenantId && online) {
      void syncCanteenSalesFromServer(tenantId).catch(() => {
        // O relatório continua disponível com os dados locais caso a rede falhe.
      });
    }
  }, [access.canViewSales, online, tenantId]);

  const rangeError = Boolean(dateFrom && dateTo && dateFrom > dateTo);
  const filteredSales = useMemo(() => {
    const from = dateAtLocalStart(dateFrom)?.getTime() ?? Number.NEGATIVE_INFINITY;
    const toDate = dateAtLocalStart(dateTo);
    const to = toDate ? new Date(toDate.getFullYear(), toDate.getMonth(), toDate.getDate(), 23, 59, 59, 999).getTime() : Number.POSITIVE_INFINITY;

    return (sales ?? []).filter((sale) => {
      if (sale.deletedAt || ['pending', 'cancelled'].includes(sale.paymentMethod) || sale.orderStatus === 'cancelled') return false;
      if (paymentFilter !== 'all' && sale.paymentMethod !== paymentFilter) return false;
      const createdAt = new Date(sale.createdAt).getTime();
      return Number.isFinite(createdAt) && createdAt >= from && createdAt <= to;
    });
  }, [dateFrom, dateTo, paymentFilter, sales]);

  const summary = useMemo(() => {
    let units = 0;
    const products = new Map<string, RankedProduct>();
    const customers = new Map<string, RankedCustomer>();
    const payments = new Map<string, PaymentSummary>();
    const periods = new Map<string, number>();
    const from = dateAtLocalStart(dateFrom);
    const to = dateAtLocalStart(dateTo);
    const monthlyBuckets = Boolean(from && to && to.getTime() - from.getTime() > 31 * 86_400_000);

    for (const sale of filteredSales) {
      const amount = Number(sale.total) || 0;
      const payment = payments.get(sale.paymentMethod) ?? { method: sale.paymentMethod, sales: 0, total: 0 };
      payment.sales += 1;
      payment.total += amount;
      payments.set(sale.paymentMethod, payment);

      for (const item of sale.items ?? []) {
        const quantity = Number(item.quantity) || 0;
        const revenue = quantity * (Number(item.price) || 0);
        units += quantity;
        const productId = item.productId || item.name;
        const product = products.get(productId) ?? { id: productId, name: item.name, quantity: 0, revenue: 0 };
        product.quantity += quantity;
        product.revenue += revenue;
        products.set(productId, product);
      }

      if (sale.memberId && sale.memberName) {
        const customer = customers.get(sale.memberId) ?? { id: sale.memberId, name: sale.memberName, purchases: 0, total: 0 };
        customer.purchases += 1;
        customer.total += amount;
        customers.set(sale.memberId, customer);
      }

      const createdAt = new Date(sale.createdAt);
      if (isValid(createdAt)) {
        const key = monthlyBuckets ? format(createdAt, 'yyyy-MM') : format(createdAt, 'yyyy-MM-dd');
        periods.set(key, (periods.get(key) ?? 0) + amount);
      }
    }

    const periodRows: PeriodPoint[] = [...periods.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-12).map(([key, total]) => ({
      key,
      label: format(parseISO(monthlyBuckets ? `${key}-01` : key), monthlyBuckets ? 'MMM/yy' : 'dd/MM', { locale: ptBR }),
      total,
    }));

    return {
      total: filteredSales.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0),
      count: filteredSales.length,
      units,
      average: filteredSales.length ? filteredSales.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0) / filteredSales.length : 0,
      products: [...products.values()].sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue),
      customers: [...customers.values()].sort((a, b) => b.total - a.total || b.purchases - a.purchases),
      payments: [...payments.values()].sort((a, b) => b.total - a.total),
      periods: periodRows,
    };
  }, [dateFrom, dateTo, filteredSales]);

  if (!access.canViewSales) {
    return <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">Você não tem permissão para consultar as métricas da cantina.</CardContent></Card>;
  }

  const maxPeriod = Math.max(1, ...summary.periods.map((point) => point.total));

  return (
    <div className="space-y-4">
      <Card className="rounded-xl border-border shadow-sm">
        <CardContent className="grid gap-3 p-4 sm:grid-cols-[1fr_1fr_minmax(180px,0.8fr)]">
          <div className="space-y-1.5"><Label htmlFor="metrics-date-from">Data inicial</Label><Input id="metrics-date-from" type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="metrics-date-to">Data final</Label><Input id="metrics-date-to" type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => setDateTo(event.target.value)} /></div>
          <div className="space-y-1.5"><Label>Forma de pagamento</Label><Select value={paymentFilter} onValueChange={(value) => setPaymentFilter(value as PaymentFilter)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todas as formas</SelectItem><SelectItem value="cash">Dinheiro</SelectItem><SelectItem value="pix">PIX</SelectItem><SelectItem value="credit">Cartão</SelectItem><SelectItem value="fiado">Fiado</SelectItem></SelectContent></Select></div>
        </CardContent>
      </Card>
      {rangeError ? <p role="alert" className="text-sm text-destructive">A data inicial deve ser anterior à data final.</p> : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard title="Total vendido" value={formatCurrency(summary.total)} detail={`${summary.count} vendas concluídas`} icon={TrendingUp} />
        <StatCard title="Itens vendidos" value={String(summary.units)} detail={`${summary.products.length} produtos diferentes`} icon={ShoppingBag} />
        <StatCard title="Ticket médio" value={formatCurrency(summary.average)} detail="Valor médio por venda" icon={Receipt} />
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-4">
          <TabsTrigger value="overview" className="gap-2"><BarChart3 className="h-4 w-4" />Visão geral</TabsTrigger>
          <TabsTrigger value="products" className="gap-2"><Package className="h-4 w-4" />Produtos</TabsTrigger>
          <TabsTrigger value="customers" className="gap-2"><UserRound className="h-4 w-4" />Clientes</TabsTrigger>
          <TabsTrigger value="payments" className="gap-2"><CreditCard className="h-4 w-4" />Pagamentos</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="grid gap-4 lg:grid-cols-2">
          <Card className="rounded-xl"><CardHeader><CardTitle className="text-base">Vendas no período</CardTitle></CardHeader><CardContent>
            {summary.periods.length ? <div className="flex min-h-48 items-end gap-2 border-b border-border pb-2">
              {summary.periods.map((point) => <div key={point.key} className="flex h-44 min-w-0 flex-1 flex-col items-center justify-end gap-2" title={`${point.label}: ${formatCurrency(point.total)}`}>
                <div className="w-full max-w-10 rounded-t-md bg-primary/80" style={{ height: `${Math.max(4, (point.total / maxPeriod) * 100)}%` }} />
                <span className="text-[10px] text-muted-foreground">{point.label}</span>
              </div>)}
            </div> : <p className="py-8 text-center text-sm text-muted-foreground">Sem vendas no período.</p>}
          </CardContent></Card>
          <Card className="rounded-xl"><CardHeader><CardTitle className="text-base">Mais vendidos</CardTitle></CardHeader><CardContent><RankingList rows={summary.products.slice(0, 5)} kind="product" /></CardContent></Card>
        </TabsContent>

        <TabsContent value="products"><Card className="rounded-xl"><CardHeader><CardTitle className="text-base">Produtos mais vendidos</CardTitle></CardHeader><CardContent><RankingList rows={summary.products.slice(0, 20)} kind="product" /></CardContent></Card></TabsContent>

        <TabsContent value="customers"><Card className="rounded-xl"><CardHeader><CardTitle className="text-base">Clientes que mais compraram</CardTitle><p className="text-sm text-muted-foreground">Ranking de membros identificados pelo valor das compras.</p></CardHeader><CardContent><RankingList rows={summary.customers.slice(0, 20)} kind="customer" /></CardContent></Card></TabsContent>

        <TabsContent value="payments"><Card className="rounded-xl"><CardHeader><CardTitle className="text-base">Vendas por forma de pagamento</CardTitle></CardHeader><CardContent>
          {summary.payments.length ? <div className="space-y-3">{summary.payments.map((payment) => <div key={payment.method} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"><div className="min-w-0"><p className="font-medium">{PAYMENT_LABELS[payment.method] ?? payment.method}</p><p className="text-xs text-muted-foreground">{payment.sales} vendas</p></div><p className="shrink-0 font-semibold">{formatCurrency(payment.total)}</p></div>)}</div> : <p className="py-8 text-center text-sm text-muted-foreground">Sem vendas no período.</p>}
        </CardContent></Card></TabsContent>
      </Tabs>
      {!sales ? <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />Carregando dados das vendas…</p> : null}
    </div>
  );
}

export function CanteenMetrics() {
  return (
    <Tabs defaultValue="canteen" className="space-y-4">
      <TabsList className="grid h-auto w-full grid-cols-1 sm:w-48"><TabsTrigger value="canteen">Cantina</TabsTrigger></TabsList>
      <TabsContent value="canteen" className="mt-0"><CanteenMetricsContent /></TabsContent>
    </Tabs>
  );
}
