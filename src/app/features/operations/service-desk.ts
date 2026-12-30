import { Component, computed, inject, signal } from '@angular/core';
import {
  LucideCheckCircle2,
  LucideFileText,
  LucidePlus,
  LucideRefreshCw,
  LucideTrash2,
  LucideWrench,
} from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { OperationsApiService } from '../../core/services/operations-api.service';
import {
  CustomerSubscription,
  LineItem,
  WorkOrder,
  WorkOrderStatus,
} from '../../core/models/accounting.models';
import { amounts } from '../../core/services/ledger';

@Component({
  standalone: true,
  imports: [
    ...ui,
    LucideCheckCircle2,
    LucideFileText,
    LucidePlus,
    LucideRefreshCw,
    LucideTrash2,
    LucideWrench,
  ],
  templateUrl: './service-desk.html',
})
export class ServiceDesk extends Workspace {
  private readonly api = inject(OperationsApiService);

  readonly tab = signal<'orders' | 'subs'>('orders');
  readonly orderFilters: ('الكل' | WorkOrderStatus)[] = [
    'الكل',
    'قيد الانتظار',
    'جاري التنفيذ',
    'جاهز للتسليم',
    'تم الفوترة',
  ];
  readonly subFilters = ['الكل', 'ساري', 'قرب الانتهاء', 'منتهي'];
  readonly subFilter = signal('الكل');
  readonly subSearch = signal('');

  readonly customerOptions = computed(() =>
    this.book()
      .parties.filter((p) => !p.vendor)
      .map((p) => ({ id: p.id, name: p.name, hint: p.phone })),
  );
  readonly catalogOptions = computed(() =>
    this.book().products.map((p) => ({
      id: p.sku,
      code: p.sku,
      name: p.name,
      hint: p.itemType === 'service' ? 'خدمة' : p.itemType === 'subscription' ? 'اشتراك' : p.itemType === 'recipe' ? 'وصفة' : 'مخزني',
    })),
  );
  readonly paymentAccountOptions = computed(() => [
    { id: 'cash', name: 'الصندوق الرئيسي (خزينة)' },
    { id: 'bank', name: this.primaryBankName() },
    { id: 'ar', name: 'آجل على حساب العميل' },
  ]);

  // KPIs
  readonly openOrdersCount = computed(
    () => this.book().workOrders.filter((w) => w.status !== 'تم الفوترة').length,
  );
  readonly readyOrdersCount = computed(
    () => this.book().workOrders.filter((w) => w.status === 'جاهز للتسليم').length,
  );
  readonly activeSubsCount = computed(
    () => this.book().subscriptions.filter((s) => s.status !== 'منتهي').length,
  );
  readonly serviceRevenueTotal = computed(() => {
    const rev = this.t.accounts().find((a) => a.id === 'serviceRevenue')?.balance ?? 0;
    const def = this.t.accounts().find((a) => a.id === 'deferredRevenue')?.balance ?? 0;
    return this.round(rev + def);
  });

  // Filtered lists
  readonly visibleOrders = computed(() =>
    this.book().workOrders.filter(
      (w) =>
        (this.filter() === 'الكل' || w.status === this.filter()) &&
        this.matches(w.number, w.customerName, w.assetRef, w.technician, w.center),
    ),
  );
  readonly pagedOrders = computed(() => this.paginate(this.visibleOrders()));

  readonly visibleSubs = computed(() => {
    const q = this.subSearch().trim().toLowerCase();
    return this.book().subscriptions.filter((s) => {
      if (this.subFilter() !== 'الكل' && s.status !== this.subFilter()) return false;
      if (!q) return true;
      return [s.number, s.customerName, s.packageName].join(' ').toLowerCase().includes(q);
    });
  });
  readonly pagedSubs = computed(() => this.paginate(this.visibleSubs()));

  // Forms
  woForm = {
    partyId: '',
    assetRef: '',
    technician: '',
    center: '',
    notes: '',
    items: [] as LineItem[],
  };
  subForm = {
    partyId: '',
    packageName: '',
    price: 3500,
    totalVisits: 10,
    durationDays: 365,
    deferred: true,
    paymentAccount: 'bank' as 'cash' | 'bank' | 'ar',
  };
  selectedOrder?: WorkOrder;

  calcTotals = (items: LineItem[]) => amounts(items, this.vatRate(), this.decimals());

  override reset() {
    super.reset();
    this.subFilter.set('الكل');
    this.subSearch.set('');
  }

  openNewOrder() {
    this.woForm = {
      partyId: this.customerOptions()[0]?.id ?? '',
      assetRef: '',
      technician: this.book().users[1]?.name ?? this.book().users[0]?.name ?? '',
      center: this.book().centers[0] ?? '',
      notes: '',
      items: [{ name: '', qty: 1, price: 0, itemType: 'service' }],
    };
    this.modal.set('wo');
  }
  addWoLine() {
    this.woForm.items.push({ name: '', qty: 1, price: 0, itemType: 'service' });
  }
  pickCatalogItem(item: LineItem, sku: string) {
    const p = this.book().products.find((x) => x.sku === sku);
    if (!p) return;
    item.sku = p.sku;
    item.name = p.name;
    item.price = p.salePrice ?? this.round(p.price * 1.32);
    item.itemType = p.itemType ?? 'stock';
  }
  async saveOrder() {
    if (await this.api.createWorkOrder(this.woForm)) this.close();
  }
  async advanceOrder(wo: WorkOrder, nextStatus: WorkOrderStatus) {
    await this.api.updateWorkOrderStatus(wo.id, nextStatus);
  }
  async invoiceOrder(wo: WorkOrder) {
    await this.api.invoiceWorkOrder(wo.id);
  }
  previewOrder(wo: WorkOrder) {
    this.selectedOrder = wo;
    this.modal.set('wo-preview');
  }

  openNewSub() {
    this.subForm = {
      partyId: this.customerOptions()[0]?.id ?? '',
      packageName: '',
      price: 3500,
      totalVisits: 10,
      durationDays: 365,
      deferred: true,
      paymentAccount: 'bank',
    };
    this.modal.set('sub');
  }
  async saveSub() {
    if (await this.api.createSubscription(this.subForm)) this.close();
  }
  async logVisit(s: CustomerSubscription) {
    await this.api.consumeSubscriptionVisit(s.id, 'استخدام / زيارة مسجلة من مكتب الخدمة');
  }
  async renewSub(s: CustomerSubscription) {
    await this.api.renewSubscription(s.id);
  }
  visitPct(s: CustomerSubscription): number {
    return s.totalVisits > 0 ? Math.min(100, Math.round((s.usedVisits / s.totalVisits) * 100)) : 0;
  }
}
