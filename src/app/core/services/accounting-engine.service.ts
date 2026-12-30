import { inject, Injectable } from '@angular/core';
import {
  Book,
  BudgetLine,
  BundleComponent,
  CatalogItemType,
  Cheque,
  CurrencyCode,
  CustomerSubscription,
  Employee,
  EmployeeCustody,
  EtaSubmission,
  FiscalYearClose,
  Invoice,
  JournalEntry,
  JournalLine,
  LineItem,
  OperatingExpense,
  OrderMode,
  PayrollLine,
  PayrollRun,
  PosReceipt,
  PosShift,
  Product,
  PurchaseOrder,
  RecurringSchedule,
  ReturnNote,
  ScrapRecord,
  StockBatch,
  StockMovement,
  StockSerial,
  TrackingMode,
  Voucher,
  Warehouse,
  WorkOrder,
  WorkOrderStatus,
  WarehouseTransfer,
  WarehouseType,
} from '../models/accounting.models';
import { CountryPack } from '../models/localization.models';
import { TenantService } from './tenant.service';
import { amounts, entry, income, invoiceLines, ledger, line, paymentLines, round, sum } from './ledger';
import { etaUuid, zatcaUuid } from '../utils/invoice-print.util';
import { formatMoney, toleranceForDecimals } from '../utils/money.util';
import { encodeZatcaTlv, isValidSaudiVat } from '../utils/zatca-tlv.util';

@Injectable({ providedIn: 'root' })
export class AccountingEngineService {
  private t = inject(TenantService);

  private pack(): CountryPack {
    return this.t.countryPack();
  }
  private dec(): 2 | 3 {
    return this.pack().currencyDecimals;
  }
  private vatRate(): number {
    return this.pack().defaultVatRate;
  }
  private baseCurrency(): CurrencyCode {
    return this.pack().currencyCode;
  }
  private tol(): number {
    return toleranceForDecimals(this.dec());
  }
  private fmt(v: number): string {
    return formatMoney(v, this.pack());
  }
  private rawAmt(v: number): string {
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: this.dec(),
      maximumFractionDigits: this.dec(),
      useGrouping: false,
    }).format(v);
  }
  private r(n: number): number {
    return round(n, this.dec());
  }
  private s(values: number[]): number {
    return sum(values, this.dec());
  }

  // ==================== Inventory Helpers ====================
  private ensureWarehouseQty(p: Product, warehouses: Warehouse[]): Record<string, number> {
    if (p.warehouseQty && Object.keys(p.warehouseQty).length) {
      return { ...p.warehouseQty };
    }
    const sellable = warehouses.find((w) => w.isSellable) ?? warehouses[0];
    return sellable ? { [sellable.id]: p.qty } : {};
  }

  private syncProductQty(p: Product, warehouses: Warehouse[]): Product {
    const map = this.ensureWarehouseQty(p, warehouses);
    const sellableIds = new Set(warehouses.filter((w) => w.isSellable).map((w) => w.id));
    const totalSellable = Object.entries(map).reduce(
      (acc, [wId, q]) => acc + (sellableIds.has(wId) ? Math.max(0, q || 0) : 0),
      0,
    );
    const mainWh =
      warehouses.find((w) => w.isSellable && (map[w.id] ?? 0) > 0) ??
      warehouses.find((w) => w.isSellable);
    return {
      ...p,
      warehouseQty: map,
      qty: Math.round(totalSellable),
      warehouse: mainWh?.name ?? p.warehouse,
    };
  }

  private findWarehouse(b: Book, preferredIdOrName?: string): Warehouse {
    if (preferredIdOrName) {
      const byId = b.warehouses.find((w) => w.id === preferredIdOrName);
      if (byId) return byId;
      const byName = b.warehouses.find((w) => w.name === preferredIdOrName);
      if (byName) return byName;
    }
    return b.warehouses.find((w) => w.isSellable) ?? b.warehouses[0];
  }

  private consumeFifoLayers(p: Product, qtyToConsume: number): { cogs: number; layers: Product['fifoLayers'] } {
    const d = this.dec();
    const layers = structuredClone(p.fifoLayers ?? []);
    let remaining = qtyToConsume;
    let cogs = 0;
    const kept = [];
    for (const layer of layers) {
      if (remaining <= 0) {
        kept.push(layer);
        continue;
      }
      const take = Math.min(remaining, layer.qty);
      cogs = round(cogs + take * layer.unitCost, d);
      remaining -= take;
      if (layer.qty - take > 0) {
        kept.push({ ...layer, qty: layer.qty - take });
      }
    }
    if (remaining > 0) {
      cogs = round(cogs + remaining * p.price, d);
    }
    return { cogs, layers: kept };
  }

  private deductFromWarehouse(
    products: Product[],
    warehouses: Warehouse[],
    batches: StockBatch[],
    serials: StockSerial[],
    movements: StockMovement[],
    skuOrName: string,
    qty: number,
    warehouseId: string,
    ref: string,
    type: StockMovement['type'],
    date: string,
    notes: string,
    opts?: { uomFactor?: number; uom?: string; invoiceNumber?: string; customerName?: string; preferredBatchId?: string },
  ): number {
    const d = this.dec();
    const idx = products.findIndex((p) => p.sku === skuOrName || p.name === skuOrName);
    if (idx < 0) return 0;
    const factor = Math.max(1, opts?.uomFactor ?? 1);
    const baseQty = Math.round(qty * factor);
    const p = products[idx];
    const wh = warehouses.find((w) => w.id === warehouseId) ?? warehouses.find((w) => w.isSellable)!;

    // Bundle recursive deduction: deduct components instead of standalone raw cost
    if (p.isBundle && p.bundleComponents?.length) {
      let bundleCogs = 0;
      for (const comp of p.bundleComponents) {
        bundleCogs = round(
          bundleCogs +
            this.deductFromWarehouse(
              products,
              warehouses,
              batches,
              serials,
              movements,
              comp.sku,
              comp.qty * baseQty,
              warehouseId,
              ref,
              type,
              date,
              `${notes} · مكون من ${p.name}`,
            ),
          d,
        );
      }
      const wMap = this.ensureWarehouseQty(p, warehouses);
      wMap[wh.id] = Math.max(0, (wMap[wh.id] ?? 0) - baseQty);
      const updated = this.syncProductQty({ ...p, warehouseQty: wMap }, warehouses);
      products[idx] = updated;
      movements.unshift({
        id: crypto.randomUUID(),
        date,
        ref,
        sku: updated.sku,
        productName: updated.name,
        warehouseId: wh.id,
        warehouseName: wh.name,
        type,
        qtyIn: 0,
        qtyOut: baseQty,
        balanceAfter: updated.qty,
        unitCost: baseQty > 0 ? round(bundleCogs / baseQty, d) : updated.price,
        totalValue: bundleCogs,
        notes,
        uom: opts?.uom ?? updated.baseUom,
      });
      return bundleCogs;
    }

    const wMap = this.ensureWarehouseQty(p, warehouses);
    const availInWh = wMap[wh.id] ?? 0;
    const deducted = Math.min(baseQty, availInWh);
    wMap[wh.id] = Math.max(0, availInWh - deducted);
    // If requested qty exceeds that warehouse, deduct remaining from other sellable warehouses
    let remCross = baseQty - deducted;
    if (remCross > 0) {
      for (const ow of warehouses) {
        if (!ow.isSellable || ow.id === wh.id || remCross <= 0) continue;
        const take = Math.min(remCross, wMap[ow.id] ?? 0);
        if (take > 0) {
          wMap[ow.id] = (wMap[ow.id] ?? 0) - take;
          remCross -= take;
        }
      }
    }
    const fifo = this.consumeFifoLayers(p, baseQty);
    const itemCogs = round(baseQty * p.price, d);
    const updated = this.syncProductQty(
      { ...p, warehouseQty: wMap, fifoLayers: fifo.layers },
      warehouses,
    );
    products[idx] = updated;

    // FEFO batch depletion
    if (updated.trackingMode === 'batch' || opts?.preferredBatchId) {
      let remBatch = baseQty;
      const ordered = batches
        .filter((bt) => bt.sku === updated.sku && bt.qty > 0 && (opts?.preferredBatchId ? bt.id === opts.preferredBatchId : true))
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
      for (const bt of ordered) {
        if (remBatch <= 0) break;
        const take = Math.min(remBatch, bt.qty);
        bt.qty -= take;
        remBatch -= take;
      }
    }

    // Mark matching in-stock serials as sold on sales/POS
    if (updated.trackingMode === 'serial' && type === 'SALE') {
      let remSer = baseQty;
      for (const sr of serials) {
        if (remSer <= 0) break;
        if (sr.sku === updated.sku && sr.status === 'in_stock') {
          sr.status = 'sold';
          sr.invoiceNumber = opts?.invoiceNumber ?? ref;
          sr.customerName = opts?.customerName;
          sr.date = date;
          remSer--;
        }
      }
    }

    movements.unshift({
      id: crypto.randomUUID(),
      date,
      ref,
      sku: updated.sku,
      productName: updated.name,
      warehouseId: wh.id,
      warehouseName: wh.name,
      type,
      qtyIn: 0,
      qtyOut: baseQty,
      balanceAfter: updated.qty,
      unitCost: updated.price,
      totalValue: itemCogs,
      notes,
      uom: opts?.uom ?? updated.baseUom,
    });
    return itemCogs;
  }

  private addToWarehouse(
    products: Product[],
    warehouses: Warehouse[],
    batches: StockBatch[],
    movements: StockMovement[],
    skuOrName: string,
    qty: number,
    unitCost: number,
    warehouseId: string,
    ref: string,
    type: StockMovement['type'],
    date: string,
    notes: string,
    opts?: { uomFactor?: number; uom?: string; batchNo?: string; expiryDate?: string },
  ) {
    const d = this.dec();
    const factor = Math.max(1, opts?.uomFactor ?? 1);
    const baseQty = Math.round(qty * factor);
    const baseUnitCost = round(unitCost / factor, d);
    const wh = warehouses.find((w) => w.id === warehouseId) ?? warehouses.find((w) => w.isSellable)!;
    const idx = products.findIndex((p) => p.sku === skuOrName || p.name === skuOrName);

    if (idx < 0) {
      const sku = 'LOT-' + (1000 + products.length);
      const newP: Product = this.syncProductQty(
        {
          sku,
          name: skuOrName.trim(),
          qty: baseQty,
          price: baseUnitCost,
          salePrice: round(baseUnitCost * 1.25, d),
          warehouse: wh.name,
          minimum: 5,
          maxStock: 100,
          baseUom: 'قطعة',
          trackingMode: opts?.batchNo ? 'batch' : 'none',
          warehouseQty: { [wh.id]: baseQty },
          fifoLayers: [
            { id: crypto.randomUUID(), date, qty: baseQty, unitCost: baseUnitCost, ref, warehouseId: wh.id },
          ],
        },
        warehouses,
      );
      products.push(newP);
      movements.unshift({
        id: crypto.randomUUID(),
        date,
        ref,
        sku: newP.sku,
        productName: newP.name,
        warehouseId: wh.id,
        warehouseName: wh.name,
        type,
        qtyIn: baseQty,
        qtyOut: 0,
        balanceAfter: newP.qty,
        unitCost: baseUnitCost,
        totalValue: round(baseQty * baseUnitCost, d),
        notes,
        batchNo: opts?.batchNo,
        uom: opts?.uom ?? newP.baseUom,
      });
      return newP;
    }

    const p = products[idx];
    const oldQty = Math.max(0, p.qty);
    const newWeightedCost =
      type === 'RETURN_IN'
        ? p.price
        : round((oldQty * p.price + baseQty * baseUnitCost) / Math.max(1, oldQty + baseQty), d);
    const wMap = this.ensureWarehouseQty(p, warehouses);
    wMap[wh.id] = (wMap[wh.id] ?? 0) + baseQty;
    const fifoLayers = [
      ...(p.fifoLayers ?? []),
      { id: crypto.randomUUID(), date, qty: baseQty, unitCost: baseUnitCost, ref, warehouseId: wh.id },
    ];
    const updated = this.syncProductQty(
      { ...p, price: newWeightedCost, warehouseQty: wMap, fifoLayers },
      warehouses,
    );
    products[idx] = updated;

    if (opts?.batchNo && opts?.expiryDate) {
      const existing = batches.find(
        (bt) => bt.sku === updated.sku && bt.batchNo === opts.batchNo && bt.warehouseId === wh.id,
      );
      if (existing) {
        existing.qty += baseQty;
      } else {
        batches.push({
          id: crypto.randomUUID(),
          sku: updated.sku,
          productName: updated.name,
          batchNo: opts.batchNo,
          expiryDate: opts.expiryDate,
          warehouseId: wh.id,
          qty: baseQty,
          unitCost: baseUnitCost,
        });
      }
    }

    movements.unshift({
      id: crypto.randomUUID(),
      date,
      ref,
      sku: updated.sku,
      productName: updated.name,
      warehouseId: wh.id,
      warehouseName: wh.name,
      type,
      qtyIn: baseQty,
      qtyOut: 0,
      balanceAfter: updated.qty,
      unitCost: baseUnitCost,
      totalValue: round(baseQty * baseUnitCost, d),
      notes,
      batchNo: opts?.batchNo,
      uom: opts?.uom ?? updated.baseUom,
    });
    return updated;
  }

  computeEmployeePayrollStats(
    basicSalary: number,
    allowances: number,
    nationality: 'local' | 'expat' = 'local',
    serviceYears = 1,
    pack: CountryPack = this.pack(),
  ) {
    const dec = pack.currencyDecimals;
    const gross = round((basicSalary || 0) + (allowances || 0), dec);
    const years = Math.max(0.5, serviceYears || 1);
    if (pack.payrollPack === 'SA_GOSI_EOSB') {
      const socialInsurance = nationality === 'local' ? round(gross * 0.0975, dec) : 0;
      const eosbAccrual = years <= 5 ? round((gross * 0.5) / 12, dec) : round(gross / 12, dec);
      return { socialInsurance, incomeTax: 0, eosbAccrual };
    }
    if (pack.payrollPack === 'KW_PIFSS_EOSB') {
      const socialInsurance = nationality === 'local' ? round(gross * 0.105, dec) : 0;
      const eosbAccrual = years <= 5 ? round((gross * (15 / 26)) / 12, dec) : round(gross / 12, dec);
      return { socialInsurance, incomeTax: 0, eosbAccrual };
    }
    return { socialInsurance: 0, incomeTax: 0, eosbAccrual: 0 };
  }

  summarize(lines: JournalLine[]) {
    const totalDebit = this.s(lines.map((l) => this.r(l.debit || 0)));
    const totalCredit = this.s(lines.map((l) => this.r(l.credit || 0)));
    return {
      totalDebit,
      totalCredit,
      difference: this.r(Math.abs(totalDebit - totalCredit)),
      balanced: totalDebit > 0 && totalDebit === totalCredit,
    };
  }

  reject(reason: string) {
    this.t.notify(reason);
    return false;
  }

  post(e: JournalEntry, patch: Partial<Book> = {}, message = 'تم اعتماد وترحيل القيد بنجاح') {
    const b = this.t.book();
    const d = this.dec();
    if (!e.date || (!e.date.startsWith('2026-') && !e.date.startsWith('2027-')))
      return this.reject('اختر تاريخاً خلال السنة المالية 2026 أو افتتاح 2027');
    if (b.locks.includes(e.date.slice(0, 7)))
      return this.reject('الفترة المالية مغلقة · لا يمكن الترحيل');
    if (!this.summarize(e.lines).balanced) return this.reject('القيد غير متزن');
    if (
      e.lines.some(
        (l) =>
          !b.accounts.some((a) => a.id === l.accountId) ||
          [l.debit, l.credit].some((n) => !Number.isFinite(n) || n < 0 || round(n, d) !== n) ||
          l.debit * l.credit !== 0,
      )
    )
      return this.reject(
        `تحقق من الحساب والمبالغ · أدخل جانباً واحداً بـ ${d === 3 ? 'ثلاث منازل' : 'منزلتين'} عشرية`,
      );
    this.t.save(
      {
        ...patch,
        entries: [
          { ...e, status: 'posted' },
          ...(patch.entries ?? b.entries).filter((old) => old.id !== e.id),
        ],
      },
      e.description || 'ترحيل قيد يومية',
      e.reference || e.number,
      message,
    );
    return true;
  }

  record(
    ref: string,
    description: string,
    lines: JournalLine[],
    patch: Partial<Book>,
    message: string,
  ) {
    return this.post(
      entry(this.t.entries().length, this.t.date(), ref, description, lines),
      patch,
      message,
    );
  }

  reverse(e: JournalEntry) {
    if (e.status !== 'posted' || !e.manual) return;
    const rev = entry(
      this.t.entries().length,
      e.date,
      e.number,
      'قيد عكسي · ' + e.number,
      e.lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit })),
    );
    this.post(
      rev,
      {
        entries: this.t
          .entries()
          .map((row) => (row.id === e.id ? { ...row, status: 'reversed' } : row)),
      },
      'تم ترحيل القيد العكسي',
    );
  }

  issue(
    kind: Invoice['kind'],
    partyId: string,
    items: LineItem[],
    center: string,
    quote?: Invoice,
    currency: CurrencyCode = this.baseCurrency(),
    fxRate?: number,
    warehouseId?: string,
  ) {
    const b = this.t.book();
    const d = this.dec();
    const vr = this.vatRate();
    const party = b.parties.find((p) => p.id === partyId && p.vendor === (kind === 'purchase'));
    if (
      !party ||
      !items.length ||
      items.some(
        (i) =>
          !i.name.trim() ||
          !(i.qty > 0 && i.price > 0) ||
          !Number.isFinite(i.qty * i.price) ||
          round(i.price, d) !== i.price ||
          !Number.isInteger(i.qty),
      ) ||
      amounts(items, vr, d).total <= 0
    )
      return this.reject('أكمل بيانات البنود بمبالغ موجبة');
    if (quote && !b.invoices.some((i) => i.id === quote.id && !i.converted)) return false;
    const base = this.baseCurrency();
    const rate =
      currency === base
        ? 1
        : fxRate && fxRate > 0
          ? fxRate
          : (b.currencies.find((c) => c.code === currency)?.rate ?? 1);
    const originalTotal = amounts(items, vr, d).total;
    const convertedItems =
      rate === 1
        ? structuredClone(items)
        : items.map((i) => ({ ...i, price: round(i.price * rate, d) }));
    const number =
      { sale: 'INV', purchase: 'BILL', quote: 'QT' }[kind] + '-2026-' + (1900 + b.invoices.length);
    const date = this.t.date();
    const targetWh = this.findWarehouse(b, warehouseId);
    const doc: Invoice = {
      id: crypto.randomUUID(),
      number,
      kind,
      partyId,
      items: convertedItems,
      center,
      paid: 0,
      date,
      dueDate: new Date(Date.parse(date) + 30 * 86400000).toISOString().slice(0, 10),
      ...amounts(convertedItems, vr, d),
      currency,
      fxRate: rate,
      originalTotal,
      warehouseId: targetWh?.id,
    };
    const invoices = [
      doc,
      ...b.invoices.map((i) => (i.id === quote?.id ? { ...i, converted: number } : i)),
    ];
    if (kind === 'quote') {
      this.t.save({ invoices }, 'إنشاء عرض سعر', number, 'تم حفظ عرض السعر');
      return true;
    }
    const products = b.products.map((p) => ({ ...p, warehouseQty: { ...(p.warehouseQty ?? {}) } }));
    const batches = b.stockBatches.map((bt) => ({ ...bt }));
    const serials = b.stockSerials.map((sr) => ({ ...sr }));
    const movements = [...b.stockMovements];
    const patch: Partial<Book> = { invoices };
    let cogsTotal = 0;
    let serviceRevTotal = 0;
    let deferredRevTotal = 0;
    const newSubs: CustomerSubscription[] = [];

    if (kind === 'purchase') {
      for (const item of convertedItems) {
        const whId = item.warehouseId ?? targetWh.id;
        this.addToWarehouse(
          products,
          b.warehouses,
          batches,
          movements,
          item.sku || item.name.trim(),
          item.qty,
          item.price,
          whId,
          number,
          'PURCHASE',
          date,
          'فاتورة مشتريات · ' + party.name,
          { uomFactor: item.uomFactor ?? 1, uom: item.uom },
        );
      }
      patch.products = products;
      patch.stockBatches = batches;
      patch.stockMovements = movements;
    } else if (kind === 'sale') {
      for (const item of convertedItems) {
        const whId = item.warehouseId ?? targetWh.id;
        const matchedProd = products.find(
          (p) => (item.sku && p.sku === item.sku) || p.name === item.name.trim(),
        );
        const itemType = item.itemType ?? matchedProd?.itemType ?? 'stock';
        const lineSub = round(item.qty * item.price, d);

        if (itemType === 'service') {
          serviceRevTotal = round(serviceRevTotal + lineSub, d);
        } else if (itemType === 'subscription') {
          const defer = item.deferRevenue ?? matchedProd?.subscriptionMeta?.deferRevenue ?? true;
          if (defer) deferredRevTotal = round(deferredRevTotal + lineSub, d);
          else serviceRevTotal = round(serviceRevTotal + lineSub, d);
          const days = matchedProd?.subscriptionMeta?.durationDays ?? 365;
          const totalVisits = matchedProd?.subscriptionMeta?.visits ?? 10;
          newSubs.push({
            id: `SUB-${number}-${newSubs.length + 1}`,
            number: `SUB-${b.subscriptions.length + newSubs.length + 301}`,
            partyId: party.id,
            customerName: party.name,
            packageName: item.name,
            price: lineSub,
            startDate: date,
            endDate: new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10),
            totalVisits,
            usedVisits: 0,
            deferred: defer,
            status: 'ساري',
            visitsLog: [],
          });
        } else if (itemType === 'recipe' && matchedProd?.recipeIngredients?.length) {
          for (const ing of matchedProd.recipeIngredients) {
            cogsTotal = round(
              cogsTotal +
                this.deductFromWarehouse(
                  products,
                  b.warehouses,
                  batches,
                  serials,
                  movements,
                  ing.sku,
                  ing.qty * item.qty,
                  whId,
                  number,
                  'SALE',
                  date,
                  `استهلاك وصفة (${matchedProd.name}) · ${party.name}`,
                  { uomFactor: 1, uom: ing.unitLabel },
                ),
              d,
            );
          }
        } else {
          cogsTotal = round(
            cogsTotal +
              this.deductFromWarehouse(
                products,
                b.warehouses,
                batches,
                serials,
                movements,
                item.sku || item.name.trim(),
                item.qty,
                whId,
                number,
                'SALE',
                date,
                'فاتورة مبيعات · ' + party.name,
                {
                  uomFactor: item.uomFactor ?? 1,
                  uom: item.uom,
                  invoiceNumber: number,
                  customerName: party.name,
                },
              ),
            d,
          );
        }
      }
      doc.cogsTotal = cogsTotal;
      patch.products = products;
      patch.stockBatches = batches;
      patch.stockSerials = serials;
      patch.stockMovements = movements;
      if (newSubs.length) patch.subscriptions = [...newSubs, ...b.subscriptions];
    }
    // Automatically queue e-invoicing document for sales when provider is ETA or ZATCA
    const provider = this.pack().eInvoicingProvider;
    if (kind === 'sale' && (provider === 'ETA' || provider === 'ZATCA')) {
      const isZatca = provider === 'ZATCA';
      const qDoc: EtaSubmission = {
        id: (isZatca ? 'ZATCA-' : 'ETA-') + number,
        docNumber: number,
        docType: 'Invoice',
        partyName: party.name,
        partyTaxId: party.taxId,
        date,
        subtotal: doc.subtotal,
        vat: doc.vat,
        total: doc.total,
        uuid: '',
        status: 'بانتظار الإرسال',
        ...(isZatca
          ? {
              clearanceMode: 'B2B_CLEARANCE' as const,
              zatcaTlv: encodeZatcaTlv({
                sellerName: this.t.selectedTenant().name,
                vatNumber: this.t.selectedTenant().taxId,
                timestamp: `${date}T12:00:00Z`,
                totalWithVat: this.rawAmt(doc.total),
                vatTotal: this.rawAmt(doc.vat),
              }),
            }
          : {}),
      };
      patch.etaSubmissions = [qDoc, ...b.etaSubmissions];
    }
    const goodsRev = Math.max(0, round(doc.subtotal - serviceRevTotal - deferredRevTotal, d));
    const jLines: JournalLine[] =
      kind === 'sale'
        ? [
            line('ar', doc.total),
            ...(goodsRev > 0 ? [line('sales', 0, goodsRev, center)] : []),
            ...(serviceRevTotal > 0 ? [line('serviceRevenue', 0, serviceRevTotal, center)] : []),
            ...(deferredRevTotal > 0 ? [line('deferredRevenue', 0, deferredRevTotal, center)] : []),
            ...(doc.vat > 0 ? [line('vat', 0, doc.vat)] : []),
            ...(cogsTotal > 0 ? [line('expense', cogsTotal, 0, center), line('inventory', 0, cogsTotal)] : []),
          ]
        : invoiceLines(doc);
    return this.record(
      number,
      (kind === 'sale' ? 'فاتورة مبيعات وتكلفة · ' : 'فاتورة مشتريات · ') + party.name,
      jLines,
      patch,
      quote ? 'تم تحويل العرض إلى فاتورة وترحيل القيد والتكلفة' : 'تم حفظ الفاتورة وترحيل القيد المتزن والتكلفة',
    );
  }

  pay(id: string, amount: number, account: string) {
    const b = this.t.book();
    const d = this.dec();
    const doc = b.invoices.find((x) => x.id === id);
    if (
      !doc ||
      doc.kind === 'quote' ||
      !(amount > 0) ||
      round(amount, d) !== amount ||
      amount > round(doc.total - doc.paid, d)
    )
      return this.reject('تحقق من المبلغ المتبقي');
    if (this.t.date() < doc.date) return this.reject('اختر فترة لا تسبق تاريخ الفاتورة');
    const type = doc.kind === 'sale' ? 'قبض' : 'صرف';
    return this.voucher(
      type,
      account,
      amount,
      b.parties.find((p) => p.id === doc.partyId)!.name + ' · ' + doc.number,
      doc,
    );
  }

  voucher(
    type: Voucher['type'],
    account: string,
    amount: number,
    description: string,
    doc?: Invoice,
    currency: CurrencyCode = this.baseCurrency(),
    fxRate?: number,
  ) {
    const b = this.t.book();
    const d = this.dec();
    const out = type !== 'قبض';
    if (!(amount > 0) || !description.trim()) return this.reject('أدخل البيان ومبلغاً موجباً');
    const base = this.baseCurrency();
    const rate =
      currency === base
        ? 1
        : fxRate && fxRate > 0
          ? fxRate
          : (b.currencies.find((c) => c.code === currency)?.rate ?? 1);
    const baseAmount = round(amount * rate, d);
    if (out && (this.t.accounts().find((a) => a.id === account)?.balance ?? 0) < baseAmount)
      return this.reject('الرصيد المتاح لا يكفي');
    const number = { قبض: 'RV', صرف: 'PV', تحويل: 'TR' }[type] + '-' + (1001 + b.vouchers.length);
    const v: Voucher = {
      number,
      date: this.t.date(),
      description,
      account,
      type,
      amount: baseAmount,
      invoiceId: doc?.id,
      currency,
      fxRate: rate,
      originalAmount: amount,
    };
    const other =
      type === 'تحويل' ? (account === 'cash' ? 'bank' : 'cash') : out ? 'general' : 'other';
    const lines = doc
      ? paymentLines(doc, account, baseAmount)
      : [line(out ? other : account, baseAmount), line(out ? account : other, 0, baseAmount)];
    const patch: Partial<Book> = { vouchers: [v, ...b.vouchers] };
    if (doc)
      patch.invoices = b.invoices.map((x) =>
        x.id === doc.id ? { ...x, paid: round(x.paid + baseAmount, d) } : x,
      );
    return this.record(
      number,
      type + ' · ' + description,
      lines,
      patch,
      'تم تسجيل ' + type + ' وترحيل القيد',
    );
  }

  // ==================== 1. Operating Expenses & Custody ====================
  recordExpense(input: {
    accountId: string;
    center: string;
    amount: number;
    vatIncluded: boolean;
    paymentSource: 'cash' | 'bank' | 'custody';
    custodyId?: string;
    receiptRef: string;
    notes: string;
    approveNow: boolean;
  }) {
    const b = this.t.book();
    const d = this.dec();
    const vr = this.vatRate();
    if (!(input.amount > 0) || !Number.isFinite(input.amount) || round(input.amount, d) !== input.amount)
      return this.reject('أدخل مبلغاً موجباً صحيحاً');
    if (!b.accounts.some((a) => a.id === input.accountId))
      return this.reject('اختر حساب المصروف');
    const applyVat = input.vatIncluded && vr > 0;
    const vat = applyVat ? round(input.amount * (vr / 100), d) : 0;
    const total = round(input.amount + vat, d);
    if (input.paymentSource === 'custody') {
      const cust = b.custodies.find((c) => c.id === input.custodyId);
      if (!cust) return this.reject('اختر عُهدة الموظف');
      if (input.approveNow && round(cust.issued - cust.settled, d) < total)
        return this.reject('رصيد العُهدة المتبقي لا يكفي لتغطية المصروف');
    } else if (input.approveNow) {
      const bal = this.t.accounts().find((a) => a.id === input.paymentSource)?.balance ?? 0;
      if (bal < total) return this.reject('الرصيد المتاح في حساب الدفع لا يكفي');
    }
    const number = 'EXP-2026-' + (401 + b.expenses.length);
    const exp: OperatingExpense = {
      id: crypto.randomUUID(),
      number,
      date: this.t.date(),
      accountId: input.accountId,
      center: input.center || b.centers[0],
      amount: input.amount,
      vatIncluded: applyVat,
      vat,
      total,
      paymentSource: input.paymentSource,
      custodyId: input.paymentSource === 'custody' ? input.custodyId : undefined,
      receiptRef: input.receiptRef.trim() || '—',
      notes: input.notes.trim() || 'مصروف تشغيلي',
      status: input.approveNow ? 'معتمد' : 'بانتظار الاعتماد',
    };
    const patch: Partial<Book> = { expenses: [exp, ...b.expenses] };
    if (!input.approveNow) {
      this.t.save(patch, 'تسجيل مصروف بانتظار الاعتماد', number, 'تم حفظ المصروف بانتظار الاعتماد');
      return true;
    }
    if (input.paymentSource === 'custody' && input.custodyId) {
      patch.custodies = b.custodies.map((c) =>
        c.id === input.custodyId
          ? { ...c, settled: round(c.settled + total, d), lastDate: exp.date }
          : c,
      );
    }
    const creditAcc = input.paymentSource === 'custody' ? 'custody' : input.paymentSource;
    return this.record(
      number,
      'مصروف تشغيلي · ' + exp.notes,
      [
        line(exp.accountId, exp.amount, 0, exp.center),
        ...(exp.vat > 0 ? [line('input', exp.vat)] : []),
        line(creditAcc, 0, exp.total),
      ],
      patch,
      'تم تسجيل المصروف وترحيل القيد المتزن',
    );
  }

  approveExpense(id: string) {
    const b = this.t.book();
    const d = this.dec();
    const exp = b.expenses.find((e) => e.id === id);
    if (!exp || exp.status === 'معتمد') return false;
    const patch: Partial<Book> = {
      expenses: b.expenses.map((e) => (e.id === id ? { ...e, status: 'معتمد' } : e)),
    };
    if (exp.paymentSource === 'custody' && exp.custodyId) {
      const cust = b.custodies.find((c) => c.id === exp.custodyId);
      if (!cust || round(cust.issued - cust.settled, d) < exp.total)
        return this.reject('رصيد العُهدة المتبقي لا يكفي للاعتماد');
      patch.custodies = b.custodies.map((c) =>
        c.id === exp.custodyId
          ? { ...c, settled: round(c.settled + exp.total, d), lastDate: this.t.date() }
          : c,
      );
    }
    const creditAcc = exp.paymentSource === 'custody' ? 'custody' : exp.paymentSource;
    return this.record(
      exp.number,
      'اعتماد مصروف · ' + exp.notes,
      [
        line(exp.accountId, exp.amount, 0, exp.center),
        ...(exp.vat > 0 ? [line('input', exp.vat)] : []),
        line(creditAcc, 0, exp.total),
      ],
      patch,
      'تم اعتماد المصروف وترحيل القيد',
    );
  }

  createCustody(
    employeeName: string,
    title: string,
    limit: number,
    initialAmount: number,
    source: 'cash' | 'bank',
  ) {
    const b = this.t.book();
    if (!employeeName.trim() || !(limit > 0) || !(initialAmount > 0))
      return this.reject('أكمل بيانات العُهدة بمبالغ موجبة');
    if (initialAmount > limit) return this.reject('المبلغ المصروف يتجاوز سقف العُهدة');
    const bal = this.t.accounts().find((a) => a.id === source)?.balance ?? 0;
    if (bal < initialAmount) return this.reject('الرصيد المتاح لا يكفي');
    const cust: EmployeeCustody = {
      id: 'CUST-' + (101 + b.custodies.length),
      employeeName: employeeName.trim(),
      title: title.trim() || 'موظف',
      limit,
      issued: initialAmount,
      settled: 0,
      lastDate: this.t.date(),
    };
    return this.record(
      cust.id,
      'صرف عُهدة جديدة · ' + cust.employeeName,
      [line('custody', initialAmount), line(source, 0, initialAmount)],
      { custodies: [cust, ...b.custodies] },
      'تم صرف العُهدة وترحيل القيد',
    );
  }

  issueCustody(custodyId: string, amount: number, source: 'cash' | 'bank', notes: string) {
    const b = this.t.book();
    const d = this.dec();
    const cust = b.custodies.find((c) => c.id === custodyId);
    if (!cust || !(amount > 0)) return this.reject('تحقق من بيانات الصرف');
    if (round(cust.issued - cust.settled + amount, d) > cust.limit)
      return this.reject('المبلغ المطلوب يتجاوز سقف العُهدة المعتمد');
    const bal = this.t.accounts().find((a) => a.id === source)?.balance ?? 0;
    if (bal < amount) return this.reject('الرصيد المتاح لا يكفي');
    return this.record(
      cust.id,
      'تعزيز عُهدة · ' + cust.employeeName + (notes ? ' · ' + notes : ''),
      [line('custody', amount), line(source, 0, amount)],
      {
        custodies: b.custodies.map((c) =>
          c.id === custodyId
            ? { ...c, issued: round(c.issued + amount, d), lastDate: this.t.date() }
            : c,
        ),
      },
      'تم تعزيز العُهدة وترحيل القيد',
    );
  }

  settleCustody(
    custodyId: string,
    accountId: string,
    center: string,
    amount: number,
    vatIncluded: boolean,
    receiptRef: string,
    notes: string,
  ) {
    return this.recordExpense({
      accountId,
      center,
      amount,
      vatIncluded,
      paymentSource: 'custody',
      custodyId,
      receiptRef,
      notes: notes || 'تسوية عُهدة موظف',
      approveNow: true,
    });
  }

  // ==================== 2. Payroll, Advances & GCC EOSB ====================
  addEmployee(emp: Omit<Employee, 'id' | 'code' | 'activeAdvance' | 'active'>) {
    const b = this.t.book();
    const pack = this.pack();
    if (!emp.name.trim() || !(emp.basicSalary > 0))
      return this.reject('أدخل اسم الموظف والراتب الأساسي');
    let socialInsurance = emp.socialInsurance;
    let incomeTax = emp.incomeTax;
    let eosbAccrual = emp.eosbAccrual ?? 0;
    if (pack.payrollPack !== 'EG_TAX_INSURANCE') {
      const calc = this.computeEmployeePayrollStats(
        emp.basicSalary,
        emp.allowances,
        emp.nationality ?? 'local',
        emp.serviceYears ?? 1,
        pack,
      );
      socialInsurance = calc.socialInsurance;
      incomeTax = 0;
      eosbAccrual = calc.eosbAccrual;
    }
    const created: Employee = {
      ...emp,
      socialInsurance,
      incomeTax,
      eosbAccrual,
      id: crypto.randomUUID(),
      code: 'EMP-' + String(b.employees.length + 1).padStart(3, '0'),
      activeAdvance: 0,
      active: true,
    };
    this.t.save(
      { employees: [...b.employees, created] },
      'إضافة موظف جديد',
      created.name,
      'تم إضافة الموظف بنجاح',
    );
    return true;
  }

  issueAdvance(
    employeeId: string,
    amount: number,
    monthlyDeduction: number,
    source: 'cash' | 'bank',
    notes: string,
  ) {
    const b = this.t.book();
    const d = this.dec();
    const emp = b.employees.find((e) => e.id === employeeId);
    if (!emp || !(amount > 0) || !(monthlyDeduction > 0))
      return this.reject('تحقق من قيمة السُلفة والقسط الشهري');
    const bal = this.t.accounts().find((a) => a.id === source)?.balance ?? 0;
    if (bal < amount) return this.reject('الرصيد المتاح لا يكفي لصرف السُلفة');
    const ref = 'ADV-' + emp.code + '-' + (b.entries.length + 1);
    return this.record(
      ref,
      'صرف سُلفة موظف · ' + emp.name + (notes ? ' · ' + notes : ''),
      [line('advances', amount), line(source, 0, amount)],
      {
        employees: b.employees.map((e) =>
          e.id === employeeId
            ? {
                ...e,
                activeAdvance: round(e.activeAdvance + amount, d),
                monthlyDeduction: Math.min(round(e.activeAdvance + amount, d), monthlyDeduction),
              }
            : e,
        ),
      },
      'تم صرف السُلفة وترحيل القيد',
    );
  }

  previewPayrollLines(): PayrollLine[] {
    const d = this.dec();
    const pack = this.pack();
    return this.t
      .book()
      .employees.filter((e) => e.active)
      .map((e) => {
        const gross = round(e.basicSalary + e.allowances, d);
        const advanceDeduction =
          e.activeAdvance > 0 ? Math.min(e.activeAdvance, e.monthlyDeduction || e.activeAdvance) : 0;
        const tax = pack.payrollPack === 'EG_TAX_INSURANCE' ? e.incomeTax : 0;
        const netSalary = round(gross - e.socialInsurance - tax - advanceDeduction, d);
        const eosb =
          e.eosbAccrual ??
          this.computeEmployeePayrollStats(
            e.basicSalary,
            e.allowances,
            e.nationality ?? 'local',
            e.serviceYears ?? 1,
            pack,
          ).eosbAccrual;
        return {
          employeeId: e.id,
          code: e.code,
          name: e.name,
          title: e.title,
          center: e.center,
          basicSalary: e.basicSalary,
          allowances: e.allowances,
          gross,
          socialInsurance: e.socialInsurance,
          incomeTax: tax,
          advanceDeduction,
          netSalary,
          nationality: e.nationality,
          eosbAccrual: eosb,
        };
      });
  }

  postPayrollRun(month: string, monthLabel: string, paymentAccount: 'bank' | 'bank2' | 'cash') {
    const b = this.t.book();
    const d = this.dec();
    if (b.payrollRuns.some((r) => r.month === month && r.status === 'مرحل'))
      return this.reject('تم اعتماد وترحيل مسير رواتب هذا الشهر بالفعل');
    const lines = this.previewPayrollLines();
    if (!lines.length) return this.reject('لا يوجد موظفون نشطون');
    const totalGross = this.s(lines.map((l) => l.gross));
    const totalInsurance = this.s(lines.map((l) => l.socialInsurance));
    const totalTax = this.s(lines.map((l) => l.incomeTax));
    const totalAdvances = this.s(lines.map((l) => l.advanceDeduction));
    const totalNet = this.s(lines.map((l) => l.netSalary));
    const bal = this.t.accounts().find((a) => a.id === paymentAccount)?.balance ?? 0;
    if (bal < totalNet) return this.reject('رصيد حساب الصرف لا يكفي لتغطية صافي الرواتب');

    const byCenter = new Map<string, number>();
    for (const l of lines) {
      byCenter.set(l.center, round((byCenter.get(l.center) ?? 0) + l.gross, d));
    }
    const jLines: JournalLine[] = [
      ...Array.from(byCenter.entries()).map(([center, amount]) => line('salary', amount, 0, center)),
      ...(totalInsurance > 0 ? [line('insurancePayable', 0, totalInsurance)] : []),
      ...(totalTax > 0 ? [line('payrollTax', 0, totalTax)] : []),
      ...(totalAdvances > 0 ? [line('advances', 0, totalAdvances)] : []),
      line(paymentAccount, 0, totalNet),
    ];
    const ref = 'PAY-' + month;
    const jEntry = entry(this.t.entries().length, this.t.date(), ref, 'مسير رواتب · ' + monthLabel, jLines);
    const run: PayrollRun = {
      id: ref,
      month,
      monthLabel,
      date: this.t.date(),
      status: 'مرحل',
      lines,
      totalGross,
      totalInsurance,
      totalTax,
      totalAdvances,
      totalNet,
      journalNumber: jEntry.number,
    };
    const employees = b.employees.map((e) => {
      const p = lines.find((l) => l.employeeId === e.id);
      if (!p || p.advanceDeduction <= 0) return e;
      const rem = round(e.activeAdvance - p.advanceDeduction, d);
      return { ...e, activeAdvance: rem, monthlyDeduction: rem > 0 ? Math.min(rem, e.monthlyDeduction) : 0 };
    });
    return this.post(
      jEntry,
      { payrollRuns: [run, ...b.payrollRuns.filter((r) => r.month !== month)], employees },
      'تم اعتماد وترحيل مسير رواتب ' + monthLabel,
    );
  }

  postEosbAccrual(month: string, monthLabel: string) {
    const b = this.t.book();
    const d = this.dec();
    const pack = this.pack();
    if (pack.payrollPack === 'EG_TAX_INSURANCE')
      return this.reject('مخصص نهاية الخدمة الخليجي مفعّل لشركات السعودية والكويت فقط');
    if (b.eosbPostedMonths?.includes(month))
      return this.reject('تم ترحيل مخصص مكافأة نهاية الخدمة لهذا الشهر بالفعل');
    const lines = this.previewPayrollLines().filter((l) => (l.eosbAccrual ?? 0) > 0);
    if (!lines.length) return this.reject('لا توجد استحقاقات نهاية خدمة للترحيل');
    const byCenter = new Map<string, number>();
    for (const l of lines) {
      byCenter.set(l.center, round((byCenter.get(l.center) ?? 0) + (l.eosbAccrual ?? 0), d));
    }
    const totalEosb = this.s(Array.from(byCenter.values()));
    if (totalEosb <= 0) return this.reject('قيمة المخصص تساوي صفراً');
    const jLines: JournalLine[] = [
      ...Array.from(byCenter.entries()).map(([center, amount]) => line('eosbExpense', amount, 0, center)),
      line('eosbProvision', 0, totalEosb),
    ];
    const ref = 'EOSB-' + month;
    return this.record(
      ref,
      `مخصص مكافأة نهاية الخدمة الشهري · ${monthLabel}`,
      jLines,
      { eosbPostedMonths: [month, ...(b.eosbPostedMonths ?? [])] },
      `تم ترحيل مخصص نهاية الخدمة (${this.fmt(totalEosb)}) بنجاح`,
    );
  }

  // ==================== 3. Purchase Orders & Credit/Debit Notes ====================
  createPurchaseOrder(partyId: string, center: string, expectedDate: string, items: LineItem[], notes: string) {
    const b = this.t.book();
    if (
      !partyId ||
      !items.length ||
      items.some((i) => !i.name.trim() || !(i.qty > 0 && i.price > 0))
    )
      return this.reject('أكمل بيانات أمر الشراء وبنوده');
    const number = 'PO-2026-' + (601 + b.purchaseOrders.length);
    const po: PurchaseOrder = {
      id: crypto.randomUUID(),
      number,
      partyId,
      date: this.t.date(),
      expectedDate: expectedDate || this.t.date(),
      center: center || b.centers[0],
      items: structuredClone(items),
      ...amounts(items, this.vatRate(), this.dec()),
      status: 'بانتظار الاعتماد',
      notes: notes.trim(),
    };
    this.t.save(
      { purchaseOrders: [po, ...b.purchaseOrders] },
      'إنشاء أمر شراء',
      number,
      'تم حفظ أمر الشراء بنجاح',
    );
    return true;
  }

  approvePurchaseOrder(id: string) {
    const b = this.t.book();
    const po = b.purchaseOrders.find((p) => p.id === id);
    if (!po || po.status === 'معتمد' || po.status === 'تم التحويل') return false;
    this.t.save(
      {
        purchaseOrders: b.purchaseOrders.map((p) => (p.id === id ? { ...p, status: 'معتمد' } : p)),
      },
      'اعتماد أمر شراء',
      po.number,
      'تم اعتماد أمر الشراء',
    );
    return true;
  }

  convertPurchaseOrder(id: string) {
    const b = this.t.book();
    const po = b.purchaseOrders.find((p) => p.id === id);
    if (!po || po.convertedBill) return false;
    const ok = this.issue('purchase', po.partyId, po.items, po.center);
    if (!ok) return false;
    const billNumber = this.t.book().invoices[0]?.number ?? '';
    this.t.save(
      {
        purchaseOrders: this.t.book().purchaseOrders.map((p) =>
          p.id === id ? { ...p, status: 'تم التحويل', convertedBill: billNumber } : p,
        ),
      },
      'تحويل أمر شراء إلى فاتورة',
      po.number + ' ← ' + billNumber,
      'تم تحويل أمر الشراء إلى فاتورة مشتريات ' + billNumber,
    );
    return true;
  }

  issueReturnNote(kind: 'credit' | 'debit', invoiceId: string, items: LineItem[], reason: string) {
    const b = this.t.book();
    const d = this.dec();
    const inv = b.invoices.find((x) => x.id === invoiceId && x.kind === (kind === 'credit' ? 'sale' : 'purchase'));
    if (!inv) return this.reject('اختر الفاتورة الأصلية');
    const cleanItems = items.filter((i) => i.name.trim() && i.qty > 0 && i.price > 0);
    if (!cleanItems.length) return this.reject('أدخل كمية مرتجع موجبة لبند واحد على الأقل');
    const vals = amounts(cleanItems, this.vatRate(), d);
    if (vals.total > round(inv.total + this.tol(), d))
      return this.reject('قيمة المرتجع تتجاوز قيمة الفاتورة الأصلية');

    const number = (kind === 'credit' ? 'CN-2026-' : 'DN-2026-') + (710 + b.returnNotes.length);
    const note: ReturnNote = {
      id: crypto.randomUUID(),
      kind,
      number,
      invoiceId: inv.id,
      invoiceNumber: inv.number,
      partyId: inv.partyId,
      date: this.t.date(),
      center: inv.center,
      reason: reason.trim() || (kind === 'credit' ? 'مرتجع مبيعات' : 'مرتجع مشتريات'),
      items: structuredClone(cleanItems),
      ...vals,
      status: 'مرحل',
    };
    const products = b.products.map((p) => ({ ...p, warehouseQty: { ...(p.warehouseQty ?? {}) } }));
    const batches = b.stockBatches.map((bt) => ({ ...bt }));
    const serials = b.stockSerials.map((sr) => ({ ...sr }));
    const movements = [...b.stockMovements];
    const wh = this.findWarehouse(b, inv.warehouseId);
    let cogsRev = 0;

    if (kind === 'credit') {
      for (const item of cleanItems) {
        const match = products.find((p) => p.sku === item.sku || p.name === item.name);
        const unitCost = match?.price ?? item.price;
        const factor = item.uomFactor ?? 1;
        this.addToWarehouse(
          products,
          b.warehouses,
          batches,
          movements,
          match?.sku ?? item.name,
          item.qty,
          unitCost * factor,
          wh.id,
          number,
          'RETURN_IN',
          note.date,
          'مرتجع مبيعات · ' + inv.number,
          { uomFactor: factor, uom: item.uom },
        );
        if (match) {
          cogsRev = round(cogsRev + item.qty * factor * unitCost, d);
          if (match.trackingMode === 'serial') {
            let rem = item.qty * factor;
            for (const sr of serials) {
              if (rem <= 0) break;
              if (sr.sku === match.sku && sr.status === 'sold') {
                sr.status = 'returned';
                sr.date = note.date;
                rem--;
              }
            }
          }
        }
      }
    } else {
      for (const item of cleanItems) {
        this.deductFromWarehouse(
          products,
          b.warehouses,
          batches,
          serials,
          movements,
          item.sku ?? item.name,
          item.qty,
          wh.id,
          number,
          'RETURN_OUT',
          note.date,
          'مرتجع مشتريات · ' + inv.number,
          { uomFactor: item.uomFactor ?? 1, uom: item.uom },
        );
      }
    }
    const jLines =
      kind === 'credit'
        ? [
            line('salesReturns', vals.subtotal, 0, inv.center),
            ...(vals.vat > 0 ? [line('vat', vals.vat)] : []),
            line('ar', 0, vals.total),
            ...(cogsRev > 0
              ? [line('inventory', cogsRev), line('expense', 0, cogsRev, inv.center)]
              : []),
          ]
        : [
            line('ap', vals.total),
            line('inventory', 0, vals.subtotal, inv.center),
            ...(vals.vat > 0 ? [line('input', 0, vals.vat)] : []),
          ];
    return this.record(
      number,
      (kind === 'credit' ? 'إشعار دائن وعكس تكلفة · ' : 'إشعار مدين · ') + inv.number,
      jLines,
      {
        returnNotes: [note, ...b.returnNotes],
        products,
        stockBatches: batches,
        stockSerials: serials,
        stockMovements: movements,
      },
      kind === 'credit' ? 'تم إصدار الإشعار الدائن وإعادة المخزون وعكس التكلفة' : 'تم إصدار الإشعار المدين وتحديث المخزون',
    );
  }

  // ==================== 4. Bank Reconciliation ====================
  recordBankAdjustment(
    bankAccountId: string,
    kind: 'fee' | 'interest',
    amount: number,
    description: string,
  ) {
    if (!(amount > 0) || !Number.isFinite(amount)) return this.reject('أدخل مبلغاً موجباً');
    const ref = (kind === 'fee' ? 'BNK-FEE-' : 'BNK-INT-') + (this.t.entries().length + 1);
    const lines =
      kind === 'fee'
        ? [line('bankFees', amount), line(bankAccountId, 0, amount)]
        : [line(bankAccountId, amount), line('other', 0, amount)];
    return this.record(
      ref,
      (kind === 'fee' ? 'عمولة بنكية · ' : 'فائدة بنكية · ') + (description.trim() || ref),
      lines,
      {},
      kind === 'fee' ? 'تم إثبات العمولة البنكية وترحيل القيد' : 'تم إثبات الفائدة البنكية وترحيل القيد',
    );
  }

  approveReconciliation(
    bankAccountId: string,
    statementDate: string,
    statementBalance: number,
    bookBalance: number,
    clearedIds: string[],
  ) {
    if (Math.abs(this.r(statementBalance - bookBalance)) >= this.tol())
      return this.reject(`يجب أن يساوي الفرق ${this.fmt(0)} لاعتماد التسوية`);
    const b = this.t.book();
    const rec = {
      id: 'REC-' + statementDate + '-' + (b.reconciliations.length + 1),
      bankAccountId,
      statementDate,
      statementBalance,
      bookBalance,
      clearedIds: [...clearedIds],
      status: 'معتمدة' as const,
      approvedAt: new Date().toLocaleString('sv-SE').slice(0, 16),
    };
    this.t.save(
      { reconciliations: [rec, ...b.reconciliations] },
      'اعتماد التسوية البنكية',
      statementDate,
      'تم اعتماد التسوية البنكية بنجاح',
    );
    return true;
  }

  // ==================== 5. Multi-Currency & FX Revaluation ====================
  updateCurrencyRate(code: CurrencyCode, rate: number) {
    if (code === this.baseCurrency() || !(rate > 0) || !Number.isFinite(rate))
      return this.reject('أدخل سعر صرف موجباً صحيحاً');
    const b = this.t.book();
    const today = this.t.date();
    const roundedRate = this.r(rate);
    this.t.save(
      {
        currencies: b.currencies.map((c) =>
          c.code === code
            ? {
                ...c,
                rate: roundedRate,
                updatedAt: today,
                history: [...c.history, { date: today, rate: roundedRate }].slice(-8),
              }
            : c,
        ),
      },
      'تحديث سعر الصرف · ' + code,
      '1 ' + code + ' = ' + this.fmt(roundedRate),
      'تم تحديث سعر صرف ' + code,
    );
    return true;
  }

  postFxRevaluation(input: {
    code: CurrencyCode;
    foreignBalance: number;
    oldRate: number;
    newRate: number;
    targetAccountId: string;
    kind: 'unrealized' | 'realized';
    notes: string;
  }) {
    const diff = this.r(input.foreignBalance * (input.newRate - input.oldRate));
    if (Math.abs(diff) < this.tol()) return this.reject('لا توجد فروق عملة للترحيل');
    const abs = Math.abs(diff);
    const acc = this.t.book().accounts.find((a) => a.id === input.targetAccountId);
    if (!acc) return this.reject('اختر الحساب المقابل');
    const isAsset = acc.nature === 'debit';
    const gain = (isAsset && diff > 0) || (!isAsset && diff < 0);
    const lines = gain
      ? [line(acc.id, abs), line('fxDiff', 0, abs)]
      : [line('fxDiff', abs), line(acc.id, 0, abs)];
    const ref = 'FX-' + input.code + '-' + (this.t.entries().length + 1);
    const label = input.kind === 'realized' ? 'فروق عملة محققة' : 'فروق تقييم عملة غير محققة';
    return this.record(
      ref,
      `${label} · ${input.code} (${gain ? 'أرباح' : 'خسائر'}) · ${input.notes || acc.name}`,
      lines,
      {},
      `تم ترحيل ${gain ? 'ربح' : 'خسارة'} فروق العملة (${this.fmt(abs)})`,
    );
  }

  // ==================== 6. Budgets & Variance Analysis ====================
  saveBudget(input: { accountId: string; center: string; period: 'شهري' | 'سنوي'; budgetAmount: number; notes: string }) {
    if (!input.accountId || !(input.budgetAmount > 0))
      return this.reject('أدخل الحساب ومبلغ الموازنة التقديرية');
    const b = this.t.book();
    const existing = b.budgets.find(
      (x) => x.accountId === input.accountId && x.center === input.center && x.period === input.period,
    );
    const lineItem: BudgetLine = existing
      ? { ...existing, budgetAmount: this.r(input.budgetAmount), notes: input.notes }
      : {
          id: 'BDG-' + (b.budgets.length + 101),
          accountId: input.accountId,
          center: input.center || 'الكل',
          period: input.period,
          year: 2026,
          budgetAmount: this.r(input.budgetAmount),
          notes: input.notes,
        };
    const budgets = existing
      ? b.budgets.map((x) => (x.id === existing.id ? lineItem : x))
      : [lineItem, ...b.budgets];
    this.t.save({ budgets }, 'حفظ بند موازنة تقديرية', lineItem.id, 'تم حفظ الموازنة بنجاح');
    return true;
  }

  deleteBudget(id: string) {
    const b = this.t.book();
    this.t.save({ budgets: b.budgets.filter((x) => x.id !== id) }, 'حذف بند موازنة', id, 'تم حذف بند الموازنة');
    return true;
  }

  // ==================== 7. Recurring Entries & Invoices ====================
  createRecurring(input: {
    name: string;
    kind: 'journal' | 'invoice';
    frequency: 'شهري' | 'ربع سنوي' | 'سنوي';
    nextDate: string;
    amount: number;
    debitAccountId?: string;
    creditAccountId?: string;
    partyId?: string;
    center: string;
  }) {
    if (!input.name.trim() || !(input.amount > 0))
      return this.reject('أدخل اسم الجدول وقيمة موجبة');
    const b = this.t.book();
    const rec: RecurringSchedule = {
      id: 'REC-SCH-' + (b.recurring.length + 101),
      name: input.name.trim(),
      kind: input.kind,
      frequency: input.frequency,
      nextDate: input.nextDate || this.t.date(),
      amount: this.r(input.amount),
      debitAccountId: input.debitAccountId,
      creditAccountId: input.creditAccountId,
      partyId: input.partyId,
      center: input.center || b.centers[0],
      active: true,
      runCount: 0,
    };
    this.t.save({ recurring: [rec, ...b.recurring] }, 'إنشاء جدول دوري', rec.name, 'تم حفظ الجدول الدوري');
    return true;
  }

  toggleRecurring(id: string) {
    const b = this.t.book();
    const target = b.recurring.find((r) => r.id === id);
    if (!target) return false;
    const active = !target.active;
    this.t.save(
      { recurring: b.recurring.map((r) => (r.id === id ? { ...r, active } : r)) },
      active ? 'تفعيل جدول دوري' : 'إيقاف مؤقت لجدول دوري',
      target.name,
      active ? 'تم تفعيل الجدول' : 'تم الإيقاف المؤقت',
    );
    return true;
  }

  private advanceDate(date: string, freq: RecurringSchedule['frequency']): string {
    const d = new Date(date + 'T12:00:00Z');
    if (freq === 'شهري') d.setUTCMonth(d.getUTCMonth() + 1);
    else if (freq === 'ربع سنوي') d.setUTCMonth(d.getUTCMonth() + 3);
    else d.setUTCFullYear(d.getUTCFullYear() + 1);
    return d.toISOString().slice(0, 10);
  }

  runRecurringNow(id: string) {
    const b = this.t.book();
    const rec = b.recurring.find((r) => r.id === id);
    if (!rec) return false;
    let ok = false;
    if (rec.kind === 'journal') {
      ok = this.record(
        rec.id,
        'دوري · ' + rec.name,
        [line(rec.debitAccountId || 'general', rec.amount, 0, rec.center), line(rec.creditAccountId || 'bank', 0, rec.amount)],
        {},
        'تم تنفيذ القيد الدوري: ' + rec.name,
      );
    } else {
      const partyId = rec.partyId || b.parties.find((p) => !p.vendor)?.id;
      if (partyId) {
        ok = this.issue('sale', partyId, [{ name: rec.name, qty: 1, price: rec.amount }], rec.center);
      }
    }
    if (!ok) return false;
    const nextDate = this.advanceDate(rec.nextDate, rec.frequency);
    this.t.save(
      {
        recurring: this.t.book().recurring.map((r) =>
          r.id === id ? { ...r, lastRun: this.t.date(), nextDate, runCount: r.runCount + 1 } : r,
        ),
      },
      'تحديث موعد الجدول الدوري',
      rec.name,
      '',
    );
    return true;
  }

  // ==================== 8. Year-End Closing Wizard ====================
  previewYearEndClose(year = 2026) {
    const b = this.t.book();
    const d = this.dec();
    const rows = ledger(b.accounts, b.entries, `${year}-01-01`, `${year}-12-31`, '', d);
    const pnl = income(rows, d);
    const totalDebit = this.s(b.entries.filter((e) => e.status !== 'draft').flatMap((e) => e.lines.map((l) => l.debit)));
    const totalCredit = this.s(b.entries.filter((e) => e.status !== 'draft').flatMap((e) => e.lines.map((l) => l.credit)));
    const unbalancedCount = b.entries.filter((e) => !this.summarize(e.lines).balanced && e.status !== 'draft').length;
    const draftCount = b.entries.filter((e) => e.status === 'draft').length;
    const openMonths = this.t.periods.filter((p) => p.id.startsWith(`${year}-`) && !b.locks.includes(p.id)).length;
    const alreadyClosed = b.closedYears.some((y) => y.year === year);

    const closingLines: JournalLine[] = [];
    for (const a of rows) {
      if (a.code.startsWith('4')) {
        const net = this.r(a.credit - a.debit);
        if (net > 0) closingLines.push(line(a.id, net, 0));
        else if (net < 0) closingLines.push(line(a.id, 0, Math.abs(net)));
      } else if (a.code.startsWith('5')) {
        const net = this.r(a.debit - a.credit);
        if (net > 0) closingLines.push(line(a.id, 0, net));
        else if (net < 0) closingLines.push(line(a.id, Math.abs(net), 0));
      }
    }
    if (pnl.profit > 0) closingLines.push(line('retained', 0, pnl.profit));
    else if (pnl.profit < 0) closingLines.push(line('retained', Math.abs(pnl.profit), 0));

    const openingLines: JournalLine[] = [];
    for (const a of rows) {
      if (!/^[123]/.test(a.code)) continue;
      const net = this.r(a.debit - a.credit);
      if (net > 0) openingLines.push(line(a.id, net, 0));
      else if (net < 0) openingLines.push(line(a.id, 0, Math.abs(net)));
    }
    if (pnl.profit > 0) openingLines.push(line('retained', 0, pnl.profit));
    else if (pnl.profit < 0) openingLines.push(line('retained', Math.abs(pnl.profit), 0));

    return {
      year,
      alreadyClosed,
      netProfit: pnl.profit,
      revenue: pnl.revenue,
      costs: pnl.costs,
      unbalancedCount,
      draftCount,
      openMonths,
      trialBalanced: Math.abs(this.r(totalDebit - totalCredit)) < this.tol(),
      closingLines,
      openingLines,
    };
  }

  executeYearEndClose(year = 2026) {
    const b = this.t.book();
    const preview = this.previewYearEndClose(year);
    if (preview.alreadyClosed) return this.reject(`تم إقفال السنة المالية ${year} بالفعل`);
    if (preview.unbalancedCount > 0) return this.reject('توجد قيود غير متزنة — لا يمكن الإقفال');

    const closeEntry = entry(
      this.t.entries().length,
      `${year}-12-31`,
      `CLS-${year}`,
      `قيد إقفال السنة المالية ${year} وترحيل النتيجة للأرباح المحتجزة`,
      preview.closingLines,
    );
    const openEntry = entry(
      this.t.entries().length + 1,
      `${year + 1}-01-01`,
      `OPEN-${year + 1}`,
      `أرصدة أول المدة للسنة المالية ${year + 1}`,
      preview.openingLines,
    );
    const allYearMonths = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
    const locks = Array.from(new Set([...b.locks, ...allYearMonths]));
    const record: FiscalYearClose = {
      year,
      closedAt: new Date().toLocaleString('sv-SE').slice(0, 16),
      netProfit: preview.netProfit,
      closingEntryNumber: closeEntry.number,
      openingEntryNumber: openEntry.number,
      closedBy: b.users[0]?.name ?? 'المدير المالي',
    };
    this.t.save(
      {
        entries: [openEntry, closeEntry, ...b.entries],
        locks,
        closedYears: [record, ...b.closedYears],
      },
      `إقفال السنة المالية ${year}`,
      closeEntry.number,
      `تم إقفال سنة ${year} وفتح أرصدة ${year + 1} بنجاح`,
    );
    return true;
  }

  // ==================== 9. Multi-Country Tax & Compliance Hub (ETA / ZATCA / KW) ====================
  toggleEtaToken() {
    const connected = !this.t.book().etaTokenConnected;
    const isZatca = this.pack().eInvoicingProvider === 'ZATCA';
    this.t.save(
      { etaTokenConnected: connected },
      isZatca
        ? connected
          ? 'توصيل الختم التشفيري (CSID) لـ ZATCA'
          : 'فصل الختم التشفيري (CSID)'
        : connected
          ? 'توصيل USB e-Token للتوقيع الإلكتروني'
          : 'فصل USB e-Token',
      isZatca ? 'ZATCA CSID' : 'ETA Signer',
      isZatca
        ? connected
          ? 'تم توصيل الختم التشفيري (CSID) بنجاح'
          : 'تم فصل الختم التشفيري (CSID)'
        : connected
          ? 'تم توصيل شهادة التوقيع الإلكتروني'
          : 'تم فصل شهادة التوقيع الإلكتروني',
    );
    return connected;
  }

  toggleGccVatReadiness() {
    const next = !this.t.book().gccVatReady;
    this.t.save(
      { gccVatReady: next },
      next ? 'تفعيل جاهزية ضريبة القيمة المضافة الخليجية' : 'إيقاف وضع جاهزية الضريبة الخليجية',
      'GCC VAT Readiness',
      next
        ? 'تم تفعيل وضع الجاهزية لضريبة القيمة المضافة الخليجية مستقبلاً'
        : 'تم تعطيل وضع الجاهزية للضريبة الخليجية',
    );
    return next;
  }

  submitToEta(id: string, fixedTaxId?: string) {
    const b = this.t.book();
    const provider = this.pack().eInvoicingProvider;
    const isZatca = provider === 'ZATCA';
    if (!b.etaTokenConnected) {
      return this.reject(
        isZatca
          ? 'يرجى توصيل الختم التشفيري (CSID) أولاً قبل الإرسال إلى ZATCA'
          : 'يرجى توصيل USB e-Token أولاً قبل الإرسال لمصلحة الضرائب',
      );
    }
    const doc = b.etaSubmissions.find((x) => x.id === id);
    if (!doc) return false;
    const taxId = (fixedTaxId ?? doc.partyTaxId ?? '').trim();

    if (isZatca) {
      if (doc.docType !== 'Receipt' && doc.clearanceMode !== 'B2C_REPORTING' && !isValidSaudiVat(taxId)) {
        this.t.save(
          {
            etaSubmissions: b.etaSubmissions.map((x) =>
              x.id === id
                ? {
                    ...x,
                    partyTaxId: taxId,
                    status: 'مرفوضة',
                    errorReason: 'رفض ZATCA (BR-KSA-37): الرقم الضريبي للمشتري يجب أن يتكون من 15 رقماً ويبدأ وينتهي بـ 3.',
                  }
                : x,
            ),
          },
          'رفض مستند من ZATCA',
          doc.docNumber,
          'تم الرفض: صيغة الرقم الضريبي السعودي (15 رقم) غير صحيحة',
        );
        return false;
      }
      const uuid = doc.uuid || zatcaUuid(this.t.selectedTenantId(), doc.docNumber);
      const tlv = encodeZatcaTlv({
        sellerName: this.t.selectedTenant().name,
        vatNumber: this.t.selectedTenant().taxId,
        timestamp: `${doc.date}T14:30:00Z`,
        totalWithVat: this.rawAmt(doc.total),
        vatTotal: this.rawAmt(doc.vat),
      });
      const updated: EtaSubmission = {
        ...doc,
        partyTaxId: taxId || doc.partyTaxId,
        uuid,
        zatcaTlv: tlv,
        status: 'معتمدة',
        errorReason: undefined,
        submittedAt: new Date().toLocaleString('sv-SE').slice(0, 16),
      };
      this.t.save(
        { etaSubmissions: b.etaSubmissions.map((x) => (x.id === id ? updated : x)) },
        doc.clearanceMode === 'B2C_REPORTING'
          ? 'إبلاغ فاتورة مبسطة لدى ZATCA (Reporting)'
          : 'اعتماد فاتورة قياسية لدى ZATCA (Clearance)',
        doc.docNumber,
        `تم اعتماد ${doc.docNumber} على منصة فاتورة ZATCA بنجاح`,
      );
      return true;
    }

    if (doc.docType !== 'Receipt' && doc.total >= 50000 && !taxId) {
      this.t.save(
        {
          etaSubmissions: b.etaSubmissions.map((x) =>
            x.id === id
              ? {
                  ...x,
                  status: 'مرفوضة',
                  errorReason: `مخالفة schema المصلحة: رقم التسجيل الضريبي للعميل مطلوب للفواتير >= ${this.fmt(50000)}.`,
                }
              : x,
          ),
        },
        'رفض مستند من ETA',
        doc.docNumber,
        'تم الرفض: رقم التسجيل الضريبي للعميل مفقود',
      );
      return false;
    }
    const uuid = doc.uuid || etaUuid(this.t.selectedTenantId(), doc.docNumber);
    const updated: EtaSubmission = {
      ...doc,
      partyTaxId: taxId || doc.partyTaxId,
      uuid,
      status: 'معتمدة',
      errorReason: undefined,
      submittedAt: new Date().toLocaleString('sv-SE').slice(0, 16),
    };
    this.t.save(
      { etaSubmissions: b.etaSubmissions.map((x) => (x.id === id ? updated : x)) },
      'اعتماد مستند لدى مصلحة الضرائب ETA',
      doc.docNumber,
      `تم اعتماد ${doc.docNumber} بنجاح (${uuid})`,
    );
    return true;
  }

  cancelEtaDoc(id: string) {
    const b = this.t.book();
    const doc = b.etaSubmissions.find((x) => x.id === id);
    if (!doc || doc.status !== 'معتمدة') return false;
    this.t.save(
      { etaSubmissions: b.etaSubmissions.map((x) => (x.id === id ? { ...x, status: 'ملغاة' } : x)) },
      'إلغاء مستند ضريبي خلال المهلة',
      doc.docNumber,
      `تم إلغاء ${doc.docNumber} على منظومة الضرائب`,
    );
    return true;
  }

  updateProductEtaCode(sku: string, etaCode: string, taxType: 'T1' | 'T4') {
    const b = this.t.book();
    this.t.save(
      {
        products: b.products.map((p) => (p.sku === sku ? { ...p, etaCode: etaCode.trim(), taxType } : p)),
      },
      'تحديث كود الضريبة (EGS/GS1)',
      sku + ' → ' + etaCode,
      'تم تحديث كود الصنف الضريبي',
    );
    return true;
  }

  // ==================== 10. Cheques & Endorsement Engine ====================
  receiveCheque(input: { number: string; bankName: string; partyId: string; due: string; amount: number }) {
    const b = this.t.book();
    const party = b.parties.find((p) => p.id === input.partyId && !p.vendor);
    if (!party || !input.number.trim() || !(input.amount > 0))
      return this.reject('أكمل بيانات الشيك الوارد بمبلغ موجب');
    const cheque: Cheque = {
      id: 'CH-' + Date.now(),
      number: input.number.trim(),
      direction: 'incoming',
      bankName: input.bankName.trim() || this.pack().primaryBankNameAr,
      partyId: party.id,
      party: party.name,
      due: input.due || this.t.date(),
      amount: this.r(input.amount),
      status: 'في الحافظة',
    };
    return this.record(
      cheque.number,
      'استلام شيك من عميل · ' + party.name,
      [line('notesRec', cheque.amount), line('ar', 0, cheque.amount)],
      { cheques: [cheque, ...b.cheques] },
      'تم استلام الشيك وإضافته للحافظة (1203)',
    );
  }

  issueOutgoingCheque(input: { number: string; bankName: string; partyId: string; due: string; amount: number }) {
    const b = this.t.book();
    const party = b.parties.find((p) => p.id === input.partyId && p.vendor);
    if (!party || !input.number.trim() || !(input.amount > 0))
      return this.reject('أكمل بيانات الشيك الصادر بمبلغ موجب');
    const cheque: Cheque = {
      id: 'CH-' + Date.now(),
      number: input.number.trim(),
      direction: 'outgoing',
      bankName: input.bankName.trim() || this.pack().primaryBankNameAr,
      partyId: party.id,
      party: party.name,
      due: input.due || this.t.date(),
      amount: this.r(input.amount),
      status: 'صادر',
    };
    return this.record(
      cheque.number,
      'إصدار شيك لمورد · ' + party.name,
      [line('ap', cheque.amount), line('notesPay', 0, cheque.amount)],
      { cheques: [cheque, ...b.cheques] },
      'تم إصدار الشيك وإثبات أوراق الدفع (2102)',
    );
  }

  depositCheque(id: string, depositBankId = 'bank') {
    const b = this.t.book();
    const c = b.cheques.find((x) => x.id === id || x.number === id);
    if (!c || c.direction !== 'incoming' || c.status !== 'في الحافظة') return false;
    return this.record(
      c.number,
      'إيداع شيك برسم التحصيل · ' + c.number,
      [line('chequesColl', c.amount), line('notesRec', 0, c.amount)],
      {
        cheques: b.cheques.map((x) =>
          x.id === c.id ? { ...x, status: 'تحت التحصيل', depositBankId } : x,
        ),
      },
      'تم إيداع الشيك برسم التحصيل (1204)',
    );
  }

  endorseCheque(id: string, vendorId: string) {
    const b = this.t.book();
    const c = b.cheques.find((x) => x.id === id || x.number === id);
    const vendor = b.parties.find((p) => p.id === vendorId && p.vendor);
    if (!c || c.direction !== 'incoming' || c.status !== 'في الحافظة' || !vendor)
      return this.reject('تحقق من الشيك والمورد المظهر إليه');
    return this.record(
      c.number,
      `تظهير شيك (${c.number}) للمورد · ${vendor.name}`,
      [line('ap', c.amount), line('notesRec', 0, c.amount)],
      {
        cheques: b.cheques.map((x) =>
          x.id === c.id ? { ...x, status: 'مُظهّر', endorsedTo: vendor.name } : x,
        ),
      },
      `تم تظهير الشيك للمورد ${vendor.name} وترحيل القيد`,
    );
  }

  collectCheque(id: string) {
    const b = this.t.book();
    const c = b.cheques.find((x) => x.id === id || x.number === id);
    if (!c || c.direction !== 'incoming' || c.status !== 'تحت التحصيل') return false;
    return this.record(
      c.number,
      'تأكيد تحصيل شيك · ' + c.number,
      [line(c.depositBankId || 'bank', c.amount), line('chequesColl', 0, c.amount)],
      { cheques: b.cheques.map((x) => (x.id === c.id ? { ...x, status: 'مُحصّل' } : x)) },
      'تم تأكيد تحصيل الشيك وإضافته لحساب البنك',
    );
  }

  bounceCheque(id: string) {
    const b = this.t.book();
    const c = b.cheques.find((x) => x.id === id || x.number === id);
    if (!c || c.direction !== 'incoming' || c.status !== 'تحت التحصيل') return false;
    return this.record(
      c.number,
      'ارتداد شيك · ' + c.party,
      [line('ar', c.amount), line('chequesColl', 0, c.amount)],
      {
        cheques: b.cheques.map((x) => (x.id === c.id ? { ...x, status: 'مرتد' } : x)),
        parties: b.parties.map((p) => (p.id === c.partyId ? { ...p, riskFlag: true } : p)),
      },
      `تم تسجيل ارتداد الشيك وإعادة المديونية على ${c.party} وتفعيل تنبيه المخاطر`,
    );
  }

  clearOutgoingCheque(id: string) {
    const b = this.t.book();
    const c = b.cheques.find((x) => x.id === id || x.number === id);
    if (!c || c.direction !== 'outgoing' || c.status !== 'صادر') return false;
    const bankBal = this.t.accounts().find((a) => a.id === 'bank')?.balance ?? 0;
    if (bankBal < c.amount) return this.reject('رصيد البنك لا يكفي لصرف الشيك');
    return this.record(
      c.number,
      'صرف شيك صادر من البنك · ' + c.party,
      [line('notesPay', c.amount), line('bank', 0, c.amount)],
      { cheques: b.cheques.map((x) => (x.id === c.id ? { ...x, status: 'مصروف من البنك' } : x)) },
      `تم إثبات صرف الشيك من ${this.pack().primaryBankNameAr}`,
    );
  }

  // ==================== 11. Enterprise Multi-Warehouse ERP ====================
  saveProduct(input: {
    sku?: string;
    name: string;
    category?: string;
    barcode?: string;
    baseUom?: string;
    secondaryUom?: string;
    uomFactor?: number;
    trackingMode?: TrackingMode;
    price: number;
    salePrice?: number;
    minimum: number;
    maxStock?: number;
    warehouseId?: string;
    initialQty?: number;
    isBundle?: boolean;
    bundleComponents?: BundleComponent[];
    etaCode?: string;
    taxType?: 'T1' | 'T4';
    itemType?: CatalogItemType;
    recipeIngredients?: { sku: string; qty: number; unitLabel?: string }[];
    subscriptionMeta?: { visits?: number; durationDays?: number; deferRevenue?: boolean };
  }): Product | false {
    const b = this.t.book();
    const d = this.dec();
    if (!input.name?.trim()) {
      this.reject('أدخل اسم الصنف');
      return false;
    }
    const cost = this.r(Math.max(0, Number(input.price) || 0));
    const salePrice = this.r(
      Math.max(0, Number(input.salePrice) || round(cost * 1.25, d)),
    );
    const existingIdx = input.sku ? b.products.findIndex((p) => p.sku === input.sku) : -1;
    const wh = this.findWarehouse(b, input.warehouseId);
    const prefix = b.products[0]?.sku.split('-')[0] || 'ITM';

    if (existingIdx >= 0) {
      const old = b.products[existingIdx];
      const updated = this.syncProductQty(
        {
          ...old,
          name: input.name.trim(),
          category: input.category?.trim() || old.category || 'عام',
          barcode: input.barcode?.trim() || old.barcode,
          baseUom: input.baseUom?.trim() || old.baseUom || 'قطعة',
          secondaryUom: input.secondaryUom?.trim() || undefined,
          uomFactor: input.secondaryUom?.trim()
            ? Math.max(2, Math.round(Number(input.uomFactor) || 1))
            : undefined,
          trackingMode: input.trackingMode ?? old.trackingMode ?? 'none',
          price: cost,
          salePrice,
          minimum: Math.max(0, Math.round(Number(input.minimum) || 0)),
          maxStock: Math.max(0, Math.round(Number(input.maxStock) || old.maxStock || 100)),
          isBundle: !!input.isBundle,
          bundleComponents: input.isBundle ? (input.bundleComponents ?? []).filter((c) => c.sku && c.qty > 0) : undefined,
          etaCode: input.etaCode?.trim() || old.etaCode,
          taxType: input.taxType ?? old.taxType ?? 'T1',
          itemType: input.itemType ?? old.itemType ?? 'stock',
          recipeIngredients:
            (input.itemType ?? old.itemType) === 'recipe'
              ? (input.recipeIngredients ?? old.recipeIngredients ?? []).filter((i) => i.sku && i.qty > 0)
              : undefined,
          subscriptionMeta:
            (input.itemType ?? old.itemType) === 'subscription'
              ? input.subscriptionMeta ?? old.subscriptionMeta
              : undefined,
        },
        b.warehouses,
      );
      const products = b.products.map((p, i) => (i === existingIdx ? updated : p));
      this.t.save({ products }, 'تحديث بطاقة صنف', updated.sku, `تم تحديث الصنف ${updated.name}`);
      return updated;
    }

    const itemType: CatalogItemType = input.itemType ?? 'stock';
    const isNonStock = itemType === 'service' || itemType === 'subscription';
    const sku = input.sku?.trim() || `${prefix}-${200 + b.products.length + 1}`;
    const initQty = isNonStock ? 999 : Math.max(0, Math.round(Number(input.initialQty) || 0));
    const newProd: Product = this.syncProductQty(
      {
        sku,
        name: input.name.trim(),
        category: input.category?.trim() || 'عام',
        barcode: input.barcode?.trim() || `629${String(Date.now()).slice(-7)}`,
        baseUom: input.baseUom?.trim() || (itemType === 'service' ? 'خدمة' : itemType === 'subscription' ? 'باقة' : 'قطعة'),
        secondaryUom: input.secondaryUom?.trim() || undefined,
        uomFactor: input.secondaryUom?.trim()
          ? Math.max(2, Math.round(Number(input.uomFactor) || 1))
          : undefined,
        trackingMode: isNonStock ? 'none' : (input.trackingMode ?? 'none'),
        qty: initQty,
        price: itemType === 'service' || itemType === 'subscription' ? 0 : cost,
        salePrice,
        minimum: isNonStock ? 0 : Math.max(0, Math.round(Number(input.minimum) || 5)),
        maxStock: isNonStock ? 999 : Math.max(0, Math.round(Number(input.maxStock) || 100)),
        reservedQty: 0,
        warehouse: wh.name,
        warehouseQty: { [wh.id]: initQty },
        isBundle: !!input.isBundle,
        bundleComponents: input.isBundle ? (input.bundleComponents ?? []).filter((c) => c.sku && c.qty > 0) : undefined,
        etaCode: input.etaCode?.trim(),
        taxType: input.taxType ?? 'T1',
        itemType,
        recipeIngredients:
          itemType === 'recipe' ? (input.recipeIngredients ?? []).filter((i) => i.sku && i.qty > 0) : undefined,
        subscriptionMeta: itemType === 'subscription' ? input.subscriptionMeta : undefined,
        fifoLayers:
          !isNonStock && initQty > 0
            ? [{ id: crypto.randomUUID(), date: this.t.date(), qty: initQty, unitCost: cost, ref: 'OPEN-' + sku, warehouseId: wh.id }]
            : [],
      },
      b.warehouses,
    );
    const movements = [...b.stockMovements];
    if (!isNonStock && initQty > 0) {
      movements.unshift({
        id: crypto.randomUUID(),
        date: this.t.date(),
        ref: 'OPEN-' + sku,
        sku: newProd.sku,
        productName: newProd.name,
        warehouseId: wh.id,
        warehouseName: wh.name,
        type: 'OPENING',
        qtyIn: initQty,
        qtyOut: 0,
        balanceAfter: initQty,
        unitCost: cost,
        totalValue: round(initQty * cost, d),
        notes: 'رصيد افتتاحي عند تعريف الصنف',
        uom: newProd.baseUom,
      });
    }
    this.t.save(
      { products: [newProd, ...b.products], stockMovements: movements },
      'إضافة صنف جديد',
      newProd.sku,
      `تمت إضافة الصنف ${newProd.name}`,
    );
    return newProd;
  }

  addWarehouse(input: {
    name: string;
    code?: string;
    type: WarehouseType;
    center: string;
    keeper: string;
  }): Warehouse | false {
    const b = this.t.book();
    if (!input.name?.trim()) {
      this.reject('أدخل اسم المستودع');
      return false;
    }
    const id = 'wh-' + (input.type === 'scrap' ? 'scrap-' : '') + (b.warehouses.length + 1);
    const prefix = b.products[0]?.sku.split('-')[0] || 'WH';
    const wh: Warehouse = {
      id,
      code: input.code?.trim() || `${prefix}-WH0${b.warehouses.length + 1}`,
      name: input.name.trim(),
      type: input.type,
      center: input.center || b.centers[0],
      keeper: input.keeper?.trim() || b.users[0]?.name || 'أمين المخزن',
      isSellable: input.type !== 'scrap',
      active: true,
    };
    this.t.save(
      { warehouses: [...b.warehouses, wh] },
      'إضافة مستودع',
      wh.code,
      `تمت إضافة المستودع ${wh.name}`,
    );
    return wh;
  }

  receiveGrn(input: {
    sku: string;
    warehouseId: string;
    qty: number;
    unitCost: number;
    uom?: string;
    uomFactor?: number;
    poId?: string;
    batchNo?: string;
    expiryDate?: string;
    serials?: string[];
    notes?: string;
    creditAccountId?: 'ap' | 'other';
  }): boolean {
    const b = this.t.book();
    const prod = b.products.find((p) => p.sku === input.sku);
    if (!prod || !Number.isFinite(input.qty) || input.qty <= 0 || !Number.isFinite(input.unitCost) || input.unitCost < 0)
      return this.reject('تحقق من الصنف والكمية والتكلفة لإذن الاستلام');
    const wh = this.findWarehouse(b, input.warehouseId);
    const number = 'GRN-2026-' + (101 + b.stockMovements.filter((m) => m.type === 'GRN').length);
    const date = this.t.date();
    const products = b.products.map((p) => ({ ...p, warehouseQty: { ...(p.warehouseQty ?? {}) } }));
    const batches = b.stockBatches.map((bt) => ({ ...bt }));
    const serials = b.stockSerials.map((sr) => ({ ...sr }));
    const movements = [...b.stockMovements];
    const factor = Math.max(1, input.uomFactor ?? 1);
    const totalValue = this.r(input.qty * input.unitCost);

    this.addToWarehouse(
      products,
      b.warehouses,
      batches,
      movements,
      prod.sku,
      input.qty,
      input.unitCost,
      wh.id,
      number,
      'GRN',
      date,
      input.notes?.trim() || (input.poId ? `استلام مقابل أمر شراء` : 'إذن استلام مخزني (GRN)'),
      {
        uomFactor: factor,
        uom: input.uom ?? prod.baseUom,
        batchNo: input.batchNo?.trim() || undefined,
        expiryDate: input.expiryDate || undefined,
      },
    );

    if (input.serials?.length) {
      for (const s of input.serials) {
        const clean = s.trim();
        if (!clean) continue;
        serials.unshift({
          id: crypto.randomUUID(),
          serial: clean,
          sku: prod.sku,
          productName: prod.name,
          warehouseId: wh.id,
          status: 'in_stock',
          warrantyExpiry: new Date(Date.parse(date) + 365 * 86400000).toISOString().slice(0, 10),
          date,
        });
      }
    }

    const purchaseOrders = input.poId
      ? b.purchaseOrders.map((po) =>
          po.id === input.poId ? { ...po, status: 'تم التحويل' as const, convertedBill: number } : po,
        )
      : b.purchaseOrders;

    const creditAcc = input.creditAccountId === 'other' ? 'other' : 'ap';
    if (totalValue > 0) {
      return this.record(
        number,
        `إذن استلام مخزني · ${prod.name}`,
        [line('inventory', totalValue, 0, wh.center), line(creditAcc, 0, totalValue)],
        { products, stockBatches: batches, stockSerials: serials, stockMovements: movements, purchaseOrders },
        `تم اعتماد إذن الاستلام ${number} وتحديث المتوسط المرجح`,
      );
    }
    this.t.save(
      { products, stockBatches: batches, stockSerials: serials, stockMovements: movements, purchaseOrders },
      'إذن استلام مخزني',
      number,
      `تم اعتماد إذن الاستلام ${number}`,
    );
    return true;
  }

  issueStockVoucher(input: {
    sku: string;
    warehouseId: string;
    qty: number;
    center: string;
    notes?: string;
    batchId?: string;
  }): boolean {
    const b = this.t.book();
    const prod = b.products.find((p) => p.sku === input.sku);
    const wh = this.findWarehouse(b, input.warehouseId);
    if (!prod || !wh.isSellable) return this.reject('اختر صنفاً ومستودعاً قابلاً للصرف');
    const wMap = this.ensureWarehouseQty(prod, b.warehouses);
    const available = wMap[wh.id] ?? 0;
    if (!Number.isInteger(input.qty) || input.qty <= 0 || input.qty > available)
      return this.reject(`الكمية المتاحة في ${wh.name} هي ${available} فقط`);

    const number = 'ISS-2026-' + (201 + b.stockMovements.filter((m) => m.type === 'ISSUE').length);
    const date = this.t.date();
    const products = b.products.map((p) => ({ ...p, warehouseQty: { ...(p.warehouseQty ?? {}) } }));
    const batches = b.stockBatches.map((bt) => ({ ...bt }));
    const serials = b.stockSerials.map((sr) => ({ ...sr }));
    const movements = [...b.stockMovements];

    const totalCost = this.deductFromWarehouse(
      products,
      b.warehouses,
      batches,
      serials,
      movements,
      prod.sku,
      input.qty,
      wh.id,
      number,
      'ISSUE',
      date,
      input.notes?.trim() || `صرف مخزني · ${input.center}`,
      { preferredBatchId: input.batchId },
    );

    return this.record(
      number,
      `إذن صرف مخزني · ${prod.name}`,
      [line('general', totalCost, 0, input.center || wh.center), line('inventory', 0, totalCost)],
      { products, stockBatches: batches, stockSerials: serials, stockMovements: movements },
      `تم اعتماد إذن الصرف ${number} (${this.fmt(totalCost)})`,
    );
  }

  transferStock(
    sku: string,
    toWarehouse: string,
    qty: number,
    notes: string,
    opts?: { fromWarehouseId?: string; toWarehouseId?: string; inTransit?: boolean },
  ) {
    const b = this.t.book();
    const d = this.dec();
    const prod = b.products.find((p) => p.sku === sku);
    if (!prod) return this.reject('الصنف غير موجود');
    const fromWh = this.findWarehouse(b, opts?.fromWarehouseId || prod.warehouse);
    const toWh = this.findWarehouse(b, opts?.toWarehouseId || toWarehouse);
    if (!toWh || toWh.id === fromWh.id)
      return this.reject('اختر مخزناً مستلماً مختلفاً عن مخزن الصرف');
    const wMap = this.ensureWarehouseQty(prod, b.warehouses);
    const avail = wMap[fromWh.id] ?? 0;
    if (!Number.isInteger(qty) || qty <= 0 || qty > avail)
      return this.reject(`الكمية المتاحة للتحويل من ${fromWh.name} هي ${avail} فقط`);

    const number = 'TRF-' + (b.transfers.length + 101);
    const date = this.t.date();
    const inTransit = !!opts?.inTransit;
    const trf: WarehouseTransfer = {
      id: number,
      number,
      date,
      sku: prod.sku,
      productName: prod.name,
      fromWarehouse: fromWh.name,
      toWarehouse: toWh.name,
      fromWarehouseId: fromWh.id,
      toWarehouseId: toWh.id,
      qty,
      unitCost: prod.price,
      status: inTransit ? 'in_transit' : 'received',
      ...(inTransit ? {} : { receivedAt: new Date().toLocaleString('sv-SE').slice(0, 16) }),
      notes: notes?.trim() || 'تحويل مخزني داخلي',
    };

    const nextMap = { ...wMap, [fromWh.id]: avail - qty };
    if (!inTransit) {
      nextMap[toWh.id] = (nextMap[toWh.id] ?? 0) + qty;
    }
    const updatedProd = this.syncProductQty({ ...prod, warehouseQty: nextMap }, b.warehouses);
    const products = b.products.map((p) => (p.sku === sku ? updatedProd : p));
    const movements = [...b.stockMovements];
    movements.unshift({
      id: crypto.randomUUID(),
      date,
      ref: number,
      sku: prod.sku,
      productName: prod.name,
      warehouseId: fromWh.id,
      warehouseName: fromWh.name,
      type: 'TRANSFER_OUT',
      qtyIn: 0,
      qtyOut: qty,
      balanceAfter: updatedProd.qty,
      unitCost: prod.price,
      totalValue: round(qty * prod.price, d),
      notes: inTransit ? `تحويل قيد النقل إلى ${toWh.name}` : `تحويل إلى ${toWh.name}`,
      uom: prod.baseUom,
    });
    if (!inTransit) {
      movements.unshift({
        id: crypto.randomUUID(),
        date,
        ref: number,
        sku: prod.sku,
        productName: prod.name,
        warehouseId: toWh.id,
        warehouseName: toWh.name,
        type: 'TRANSFER_IN',
        qtyIn: qty,
        qtyOut: 0,
        balanceAfter: updatedProd.qty,
        unitCost: prod.price,
        totalValue: round(qty * prod.price, d),
        notes: `استلام تحويل من ${fromWh.name}`,
        uom: prod.baseUom,
      });
    }
    this.t.save(
      { transfers: [trf, ...b.transfers], products, stockMovements: movements },
      inTransit ? 'تحويل مخزني (قيد النقل)' : 'تحويل مخزني',
      `${number} · ${prod.name} (${qty})`,
      inTransit
        ? `تم إخراج ${qty} وحدة قيد النقل — بانتظار تأكيد الاستلام`
        : `تم تنفيذ التحويل المخزني ${number}`,
    );
    return trf;
  }

  confirmTransferReceipt(transferId: string): boolean {
    const b = this.t.book();
    const d = this.dec();
    const trf = b.transfers.find((x) => x.id === transferId);
    if (!trf || trf.status === 'received') return this.reject('التحويل مُستلم بالفعل');
    const toWh = this.findWarehouse(b, trf.toWarehouseId || trf.toWarehouse);
    const prod = b.products.find((p) => p.sku === trf.sku);
    if (!prod) return this.reject('الصنف المرتبط بالتحويل غير موجود');

    const wMap = this.ensureWarehouseQty(prod, b.warehouses);
    wMap[toWh.id] = (wMap[toWh.id] ?? 0) + trf.qty;
    const updatedProd = this.syncProductQty({ ...prod, warehouseQty: wMap }, b.warehouses);
    const products = b.products.map((p) => (p.sku === prod.sku ? updatedProd : p));
    const receivedAt = new Date().toLocaleString('sv-SE').slice(0, 16);
    const transfers = b.transfers.map((x) =>
      x.id === transferId ? { ...x, status: 'received' as const, receivedAt } : x,
    );
    const movements: StockMovement[] = [
      {
        id: crypto.randomUUID(),
        date: this.t.date(),
        ref: trf.number,
        sku: prod.sku,
        productName: prod.name,
        warehouseId: toWh.id,
        warehouseName: toWh.name,
        type: 'TRANSFER_IN',
        qtyIn: trf.qty,
        qtyOut: 0,
        balanceAfter: updatedProd.qty,
        unitCost: trf.unitCost ?? prod.price,
        totalValue: round(trf.qty * (trf.unitCost ?? prod.price), d),
        notes: `تأكيد استلام من ${trf.fromWarehouse}`,
        uom: prod.baseUom,
      },
      ...b.stockMovements,
    ];
    this.t.save(
      { transfers, products, stockMovements: movements },
      'تأكيد استلام تحويل',
      trf.number,
      `تم تأكيد استلام ${trf.qty} وحدة في ${toWh.name}`,
    );
    return true;
  }

  recordScrap(input: {
    sku: string;
    warehouseId: string;
    qty: number;
    reason: string;
    action: 'move_to_scrap' | 'write_off';
    batchId?: string;
  }): ScrapRecord | false {
    const b = this.t.book();
    const prod = b.products.find((p) => p.sku === input.sku);
    const srcWh = this.findWarehouse(b, input.warehouseId);
    if (!prod || !srcWh) {
      this.reject('اختر الصنف والمستودع');
      return false;
    }
    const wMap = this.ensureWarehouseQty(prod, b.warehouses);
    const avail = wMap[srcWh.id] ?? 0;
    const qty = Math.round(Number(input.qty) || 0);
    if (qty <= 0 || qty > avail) {
      this.reject(`الكمية المتاحة في ${srcWh.name} هي ${avail} فقط`);
      return false;
    }
    const scrapWh = b.warehouses.find((w) => w.type === 'scrap');
    const nextMap = { ...wMap, [srcWh.id]: avail - qty };
    if (input.action === 'move_to_scrap' && scrapWh && srcWh.id !== scrapWh.id) {
      nextMap[scrapWh.id] = (nextMap[scrapWh.id] ?? 0) + qty;
    }
    const updatedProd = this.syncProductQty({ ...prod, warehouseQty: nextMap }, b.warehouses);
    const products = b.products.map((p) => (p.sku === prod.sku ? updatedProd : p));
    const batches = b.stockBatches.map((bt) => {
      if (input.batchId && bt.id === input.batchId) {
        return { ...bt, qty: Math.max(0, bt.qty - qty) };
      }
      return bt;
    });
    const batchRef = input.batchId
      ? b.stockBatches.find((bt) => bt.id === input.batchId)?.batchNo
      : undefined;
    const d = this.dec();
    const totalCost = round(qty * prod.price, d);
    const number = 'SCRP-2026-' + (101 + b.scrapRecords.length);
    const date = this.t.date();
    const rec: ScrapRecord = {
      id: number,
      number,
      date,
      sku: prod.sku,
      productName: prod.name,
      warehouseId: srcWh.id,
      warehouseName: srcWh.name,
      qty,
      unitCost: prod.price,
      totalCost,
      reason: input.reason?.trim() || 'تالف / منتهي الصلاحية',
      action: input.action,
      batchNo: batchRef,
    };
    const movements: StockMovement[] = [
      {
        id: crypto.randomUUID(),
        date,
        ref: number,
        sku: prod.sku,
        productName: prod.name,
        warehouseId: srcWh.id,
        warehouseName: srcWh.name,
        type: 'SCRAP',
        qtyIn: 0,
        qtyOut: qty,
        balanceAfter: updatedProd.qty,
        unitCost: prod.price,
        totalValue: totalCost,
        notes: `${rec.action === 'move_to_scrap' ? 'نقل لمخزن الهوالك' : 'إعدام نهائي'} · ${rec.reason}`,
        batchNo: batchRef,
        uom: prod.baseUom,
      },
      ...b.stockMovements,
    ];
    const ok = this.record(
      number,
      `${rec.action === 'move_to_scrap' ? 'نقل تالف لمخزن الهوالك' : 'إعدام تالف'} · ${prod.name}`,
      [line('scrapLoss', totalCost, 0, srcWh.center), line('inventory', 0, totalCost)],
      {
        products,
        stockBatches: batches,
        stockMovements: movements,
        scrapRecords: [rec, ...b.scrapRecords],
      },
      `تم تسجيل الهوالك وترحيل الخسارة (${this.fmt(totalCost)}) على حساب 5209`,
    );
    if (ok) {
      rec.journalNumber = this.t.entries()[0]?.number;
      return rec;
    }
    return false;
  }

  postStocktake(adjustments: { sku: string; actualQty: number }[], warehouseId = 'ALL') {
    const b = this.t.book();
    const d = this.dec();
    const date = this.t.date();
    const targetWh = warehouseId !== 'ALL' ? this.findWarehouse(b, warehouseId) : this.findWarehouse(b);
    let surplusValue = 0;
    let shortageValue = 0;
    const movements = [...b.stockMovements];

    const updatedProducts = b.products.map((p) => {
      const adj = adjustments.find((a) => a.sku === p.sku);
      if (!adj || adj.actualQty < 0 || !Number.isFinite(adj.actualQty)) return p;
      const wMap = this.ensureWarehouseQty(p, b.warehouses);
      const systemQty = warehouseId === 'ALL' ? p.qty : (wMap[targetWh.id] ?? 0);
      const diff = Math.round(adj.actualQty) - systemQty;
      if (diff === 0) return p;

      if (warehouseId === 'ALL') {
        const primaryId = targetWh.id;
        wMap[primaryId] = Math.max(0, (wMap[primaryId] ?? 0) + diff);
      } else {
        wMap[targetWh.id] = Math.max(0, Math.round(adj.actualQty));
      }
      const nextP = this.syncProductQty({ ...p, warehouseQty: wMap }, b.warehouses);
      const val = round(Math.abs(diff) * p.price, d);
      if (diff > 0) surplusValue = round(surplusValue + val, d);
      else shortageValue = round(shortageValue + val, d);

      movements.unshift({
        id: crypto.randomUUID(),
        date,
        ref: 'STK-' + (b.entries.length + 1),
        sku: p.sku,
        productName: p.name,
        warehouseId: targetWh.id,
        warehouseName: targetWh.name,
        type: diff > 0 ? 'ADJUST_IN' : 'ADJUST_OUT',
        qtyIn: diff > 0 ? diff : 0,
        qtyOut: diff < 0 ? Math.abs(diff) : 0,
        balanceAfter: nextP.qty,
        unitCost: p.price,
        totalValue: val,
        notes: `تسوية جرد (${warehouseId === 'ALL' ? 'شامل' : targetWh.name})`,
        uom: p.baseUom,
      });
      return nextP;
    });

    const netDiff = round(surplusValue - shortageValue, d);
    if (surplusValue === 0 && shortageValue === 0)
      return this.reject('لا توجد فروق جرد لتسويتها');

    const lines: JournalLine[] = [];
    if (shortageValue > 0) {
      lines.push(line('scrapLoss', shortageValue, 0, targetWh.center));
    }
    if (surplusValue > 0) {
      lines.push(line('other', 0, surplusValue));
    }
    if (netDiff > 0) {
      lines.push(line('inventory', netDiff));
    } else if (netDiff < 0) {
      lines.push(line('inventory', 0, Math.abs(netDiff)));
    }
    const ref = 'STK-' + (b.entries.length + 1);
    return this.record(
      ref,
      `تسوية جرد مخزني (${warehouseId === 'ALL' ? 'كل المستودعات' : targetWh.name})`,
      lines,
      { products: updatedProducts, stockMovements: movements },
      `تم اعتماد تسوية الجرد وترحيل الفروق (${this.fmt(Math.abs(netDiff))})`,
    );
  }

  autoCreateReorderPo(skus?: string[]): PurchaseOrder | false {
    const b = this.t.book();
    const vr = this.vatRate();
    const d = this.dec();
    const lowItems = b.products.filter(
      (p) => !p.isBundle && p.qty <= p.minimum && (!skus?.length || skus.includes(p.sku)),
    );
    if (!lowItems.length) {
      this.reject('لا توجد أصناف تحت حد إعادة الطلب لإنشاء أمر شراء');
      return false;
    }
    const vendor = b.parties.find((p) => p.vendor);
    if (!vendor) {
      this.reject('أضف مورداً واحداً على الأقل أولاً');
      return false;
    }
    const items: LineItem[] = lowItems.map((p) => {
      const target = Math.max(p.maxStock ?? p.minimum * 3, p.minimum * 2);
      const suggested = Math.max(10, target - p.qty);
      return {
        sku: p.sku,
        name: p.name,
        qty: suggested,
        price: p.price,
        uom: p.baseUom,
        uomFactor: 1,
      };
    });
    const number = 'PO-2026-' + (601 + b.purchaseOrders.length);
    const po: PurchaseOrder = {
      id: crypto.randomUUID(),
      number,
      partyId: vendor.id,
      date: this.t.date(),
      expectedDate: new Date(Date.parse(this.t.date()) + 10 * 86400000).toISOString().slice(0, 10),
      center: b.centers[0],
      items,
      ...amounts(items, vr, d),
      status: 'مسودة',
      notes: 'أمر شراء تلقائي لتغطية نواقص حد إعادة الطلب',
    };
    this.t.save(
      { purchaseOrders: [po, ...b.purchaseOrders] },
      'إنشاء أمر شراء تلقائي للنواقص',
      po.number,
      `تم إنشاء مسودة أمر الشراء ${po.number} (${items.length} أصناف)`,
    );
    return po;
  }

  // ==================== 12. Quick Cashier POS Checkout, Shifts & Z-Report ====================
  checkoutPos(
    items: LineItem[],
    discount: number,
    paymentMethod: 'كاش' | 'فيزا' | 'محفظة إلكترونية',
    warehouseId?: string,
    opts?: { orderMode?: OrderMode; tableNumber?: string; deliveryFee?: number; deliveryChannel?: string },
  ): PosReceipt | null {
    const b = this.t.book();
    const d = this.dec();
    const vr = this.vatRate();
    const provider = this.pack().eInvoicingProvider;
    if (!items.length) {
      this.reject('أضف صنفاً واحداً على الأقل للسلة');
      return null;
    }
    const rawSub = this.s(items.map((i) => round(i.qty * i.price, d)));
    const safeDisc = Math.max(0, Math.min(round(discount || 0, d), rawSub));
    const deliveryFee = opts?.orderMode === 'delivery' ? Math.max(0, round(opts.deliveryFee || 0, d)) : 0;
    const subtotal = round(rawSub - safeDisc, d);
    const vat = vr > 0 ? round(subtotal * (vr / 100), d) : 0;
    const total = round(subtotal + vat + deliveryFee, d);
    const number = 'POSR-2026-' + (201 + b.posReceipts.length);
    const uuid =
      provider === 'ZATCA'
        ? zatcaUuid(this.t.selectedTenantId(), number)
        : provider === 'ETA'
          ? etaUuid(this.t.selectedTenantId(), number)
          : `KW-RCP-${number}`;
    const nowStr = new Date().toLocaleString('sv-SE').slice(0, 16);
    const date = this.t.date();
    const wh = this.findWarehouse(b, warehouseId);
    const activeShift = b.posShifts.find((s) => s.status === 'open');
    const receipt: PosReceipt = {
      id: number,
      number,
      date: nowStr,
      items: structuredClone(items),
      subtotal,
      discount: safeDisc,
      vat,
      total,
      paymentMethod,
      cashier: activeShift?.cashier ?? b.users[0]?.name ?? 'الكاشير',
      etaUuid: uuid,
      shiftId: activeShift?.id,
      orderMode: opts?.orderMode,
      tableNumber: opts?.orderMode === 'dine_in' ? opts.tableNumber : undefined,
      deliveryFee: deliveryFee > 0 ? deliveryFee : undefined,
      deliveryChannel: opts?.orderMode === 'delivery' ? opts.deliveryChannel : undefined,
    };
    const products = b.products.map((p) => ({ ...p, warehouseQty: { ...(p.warehouseQty ?? {}) } }));
    const batches = b.stockBatches.map((bt) => ({ ...bt }));
    const serials = b.stockSerials.map((sr) => ({ ...sr }));
    const movements = [...b.stockMovements];
    let cogsTotal = 0;
    let serviceRev = 0;
    let deferredRev = 0;
    for (const item of items) {
      const matchedProd = products.find((p) => (item.sku && p.sku === item.sku) || p.name === item.name);
      const itemType = item.itemType ?? matchedProd?.itemType ?? 'stock';
      const lineSub = round(item.qty * item.price, d);
      if (itemType === 'service') {
        serviceRev = round(serviceRev + lineSub, d);
      } else if (itemType === 'subscription') {
        if (item.deferRevenue ?? matchedProd?.subscriptionMeta?.deferRevenue ?? true) {
          deferredRev = round(deferredRev + lineSub, d);
        } else {
          serviceRev = round(serviceRev + lineSub, d);
        }
      } else if (itemType === 'recipe' && matchedProd?.recipeIngredients?.length) {
        for (const ing of matchedProd.recipeIngredients) {
          cogsTotal = round(
            cogsTotal +
              this.deductFromWarehouse(
                products,
                b.warehouses,
                batches,
                serials,
                movements,
                ing.sku,
                ing.qty * item.qty,
                item.warehouseId ?? wh.id,
                number,
                'SALE',
                date,
                `وصفة (${matchedProd.name}) · POS`,
                { uomFactor: 1, uom: ing.unitLabel },
              ),
            d,
          );
        }
      } else {
        cogsTotal = round(
          cogsTotal +
            this.deductFromWarehouse(
              products,
              b.warehouses,
              batches,
              serials,
              movements,
              item.sku || item.name,
              item.qty,
              item.warehouseId ?? wh.id,
              number,
              'SALE',
              date,
              `إيصال نقطة بيع (${paymentMethod})`,
              {
                uomFactor: item.uomFactor ?? 1,
                uom: item.uom,
                invoiceNumber: number,
                customerName: 'عميل نقطة بيع (POS)',
              },
            ),
          d,
        );
      }
    }
    const nextSubmissions = [...b.etaSubmissions];
    if (provider === 'ETA' || provider === 'ZATCA') {
      const isZatca = provider === 'ZATCA';
      nextSubmissions.unshift({
        id: (isZatca ? 'ZATCA-' : 'ETA-') + number,
        docNumber: number,
        docType: 'Receipt',
        partyName: isZatca ? 'عميل أفراد (B2C Simplified)' : 'عميل نقدي (B2C)',
        partyTaxId: '—',
        date,
        subtotal,
        vat,
        total,
        uuid,
        status: 'بانتظار الإرسال',
        ...(isZatca
          ? {
              clearanceMode: 'B2C_REPORTING' as const,
              zatcaTlv: encodeZatcaTlv({
                sellerName: this.t.selectedTenant().name,
                vatNumber: this.t.selectedTenant().taxId,
                timestamp: `${date}T${nowStr.slice(11, 16)}:00Z`,
                totalWithVat: this.rawAmt(total),
                vatTotal: this.rawAmt(vat),
              }),
            }
          : {}),
      });
    }
    const posShifts = activeShift
      ? b.posShifts.map((s) => {
          if (s.id !== activeShift.id) return s;
          const cashAdd = paymentMethod === 'كاش' ? total : 0;
          const cardAdd = paymentMethod === 'فيزا' ? total : 0;
          const walletAdd = paymentMethod === 'محفظة إلكترونية' ? total : 0;
          const delAdd = opts?.orderMode === 'delivery' ? total : 0;
          const nextCash = round(s.cashSales + cashAdd, d);
          return {
            ...s,
            cashSales: nextCash,
            cardSales: round(s.cardSales + cardAdd, d),
            walletSales: round(s.walletSales + walletAdd, d),
            deliverySales: round(s.deliverySales + delAdd, d),
            receiptCount: s.receiptCount + 1,
            expectedCash: round(s.openingFloat + nextCash, d),
          };
        })
      : b.posShifts;
    const debitAcc = paymentMethod === 'كاش' ? 'cash' : 'bank';
    const goodsRev = Math.max(0, round(subtotal - serviceRev - deferredRev, d));
    const ok = this.record(
      number,
      `إيصال نقطة بيع (${paymentMethod}) · ${number}`,
      [
        line(debitAcc, total),
        ...(goodsRev > 0 ? [line('sales', 0, goodsRev)] : []),
        ...(serviceRev > 0 ? [line('serviceRevenue', 0, serviceRev)] : []),
        ...(deferredRev > 0 ? [line('deferredRevenue', 0, deferredRev)] : []),
        ...(deliveryFee > 0 ? [line('other', 0, deliveryFee)] : []),
        ...(vat > 0 ? [line('vat', 0, vat)] : []),
        ...(cogsTotal > 0 ? [line('expense', cogsTotal, 0, wh.center), line('inventory', 0, cogsTotal)] : []),
      ],
      {
        products,
        stockBatches: batches,
        stockSerials: serials,
        stockMovements: movements,
        posReceipts: [receipt, ...b.posReceipts],
        etaSubmissions: nextSubmissions,
        posShifts,
      },
      `تم إصدار الإيصال ${number} وترحيل القيد بنجاح`,
    );
    return ok ? receipt : null;
  }

  openPosShift(cashier: string, openingFloat: number, warehouseId: string): PosShift | false {
    const b = this.t.book();
    const d = this.dec();
    if (b.posShifts.some((s) => s.status === 'open')) {
      this.reject('توجد وردية مفتوحة حالياً، أغلقها أولاً قبل فتح وردية جديدة');
      return false;
    }
    const wh = this.findWarehouse(b, warehouseId);
    const flt = round(Math.max(0, Number(openingFloat) || 0), d);
    const prefix = b.products[0]?.sku.split('-')[0] || 'SHF';
    const num = `SHF-${prefix}-${101 + b.posShifts.length}`;
    const shift: PosShift = {
      id: num,
      number: num,
      cashier: cashier.trim() || b.users[0]?.name || 'الكاشير',
      warehouseId: wh.id,
      warehouseName: wh.name,
      openedAt: new Date().toLocaleString('sv-SE').slice(0, 16),
      openingFloat: flt,
      cashSales: 0,
      cardSales: 0,
      walletSales: 0,
      deliverySales: 0,
      receiptCount: 0,
      expectedCash: flt,
      status: 'open',
    };
    this.t.save(
      { posShifts: [shift, ...b.posShifts] },
      'فتح وردية كاشير',
      num,
      `تم فتح الوردية ${num} بعُهدة ${this.fmt(flt)}`,
    );
    return shift;
  }

  closePosShift(actualCash: number, notes?: string): PosShift | false {
    const b = this.t.book();
    const d = this.dec();
    const open = b.posShifts.find((s) => s.status === 'open');
    if (!open) {
      this.reject('لا توجد وردية مفتوحة لإغلاقها');
      return false;
    }
    const actual = round(Math.max(0, Number(actualCash) || 0), d);
    const variance = round(actual - open.expectedCash, d);
    const closedAt = new Date().toLocaleString('sv-SE').slice(0, 16);
    const closed: PosShift = {
      ...open,
      closedAt,
      actualCash: actual,
      variance,
      status: 'closed',
      notes: notes?.trim(),
      varianceJournalNumber: Math.abs(variance) >= this.tol() ? 'JV-' + open.number : undefined,
    };
    const nextShifts = b.posShifts.map((s) => (s.id === open.id ? closed : s));
    if (Math.abs(variance) >= this.tol()) {
      const absVar = Math.abs(variance);
      const jLines: JournalLine[] =
        variance < 0
          ? [line('cashVariance', absVar), line('cash', 0, absVar)]
          : [line('cash', absVar), line('other', 0, absVar)];
      const ok = this.record(
        closed.varianceJournalNumber!,
        `تسوية فرق وردية ${open.number} (${variance < 0 ? 'عجز' : 'زيادة'})`,
        jLines,
        { posShifts: nextShifts },
        `تم إغلاق الوردية ${open.number} وترحيل تسوية ${variance < 0 ? 'العجز' : 'الزيادة'}`,
      );
      return ok ? closed : false;
    }
    this.t.save(
      { posShifts: nextShifts },
      'إغلاق وردية كاشير (Z-Report)',
      open.number,
      `تم إغلاق الوردية ${open.number} بدون فروق`,
    );
    return closed;
  }

  // ==================== 13. Service Desk: Work Orders & Subscriptions ====================
  createWorkOrder(input: {
    partyId: string;
    assetRef: string;
    technician: string;
    center: string;
    items: LineItem[];
    notes?: string;
  }): WorkOrder | false {
    const b = this.t.book();
    const d = this.dec();
    const vr = this.vatRate();
    const party = b.parties.find((p) => p.id === input.partyId && !p.vendor);
    const validItems = (input.items ?? []).filter((i) => i.name.trim() && i.qty > 0 && i.price > 0);
    if (!party || !validItems.length) {
      this.reject('اختر العميل وأضف بنداً واحداً على الأقل بأمر الشغل');
      return false;
    }
    const prefix = b.products[0]?.sku.split('-')[0] || 'WO';
    const num = `WO-${prefix}-${401 + b.workOrders.length}`;
    const wo: WorkOrder = {
      id: num,
      number: num,
      date: this.t.date(),
      partyId: party.id,
      customerName: party.name,
      assetRef: input.assetRef.trim() || '—',
      technician: input.technician.trim() || b.users[0]?.name || 'الفني',
      center: input.center || b.centers[0] || '',
      items: validItems,
      ...amounts(validItems, vr, d),
      status: 'قيد الانتظار',
      notes: input.notes?.trim(),
    };
    this.t.save({ workOrders: [wo, ...b.workOrders] }, 'إنشاء أمر شغل', num, `تم فتح أمر الشغل ${num}`);
    return wo;
  }

  updateWorkOrderStatus(id: string, status: WorkOrderStatus): boolean {
    const b = this.t.book();
    const exists = b.workOrders.find((w) => w.id === id);
    if (!exists || exists.status === 'تم الفوترة') return false;
    const workOrders = b.workOrders.map((w) => (w.id === id ? { ...w, status } : w));
    this.t.save({ workOrders }, 'تحديث حالة أمر شغل', `${exists.number} → ${status}`);
    return true;
  }

  invoiceWorkOrder(id: string): boolean {
    const b = this.t.book();
    const wo = b.workOrders.find((w) => w.id === id);
    if (!wo || wo.status === 'تم الفوترة') return false;
    const ok = this.issue('sale', wo.partyId, wo.items, wo.center);
    if (!ok) return false;
    const invNumber = this.t.book().invoices[0]?.number ?? '';
    const workOrders = this.t.book().workOrders.map((w) =>
      w.id === id ? { ...w, status: 'تم الفوترة' as const, invoiceNumber: invNumber } : w,
    );
    this.t.save(
      { workOrders },
      'فوترة أمر شغل',
      `${wo.number} → ${invNumber}`,
      `تم إصدار الفاتورة ${invNumber} وإغلاق أمر الشغل ${wo.number}`,
    );
    return true;
  }

  createSubscription(input: {
    partyId: string;
    packageName: string;
    price: number;
    totalVisits: number;
    durationDays: number;
    deferred: boolean;
    paymentAccount: 'cash' | 'bank' | 'ar';
  }): CustomerSubscription | false {
    const b = this.t.book();
    const d = this.dec();
    const vr = this.vatRate();
    const party = b.parties.find((p) => p.id === input.partyId && !p.vendor);
    const price = round(Math.max(0, Number(input.price) || 0), d);
    if (!party || !input.packageName?.trim() || price <= 0) {
      this.reject('أكمل بيانات العميل واسم الباقة والقيمة');
      return false;
    }
    const vat = vr > 0 ? round(price * (vr / 100), d) : 0;
    const total = round(price + vat, d);
    const startDate = this.t.date();
    const days = Math.max(1, Math.round(Number(input.durationDays) || 365));
    const endDate = new Date(Date.parse(startDate) + days * 86400000).toISOString().slice(0, 10);
    const prefix = b.products[0]?.sku.split('-')[0] || 'SUB';
    const num = `SUB-${prefix}-${301 + b.subscriptions.length}`;
    const sub: CustomerSubscription = {
      id: num,
      number: num,
      partyId: party.id,
      customerName: party.name,
      packageName: input.packageName.trim(),
      price,
      startDate,
      endDate,
      totalVisits: Math.max(1, Math.round(Number(input.totalVisits) || 1)),
      usedVisits: 0,
      deferred: !!input.deferred,
      status: 'ساري',
      visitsLog: [],
    };
    const revAcc = input.deferred ? 'deferredRevenue' : 'serviceRevenue';
    const ok = this.record(
      num,
      `اشتراك باقة (${sub.packageName}) · ${party.name}`,
      [
        line(input.paymentAccount, total),
        line(revAcc, 0, price),
        ...(vat > 0 ? [line('vat', 0, vat)] : []),
      ],
      { subscriptions: [sub, ...b.subscriptions] },
      `تم تفعيل الاشتراك ${num} للعميل ${party.name}`,
    );
    return ok ? sub : false;
  }

  consumeSubscriptionVisit(id: string, note = 'زيارة / استخدام باقة'): boolean {
    const b = this.t.book();
    const sub = b.subscriptions.find((s) => s.id === id);
    if (!sub || sub.usedVisits >= sub.totalVisits) {
      return this.reject('تم استهلاك جميع زيارات هذا الاشتراك');
    }
    const usedVisits = sub.usedVisits + 1;
    const remaining = sub.totalVisits - usedVisits;
    const status: CustomerSubscription['status'] =
      remaining === 0 ? 'منتهي' : remaining <= 1 ? 'قرب الانتهاء' : 'ساري';
    const visitsLog = [{ date: new Date().toLocaleString('sv-SE').slice(0, 16), note }, ...sub.visitsLog];
    const subscriptions = b.subscriptions.map((s) =>
      s.id === id ? { ...s, usedVisits, status, visitsLog } : s,
    );
    this.t.save(
      { subscriptions },
      'تسجيل زيارة اشتراك',
      `${sub.number} (${usedVisits}/${sub.totalVisits})`,
      `تم تسجيل زيارة جديدة للباقة ${sub.number}`,
    );
    return true;
  }

  renewSubscription(id: string): boolean {
    const b = this.t.book();
    const d = this.dec();
    const vr = this.vatRate();
    const sub = b.subscriptions.find((s) => s.id === id);
    if (!sub) return false;
    const startDate = this.t.date();
    const endDate = new Date(Date.parse(startDate) + 365 * 86400000).toISOString().slice(0, 10);
    const vat = vr > 0 ? round(sub.price * (vr / 100), d) : 0;
    const total = round(sub.price + vat, d);
    const revAcc = sub.deferred ? 'deferredRevenue' : 'serviceRevenue';
    const subscriptions = b.subscriptions.map((s) =>
      s.id === id ? { ...s, usedVisits: 0, startDate, endDate, status: 'ساري' as const } : s,
    );
    return this.record(
      'REN-' + sub.number,
      `تجديد اشتراك (${sub.packageName}) · ${sub.customerName}`,
      [line('ar', total), line(revAcc, 0, sub.price), ...(vat > 0 ? [line('vat', 0, vat)] : [])],
      { subscriptions },
      `تم تجديد الاشتراك ${sub.number} لعام جديد`,
    );
  }
}
