import { Component, computed, inject, signal } from '@angular/core';
import {
  LucideBanknote,
  LucideClock,
  LucideCreditCard,
  LucideHistory,
  LucideLock,
  LucideMinus,
  LucidePlus,
  LucidePrinter,
  LucideReceipt,
  LucideScanLine,
  LucideSearch,
  LucideShoppingCart,
  LucideSmartphone,
  LucideTrash2,
  LucideUtensils,
} from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { OperationsApiService } from '../../core/services/operations-api.service';
import { LineItem, OrderMode, PosReceipt, PosShift, Product } from '../../core/models/accounting.models';
import { etaQrCells } from '../../core/utils/invoice-print.util';

@Component({
  standalone: true,
  imports: [
    ...ui,
    LucideBanknote,
    LucideClock,
    LucideCreditCard,
    LucideHistory,
    LucideLock,
    LucideMinus,
    LucidePlus,
    LucidePrinter,
    LucideReceipt,
    LucideScanLine,
    LucideSearch,
    LucideShoppingCart,
    LucideSmartphone,
    LucideTrash2,
    LucideUtensils,
  ],
  templateUrl: './pos.html',
  styles: [
    `
      .pos-layout {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 390px;
        gap: 18px;
        align-items: start;
      }
      .pos-catalog {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .pos-search-bar {
        display: grid;
        grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
        gap: 10px;
      }
      .pos-input-wrap {
        position: relative;
        display: flex;
        align-items: center;
      }
      .pos-input-wrap svg {
        position: absolute;
        inset-inline-start: 12px;
        color: var(--text-muted);
        pointer-events: none;
      }
      .pos-input-wrap input {
        width: 100%;
        height: 42px;
        padding-inline-start: 38px;
        padding-inline-end: 12px;
        border-radius: 10px;
        background: var(--bg-surface-subtle);
      }
      .pos-cat-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        padding-bottom: 14px;
        border-bottom: 1px solid var(--border-subtle);
      }
      .pos-cats {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .pos-cat-btn {
        height: 34px;
        padding: 0 14px;
        border-radius: 9999px;
        font-size: 12.5px;
        font-weight: 600;
        color: var(--text-secondary);
        background: var(--bg-surface-subtle);
        border: 1px solid var(--border-subtle);
        transition:
          background-color 0.16s,
          color 0.16s,
          border-color 0.16s;
      }
      .pos-cat-btn:hover {
        color: var(--accent);
        border-color: var(--focus-ring);
      }
      .pos-cat-btn.active {
        background: var(--primary-bg);
        color: var(--primary-ink);
        border-color: transparent;
        box-shadow: 0 2px 10px var(--primary-glow);
      }
      .pos-count {
        font-size: 12px;
        color: var(--text-muted);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .pos-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
        gap: 12px;
      }
      .pos-card {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 14px;
        text-align: start;
        border-radius: 14px;
        background: var(--bg-surface-subtle);
        border: 1px solid var(--border-subtle);
        color: var(--text-primary);
        cursor: pointer;
        transition:
          transform 0.18s var(--ease-out),
          border-color 0.18s,
          box-shadow 0.2s,
          background-color 0.18s;
      }
      .pos-card:hover {
        transform: translateY(-2px);
        background: var(--bg-surface);
        border-color: var(--border-strong);
        box-shadow: var(--card-shadow);
      }
      .pos-card:active {
        transform: scale(0.98);
      }
      .pos-card.in-cart {
        background: var(--bg-surface);
        border-color: var(--focus-ring);
        box-shadow: 0 0 0 1px var(--focus-ring), var(--card-shadow);
      }
      .pos-card-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
      }
      .pos-sku {
        font-size: 11px;
        font-weight: 600;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        color: var(--accent);
        background: var(--gold-tint);
        padding: 2px 7px;
        border-radius: 6px;
        direction: ltr;
      }
      .pos-stock {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 11px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        padding: 2px 8px;
        border-radius: 9999px;
        color: var(--badge-success-ink);
        background: var(--badge-success-bg);
        border: 1px solid var(--badge-success-border);
      }
      .pos-stock.low {
        color: var(--badge-danger-ink);
        background: var(--badge-danger-bg);
        border-color: var(--badge-danger-border);
      }
      .pos-card-body {
        display: flex;
        flex-direction: column;
        gap: 4px;
        width: 100%;
      }
      .pos-name {
        font-size: 13.5px;
        font-weight: 650;
        line-height: 1.45;
        min-height: 38px;
        color: var(--text-primary);
      }
      .pos-cat-label {
        font-size: 11.5px;
        color: var(--text-muted);
      }
      .pos-card-foot {
        margin-top: auto;
        padding-top: 10px;
        border-top: 1px solid var(--border-subtle);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
      }
      .pos-price {
        font-size: 15px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--text-primary);
      }
      .pos-price small {
        font-size: 11px;
        font-weight: 500;
        color: var(--text-muted);
      }
      .pos-add-dot {
        min-width: 28px;
        height: 28px;
        padding: 0 7px;
        border-radius: 9999px;
        display: inline-grid;
        place-items: center;
        font-size: 11.5px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        background: var(--bg-surface);
        color: var(--text-secondary);
        border: 1px solid var(--border-strong);
        transition:
          background-color 0.16s,
          color 0.16s,
          border-color 0.16s;
      }
      .pos-card:hover .pos-add-dot {
        border-color: var(--focus-ring);
        color: var(--accent);
      }
      .pos-card.in-cart .pos-add-dot {
        background: var(--primary-bg);
        color: var(--primary-ink);
        border-color: transparent;
      }
      .pos-cart {
        position: sticky;
        top: 82px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .pos-cart-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding-bottom: 12px;
        border-bottom: 1px solid var(--border-subtle);
      }
      .pos-cart-title {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .pos-cart-title h2 {
        margin: 0;
        font-size: 15.5px;
        font-weight: 700;
      }
      .pos-cart-title small {
        display: block;
        font-size: 11.5px;
        color: var(--text-muted);
        font-variant-numeric: tabular-nums;
      }
      .pos-cart-icon {
        width: 36px;
        height: 36px;
        flex: none;
        border-radius: 10px;
        display: grid;
        place-items: center;
        background: var(--gold-tint);
        color: var(--accent);
        border: 1px solid var(--focus-ring);
      }
      .pos-cart-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-height: 290px;
        overflow-y: auto;
        padding-inline-end: 2px;
      }
      .pos-cart-item {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 11px 12px;
        border-radius: 12px;
        background: var(--bg-surface-subtle);
        border: 1px solid var(--border-subtle);
      }
      .pos-item-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
      }
      .pos-item-top b {
        font-size: 12.5px;
        line-height: 1.4;
        color: var(--text-primary);
      }
      .pos-item-total {
        font-size: 13px;
        font-weight: 700;
        color: var(--accent);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .pos-item-bottom {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .pos-item-bottom small {
        font-size: 11.5px;
        color: var(--text-muted);
        font-variant-numeric: tabular-nums;
      }
      .pos-stepper {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 2px;
        border-radius: 9999px;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
      }
      .pos-step-btn {
        width: 24px;
        height: 24px;
        border-radius: 50%;
        display: grid;
        place-items: center;
        border: 0;
        transition:
          background-color 0.14s,
          color 0.14s;
      }
      .pos-step-btn.minus {
        background: var(--badge-danger-bg);
        color: var(--badge-danger-ink);
      }
      .pos-step-btn.plus {
        background: var(--badge-success-bg);
        color: var(--badge-success-ink);
      }
      .pos-step-qty {
        min-width: 20px;
        text-align: center;
        font-size: 12.5px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
      }
      .pos-empty {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        gap: 8px;
        padding: 26px 16px;
        border-radius: 12px;
        border: 1px dashed var(--border-strong);
        background: var(--bg-surface-subtle);
        color: var(--text-muted);
      }
      .pos-empty-icon {
        width: 42px;
        height: 42px;
        border-radius: 12px;
        display: grid;
        place-items: center;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        color: var(--text-muted);
      }
      .pos-empty strong {
        font-size: 13px;
        color: var(--text-secondary);
      }
      .pos-empty small {
        font-size: 11.5px;
      }
      .pos-discount-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 8px 12px;
        border-radius: 11px;
        background: var(--bg-surface-subtle);
        border: 1px solid var(--border-subtle);
      }
      .pos-discount-row label {
        font-size: 12.5px;
        font-weight: 600;
        color: var(--text-secondary);
        white-space: nowrap;
        margin: 0;
      }
      .pos-discount-input {
        position: relative;
        display: flex;
        align-items: center;
        width: 136px;
        flex: none;
      }
      .pos-discount-input input {
        height: 36px;
        padding-inline-start: 10px;
        padding-inline-end: 36px;
        border-radius: 8px;
        background: var(--bg-surface);
        font-variant-numeric: tabular-nums;
      }
      .pos-discount-input span {
        position: absolute;
        inset-inline-end: 10px;
        font-size: 11px;
        font-weight: 600;
        color: var(--text-muted);
        pointer-events: none;
      }
      .pos-methods {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 6px;
        padding: 4px;
        border-radius: 11px;
        background: var(--bg-canvas);
        border: 1px solid var(--border-subtle);
      }
      .pos-method-btn {
        height: 38px;
        padding: 0 8px;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        font-size: 12px;
        font-weight: 600;
        color: var(--text-secondary);
        background: transparent;
        border: 0;
        white-space: nowrap;
        transition:
          background-color 0.16s,
          color 0.16s,
          box-shadow 0.16s;
      }
      .pos-method-btn:hover:not(.active) {
        color: var(--text-primary);
        background: var(--bg-surface-subtle);
      }
      .pos-method-btn.active {
        background: var(--primary-bg);
        color: var(--primary-ink);
        box-shadow: 0 2px 10px var(--primary-glow);
      }
      .pos-totals {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 14px;
        border-radius: 12px;
        background: var(--bg-surface-subtle);
        border: 1px solid var(--border-subtle);
        font-size: 13px;
      }
      .pos-tot-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        color: var(--text-secondary);
      }
      .pos-tot-row b,
      .pos-tot-row strong {
        font-variant-numeric: tabular-nums;
      }
      .pos-tot-row.discount b {
        color: var(--rose);
      }
      .pos-tot-row.grand {
        margin-top: 4px;
        padding-top: 10px;
        border-top: 1px dashed var(--border-strong);
        color: var(--text-primary);
        font-size: 15px;
      }
      .pos-tot-row.grand strong {
        color: var(--accent);
        font-size: 17px;
      }
      .pos-checkout-btn {
        height: 46px;
        border-radius: 11px;
        font-size: 14px;
      }
      .pos-empty-grid {
        grid-column: 1 / -1;
        padding: 36px 16px;
        text-align: center;
        color: var(--text-muted);
        font-size: 13px;
        border-radius: 12px;
        border: 1px dashed var(--border-strong);
      }
      @media (max-width: 1040px) {
        .pos-layout {
          grid-template-columns: minmax(0, 1fr);
        }
        .pos-cart {
          position: static;
        }
      }
      @media (max-width: 640px) {
        .pos-search-bar {
          grid-template-columns: minmax(0, 1fr);
        }
        .pos-grid {
          grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
        }
      }
    `,
  ],
})
export class Pos extends Workspace {
  private readonly api = inject(OperationsApiService);

  readonly category = signal('الكل');
  readonly barcode = signal('');
  readonly warehouseId = signal('wh-main');
  readonly cart = signal<LineItem[]>([]);
  readonly discount = signal(0);
  readonly paymentMethod = signal<'كاش' | 'فيزا' | 'محفظة إلكترونية'>('كاش');
  readonly lastReceipt = signal<PosReceipt | null>(null);
  readonly orderMode = signal<OrderMode>('takeaway');
  readonly tableNumber = signal('T-04');
  readonly deliveryFee = signal(25);
  readonly deliveryChannel = signal('دليفري مباشر');
  readonly kitchenMode = signal(false);
  readonly closedShift = signal<PosShift | null>(null);
  readonly actualCashInput = signal(0);
  shiftNotes = '';
  shiftCashier = '';
  shiftFloat = 1500;
  readonly isFnb = computed(() => this.t.industryPack().id === 'cafe_restaurant');
  readonly activeShift = computed(() => this.book().posShifts.find((s) => s.status === 'open') ?? null);
  readonly orderModes: { id: OrderMode; label: string }[] = [
    { id: 'dine_in', label: 'صالة' },
    { id: 'takeaway', label: 'تيك أواي' },
    { id: 'delivery', label: 'دليفري' },
  ];
  readonly paymentMethods = [
    { id: 'كاش' as const, label: 'كاش' },
    { id: 'فيزا' as const, label: 'فيزا' },
    { id: 'محفظة إلكترونية' as const, label: 'محفظة' },
  ];

  readonly sellableWarehouses = computed(() =>
    (this.book().warehouses ?? [])
      .filter((w) => w.isSellable)
      .map((w) => ({ id: w.id, code: w.code, name: w.name })),
  );

  readonly categories = computed(() => [
    'الكل',
    ...Array.from(new Set(this.book().products.map((p) => p.category || 'عام'))),
  ]);
  readonly visibleProducts = computed(() =>
    this.book().products.filter(
      (p) =>
        (this.category() === 'الكل' || (p.category || 'عام') === this.category()) &&
        this.matches(p.name, p.sku, p.barcode || ''),
    ),
  );
  readonly cartCount = computed(() => this.sum(this.cart().map((i) => i.qty)));
  readonly rawSubtotal = computed(() => this.sum(this.cart().map((i) => this.round(i.qty * i.price))));
  readonly subtotal = computed(() => Math.max(0, this.round(this.rawSubtotal() - (this.discount() || 0))));
  readonly vat = computed(() =>
    this.vatRate() > 0 ? this.round(this.subtotal() * (this.vatRate() / 100)) : 0,
  );
  readonly appliedDeliveryFee = computed(() =>
    this.isFnb() && this.orderMode() === 'delivery' ? Math.max(0, this.round(this.deliveryFee() || 0)) : 0,
  );
  readonly total = computed(() => this.round(this.subtotal() + this.vat() + this.appliedDeliveryFee()));
  readonly shiftVariance = computed(() => {
    const sh = this.activeShift();
    return sh ? this.round((this.actualCashInput() || 0) - sh.expectedCash) : 0;
  });
  itemTypeBadge = (p: Product) =>
    p.itemType === 'recipe' ? 'وصفة' : p.itemType === 'service' ? 'خدمة' : p.itemType === 'subscription' ? 'اشتراك' : '';

  qtyInCart = (name: string) => this.cart().find((i) => i.name === name)?.qty ?? 0;

  qrCells = (r: PosReceipt) =>
    etaQrCells([this.company().name, this.company().taxId, r.number, r.date, r.total].join('|'));

  productForItem(item: LineItem) {
    return this.book().products.find((p) => p.sku === item.sku || p.name === item.name);
  }
  saleUnitPrice(p: Product): number {
    return p.salePrice ?? this.round(p.price * 1.32);
  }
  addProduct(p: Product) {
    const unitPrice = this.saleUnitPrice(p);
    this.cart.update((items) => {
      const idx = items.findIndex((x) => x.sku === p.sku || x.name === p.name);
      if (idx >= 0) return items.map((x, i) => (i === idx ? { ...x, qty: x.qty + 1 } : x));
      return [
        ...items,
        {
          sku: p.sku,
          name: p.name,
          qty: 1,
          price: unitPrice,
          uom: p.baseUom || 'قطعة',
          uomFactor: 1,
          warehouseId: this.warehouseId(),
          itemType: p.itemType ?? 'stock',
        },
      ];
    });
  }
  toggleItemUom(index: number) {
    this.cart.update((items) =>
      items.map((x, idx) => {
        if (idx !== index) return x;
        const p = this.productForItem(x);
        if (!p?.secondaryUom || !p.uomFactor) return x;
        const isBase = (x.uomFactor ?? 1) === 1;
        const basePrice = this.saleUnitPrice(p);
        return {
          ...x,
          uom: isBase ? p.secondaryUom : (p.baseUom || 'قطعة'),
          uomFactor: isBase ? p.uomFactor : 1,
          price: isBase ? this.round(basePrice * p.uomFactor) : basePrice,
        };
      }),
    );
  }
  scanBarcode() {
    const code = this.barcode().trim();
    if (!code) return;
    const found = this.book().products.find(
      (p) => p.barcode === code || p.sku.toLowerCase() === code.toLowerCase(),
    );
    if (found) {
      this.addProduct(found);
      this.barcode.set('');
      this.t.notify('تمت إضافة ' + found.name);
    } else {
      this.t.notify('لم يتم العثور على صنف بهذا الباركود');
    }
  }
  changeQty(i: number, delta: number) {
    this.cart.update((items) =>
      items
        .map((x, idx) => (idx === i ? { ...x, qty: x.qty + delta } : x))
        .filter((x) => x.qty > 0),
    );
  }
  clearCart() {
    this.cart.set([]);
    this.discount.set(0);
  }
  async checkout() {
    const receipt = await this.api.checkoutPos({
      items: this.cart().map((it) => ({ ...it, warehouseId: this.warehouseId() })),
      discount: this.discount() || 0,
      paymentMethod: this.paymentMethod(),
      warehouseId: this.warehouseId(),
      orderMode: this.isFnb() ? this.orderMode() : undefined,
      tableNumber: this.isFnb() && this.orderMode() === 'dine_in' ? this.tableNumber() : undefined,
      deliveryFee: this.appliedDeliveryFee(),
      deliveryChannel: this.isFnb() && this.orderMode() === 'delivery' ? this.deliveryChannel() : undefined,
    });
    if (receipt) {
      this.kitchenMode.set(false);
      this.lastReceipt.set(receipt);
      this.clearCart();
      this.modal.set('receipt');
    }
  }
  openShiftModal() {
    this.shiftCashier = this.book().users[0]?.name ?? 'الكاشير';
    this.shiftFloat = 1500;
    this.modal.set('open-shift');
  }
  async confirmOpenShift() {
    if (
      await this.api.openPosShift({
        cashier: this.shiftCashier,
        openingFloat: this.shiftFloat,
        warehouseId: this.warehouseId(),
      })
    ) {
      this.close();
    }
  }
  openCloseShiftModal() {
    const sh = this.activeShift();
    if (!sh) return;
    this.actualCashInput.set(sh.expectedCash);
    this.shiftNotes = '';
    this.modal.set('close-shift');
  }
  async confirmCloseShift() {
    const closed = await this.api.closePosShift({
      actualCash: this.actualCashInput() || 0,
      notes: this.shiftNotes,
    });
    if (closed) {
      this.closedShift.set(closed);
      this.modal.set('z-report');
    }
  }
  openShiftHistory() {
    this.modal.set('shift-history');
  }
  viewZReport(sh: PosShift) {
    this.closedShift.set(sh);
    this.modal.set('z-report');
  }
}
