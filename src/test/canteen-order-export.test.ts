import { afterEach, describe, expect, it, vi } from 'vitest';
import { exportSalesExcel, exportSalesPDF, type SalesReportRow } from '@/features/canteen/services/export';

const pdf = vi.hoisted(() => ({ save: vi.fn(), table: vi.fn() }));
vi.mock('jspdf', () => ({ default: class { text() {} save = pdf.save; } }));
vi.mock('jspdf-autotable', () => ({ default: pdf.table }));

const archivedOrder: SalesReportRow = {
  id: 'pedido-123', createdAt: '2026-10-15T12:00:00Z', memberName: 'João',
  paymentMethod: 'pix', orderStatus: 'ready', deletedAt: '2026-10-15T12:30:00Z',
  items: [{ name: 'Café, grande', quantity: 2 }], total: 10,
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('arquivos de vendas e pedidos da cantina', () => {
  it('exibe identificação, estado e quantidade no PDF', () => {
    exportSalesPDF([{ ...archivedOrder, consumerType: 'MEMBER' }]);
    expect(pdf.table).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      body: [['pedido-123', expect.any(String), 'João', 'PIX', 'Arquivado', '2x Café, grande', 'R$ 10.00']],
    }));
    expect(pdf.save).toHaveBeenCalledWith(expect.stringMatching(/^vendas_.*\.pdf$/));
  });

  it('baixa um CSV com os mesmos campos e protege texto interpretável como fórmula', async () => {
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:relatorio');
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.spyOn(window, 'setTimeout').mockImplementation(() => 0);
    exportSalesExcel([{ ...archivedOrder, consumerType: 'MEMBER', memberName: ' =123' }]);

    expect(click).toHaveBeenCalledOnce();
    const blob = createObjectURL.mock.calls[0][0];
    const content = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsText(blob);
    });
    expect(content).toContain('ID,Data,Consumidor,Pagamento,Status,Itens,Total');
    expect(content).toContain(",' =123,PIX,Arquivado,\"2x Café, grande\",10");
  });
});
