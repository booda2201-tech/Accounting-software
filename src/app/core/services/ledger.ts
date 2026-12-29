import { Account, Invoice, JournalEntry, JournalLine, LineItem } from '../models/accounting.models';

export function round(n: number, decimals = 2): number {
  const scale = Math.pow(10, decimals);
  const scaled = Math.round((n + Number.EPSILON) * scale);
  return scaled === 0 ? 0 : scaled / scale;
}

export const sum = (values: number[], decimals = 2): number => {
  const scale = Math.pow(10, decimals);
  const total = values.reduce(
    (acc, value) => acc + Math.round(((Number.isFinite(value) ? value : 0) + Number.EPSILON) * scale),
    0,
  );
  return total === 0 ? 0 : total / scale;
};

export function amounts(items: LineItem[], vatRate = 14, decimals = 2) {
  const subtotal = sum(
    items.map((i) => round(i.qty * i.price, decimals)),
    decimals,
  );
  const vat = vatRate > 0 ? round(subtotal * (vatRate / 100), decimals) : 0;
  return { subtotal, vat, total: round(subtotal + vat, decimals) };
}

export const line = (
  accountId: string,
  debit: number,
  credit = 0,
  costCenterId?: string,
): JournalLine => ({ accountId, debit, credit, description: '', costCenterId });

export function invoiceLines(doc: Invoice) {
  const { subtotal, vat, total, center } = doc;
  if (doc.kind === 'purchase') {
    return [
      line('inventory', subtotal, 0, center),
      ...(vat > 0 ? [line('input', vat)] : []),
      line('ap', 0, total),
    ];
  }
  return [
    line('ar', total),
    line('sales', 0, subtotal, center),
    ...(vat > 0 ? [line('vat', 0, vat)] : []),
  ];
}

export function paymentLines(doc: Invoice, account: string, amount: number) {
  return doc.kind === 'purchase'
    ? [line('ap', amount), line(account, 0, amount)]
    : [line(account, amount), line('ar', 0, amount)];
}

export function entry(
  sequence: number,
  date: string,
  reference: string,
  description: string,
  lines: JournalLine[],
): JournalEntry {
  const number = 'JE-2026-' + (1801 + sequence);
  return { id: crypto.randomUUID(), number, date, reference, description, status: 'posted', lines };
}

export function ledger(
  accounts: Account[],
  entries: JournalEntry[],
  from = '',
  to = '9999',
  center = '',
  decimals = 2,
) {
  const rows = accounts.map((a) => ({ ...a, debit: 0, credit: 0, balance: 0 }));
  const byId = new Map(rows.map((a) => [a.id, a]));
  for (const e of entries) {
    // A reversed entry remains in the ledger along with its offsetting entry.
    if (e.status === 'draft' || e.date < from || e.date > to) continue;
    for (const l of e.lines) {
      const row = byId.get(l.accountId);
      if (!row || (center && l.costCenterId !== center)) continue;
      row.debit = round(row.debit + l.debit, decimals);
      row.credit = round(row.credit + l.credit, decimals);
      row.balance = round((row.debit - row.credit) * (row.nature === 'debit' ? 1 : -1), decimals);
    }
  }
  return rows;
}

export type LedgerRow = ReturnType<typeof ledger>[number];

export function income(rows: LedgerRow[], decimals = 2) {
  const revenue = sum(
    rows.filter((a) => a.code.startsWith('4')).map((a) => a.credit - a.debit),
    decimals,
  );
  const costs = sum(
    rows.filter((a) => a.code.startsWith('5')).map((a) => a.debit - a.credit),
    decimals,
  );
  return {
    revenue,
    costs,
    profit: round(revenue - costs, decimals),
    margin: revenue ? round(((revenue - costs) / revenue) * 100, 2) : 0,
  };
}

export function history(entries: JournalEntry[], ids: string[], from = '', to = '9999') {
  return entries
    .filter((e) => e.status !== 'draft' && e.date >= from && e.date <= to)
    .flatMap((e) =>
      e.lines
        .filter((l) => ids.includes(l.accountId))
        .map((l) => ({
          date: e.date,
          number: e.number,
          description: l.description || e.description,
          debit: l.debit,
          credit: l.credit,
          ref: e.reference,
        })),
    );
}

export const status = (doc: Invoice) =>
  doc.converted
    ? 'تم التحويل'
    : doc.kind === 'quote'
      ? 'ساري'
      : doc.paid >= doc.total
        ? 'مدفوعة'
        : doc.paid > 0
          ? 'سداد جزئي'
          : doc.dueDate < '2026-12-29'
            ? 'متأخرة'
            : 'مرحلة';
