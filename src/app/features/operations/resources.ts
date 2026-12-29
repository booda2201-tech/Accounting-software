import { Component, computed, inject, signal } from '@angular/core';
import { LucideArrowLeftRight, LucideClipboardCheck, LucidePrinter } from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { OperationsApiService } from '../../core/services/operations-api.service';
import { Product } from '../../core/models/accounting.models';
import { line } from '../../core/services/ledger';
import { normalize } from '../../core/utils/text.util';
@Component({
  imports: [...ui, LucideArrowLeftRight, LucideClipboardCheck, LucidePrinter],
  templateUrl: './resources.html',
})
export class Resources extends Workspace {
  private readonly api = inject(OperationsApiService);
  readonly invTab = signal<'items' | 'transfers' | 'stocktake'>('items');
  readonly stockStatus = signal('الكل');
  readonly stockStatusFilters = ['الكل', 'متوفر', 'مخزون منخفض', 'قريب الانتهاء'];
  readonly transferSearch = signal('');
  readonly stocktakeSearch = signal('');
  transferForm = { sku: '', toWarehouse: '', qty: 5, notes: '' };
  counts: Record<string, number> = {};

  warehouses = computed(() => Array.from(new Set(this.book().products.map((p) => p.warehouse))));
  warehouseOptions = computed(() => this.opts(this.warehouses()));
  nearExpiry = computed(() =>
    this.book().products.filter((p) => p.expiryDate && p.expiryDate <= '2027-02-28').length,
  );
  isNearExpiry = (date?: string) => !!date && date <= '2027-02-28';
  products = computed(() =>
    this.book().products.filter((p) => {
      if (this.filter() !== 'الكل' && p.warehouse !== this.filter()) return false;
      const st = this.stockStatus();
      const label =
        p.qty <= p.minimum ? 'مخزون منخفض' : this.isNearExpiry(p.expiryDate) ? 'قريب الانتهاء' : 'متوفر';
      if (st !== 'الكل' && label !== st) return false;
      return this.matches(p.sku, p.name, p.batchNo ?? '');
    }),
  );
  pagedProducts = computed(() => this.paginate(this.products()));
  filteredTransfers = computed(() => {
    const q = normalize(this.transferSearch().trim());
    return this.book().transfers.filter((tr) => {
      if (!q) return true;
      return normalize([tr.number, tr.productName, tr.fromWarehouse, tr.toWarehouse, tr.notes].join(' ')).includes(q);
    });
  });
  pagedTransfers = computed(() => this.paginate(this.filteredTransfers()));
  filteredStocktake = computed(() => {
    const q = normalize(this.stocktakeSearch().trim());
    return this.book().products.filter((p) => {
      if (!q) return true;
      return normalize([p.sku, p.name, p.warehouse].join(' ')).includes(q);
    });
  });
  pagedStocktake = computed(() => this.paginate(this.filteredStocktake()));
  value = computed(() => this.sum(this.products().map((p) => p.price * p.qty)));
  low = computed(() => this.products().filter((p) => p.qty <= p.minimum).length);
  cost = computed(() => this.sum(this.book().assets.map((a) => a.cost)));
  accumulated = computed(() => this.sum(this.book().assets.map((a) => a.accumulated)));
  complete = computed(() => this.book().depreciation.includes(this.t.periodId()));
  next = computed(() =>
    this.book().assets.map((a) =>
      Math.min(this.round(a.cost / a.months), this.round(a.cost - a.accumulated)),
    ),
  );
  assetDep = (a: { cost: number; months: number; accumulated: number }) =>
    Math.min(this.round(a.cost / a.months), this.round(a.cost - a.accumulated));
  filteredAssets = computed(() =>
    this.book().assets.filter((a) => this.matches(a.name, a.date)),
  );
  pagedAssets = computed(() => this.paginate(this.filteredAssets()));
  override reset() {
    super.reset();
    this.stockStatus.set('الكل');
    this.transferSearch.set('');
    this.stocktakeSearch.set('');
  }
  sku = '';
  skuOptions = computed(() =>
    this.book().products.map((p) => ({
      id: p.sku,
      code: p.sku,
      name: p.name,
      hint: p.warehouse + ' · ' + p.qty,
    })),
  );
  qty = 1;
  open(type: string, p?: Product) {
    this.sku = (p ?? this.products()[0] ?? this.book().products[0]).sku;
    this.qty = 1;
    this.modal.set(type);
  }
  openTransfer(p?: Product) {
    const first = p ?? this.book().products[0];
    const other = this.warehouses().find((w) => w !== first.warehouse) ?? this.warehouses()[0];
    this.transferForm = { sku: first.sku, toWarehouse: other, qty: Math.min(5, first.qty), notes: '' };
    this.modal.set('transfer');
  }
  async submitTransfer() {
    if (await this.api.transferStock(this.transferForm)) this.close();
  }
  actualQty(p: Product) {
    return this.counts[p.sku] !== undefined ? this.counts[p.sku] : p.qty;
  }
  setCount(sku: string, val: number) {
    this.counts[sku] = Math.max(0, Math.round(val || 0));
  }
  stocktakeVariance() {
    return this.sum(this.book().products.map((p) => this.round((this.actualQty(p) - p.qty) * p.price)));
  }
  async submitStocktake() {
    const adj = this.book().products.map((p) => ({ sku: p.sku, actualQty: this.actualQty(p) }));
    if (await this.api.postStocktake(adj)) this.counts = {};
  }
  adjust() {
    const p = this.book().products.find((p) => p.sku === this.sku)!;
    const delta = this.modal() === 'إذن إضافة' ? this.qty : -this.qty;
    if (!Number.isInteger(this.qty) || this.qty <= 0 || p.qty + delta < 0)
      return this.engine.reject('تحقق من الكمية المتاحة');
    const value = this.round(Math.abs(delta) * p.price);
    const lines =
      delta > 0
        ? [line('inventory', value), line('other', 0, value)]
        : [line('expense', value), line('inventory', 0, value)];
    if (
      this.engine.record(
        p.sku,
        this.modal() + ' · ' + p.name + ' · ' + this.qty,
        lines,
        {
          products: this.book().products.map((row) =>
            row.sku === p.sku ? { ...p, qty: p.qty + delta } : row,
          ),
        },
        'تم تحديث رصيد المخزن',
      )
    )
      this.close();
    return true;
  }
  depreciate() {
    const amount = this.sum(this.next()),
      b = this.book();
    if (this.complete() || amount <= 0) return;
    this.engine.record(
      'DEP-' + this.t.periodId(),
      'إهلاك شهر ' + this.t.selectedPeriod().name,
      [line('dep', amount), line('accum', 0, amount)],
      {
        depreciation: [this.t.periodId(), ...b.depreciation],
        assets: b.assets.map((a, i) => ({
          ...a,
          accumulated: this.round(a.accumulated + this.next()[i]),
        })),
      },
      'تم ترحيل إهلاك الشهر',
    );
  }
}
