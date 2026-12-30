import { Component, computed, inject, signal } from '@angular/core';
import {
  LucideAlertTriangle,
  LucideArrowLeftRight,
  LucideBarcode,
  LucideBoxes,
  LucideClipboardCheck,
  LucideDownload,
  LucideFileText,
  LucideLayers,
  LucidePackageCheck,
  LucidePackageMinus,
  LucidePackagePlus,
  LucidePencilLine,
  LucidePlus,
  LucidePrinter,
  LucideSearch,
  LucideShoppingCart,
  LucideTrash2,
  LucideTrendingUp,
  LucideWarehouse,
} from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { InventoryApiService } from '../../core/services/inventory-api.service';
import {
  BundleComponent,
  CatalogItemType,
  Product,
  StockBatch,
  StockMovement,
  StockSerial,
  TrackingMode,
  WarehouseTransfer,
  WarehouseType,
} from '../../core/models/accounting.models';
import { barcodeViewBoxWidth, generateBarcodeBars } from '../../core/utils/barcode.util';
import { exportCsv } from '../../core/utils/export.util';
import { firstValueFrom } from 'rxjs';
import { normalize } from '../../core/utils/text.util';

type InvTab = 'products' | 'warehouses' | 'vouchers' | 'tracking' | 'stocktake' | 'reorder';
type ProfitSub = 'items' | 'invoices' | 'slow';

const REF_DATE_MS = Date.parse('2026-12-29');

@Component({
  selector: 'app-inventory',
  imports: [
    ...ui,
    LucideAlertTriangle,
    LucideArrowLeftRight,
    LucideBarcode,
    LucideBoxes,
    LucideClipboardCheck,
    LucideDownload,
    LucideFileText,
    LucideLayers,
    LucidePackageCheck,
    LucidePackageMinus,
    LucidePackagePlus,
    LucidePencilLine,
    LucidePlus,
    LucidePrinter,
    LucideSearch,
    LucideShoppingCart,
    LucideTrash2,
    LucideTrendingUp,
    LucideWarehouse,
  ],
  templateUrl: './inventory.html',
  styleUrl: './inventory.scss',
})
export class Inventory extends Workspace {
  private readonly invApi = inject(InventoryApiService);

  readonly activeTab = signal<InvTab>('products');
  readonly stockStatus = signal('الكل');
  readonly statusOptions = ['الكل', 'متوفر', 'تحت حد الطلب', 'نفد', 'باقات'];
  readonly voucherFilter = signal('الكل');
  readonly voucherTypes = ['الكل', 'GRN', 'ISSUE', 'TRANSFER', 'SCRAP', 'ADJUST', 'SALE', 'PURCHASE'];
  readonly serialFilter = signal('الكل');
  readonly serialStatuses = ['الكل', 'في المخزن', 'مُباع', 'مرتجع'];
  readonly trackingView = signal<'batches' | 'serials'>('batches');
  readonly profitSub = signal<ProfitSub>('items');
  readonly costingMethod = signal<'wac' | 'fifo'>('wac');
  readonly stocktakeWarehouse = signal('ALL');
  readonly selectedCardSku = signal('');
  readonly barcodeSku = signal('');
  readonly barcodeCount = signal(6);
  readonly printTransfer = signal<WarehouseTransfer | null>(null);
  readonly printGrnMovement = signal<StockMovement | null>(null);

  readonly counts = signal<Record<string, number>>({});

  readonly grnSku = signal('');
  readonly issueSku = signal('');
  readonly issueWarehouseId = signal('wh-main');
  readonly grnUomOpts = computed(() => {
    const prod = this.book().products.find((p) => p.sku === this.grnSku());
    const opts = [{ id: 'base', name: prod?.baseUom || 'وحدة أساسية' }];
    if (prod?.secondaryUom) {
      opts.push({
        id: 'secondary',
        name: `${prod.secondaryUom} (= ${prod.uomFactor ?? 1} ${prod.baseUom || 'وحدة'})`,
      });
    }
    return opts;
  });
  readonly issueBatchOpts = computed(() =>
    this.sortedBatches()
      .filter((b) => b.sku === this.issueSku() && b.warehouseId === this.issueWarehouseId())
      .map((bt) => ({
        id: bt.id,
        code: bt.batchNo,
        name: `انتهاء ${bt.expiryDate}`,
        hint: `متاح: ${bt.qty}`,
      })),
  );

  // ---- Computed core lists (declared before forms that read them) ----
  readonly warehouses = computed(() => this.book().warehouses ?? []);
  readonly sellableWarehouses = computed(() => this.warehouses().filter((w) => w.isSellable));
  readonly sellableWhOpts = computed(() =>
    this.sellableWarehouses().map((w) => ({ id: w.id, code: w.code, name: w.name })),
  );
  readonly stocktakeWhOpts = computed(() => [
    { id: 'ALL', name: 'كل المستودعات القابلة للبيع' },
    ...this.sellableWhOpts(),
  ]);

  // ---- Forms ----
  productForm: {
    sku?: string;
    name: string;
    category: string;
    barcode: string;
    baseUom: string;
    secondaryUom: string;
    uomFactor: number;
    trackingMode: TrackingMode;
    price: number;
    salePrice: number;
    minimum: number;
    maxStock: number;
    warehouseId: string;
    initialQty: number;
    isBundle: boolean;
    bundleComponents: BundleComponent[];
    itemType: CatalogItemType;
    recipeIngredients: { sku: string; qty: number; unitLabel?: string }[];
    subscriptionVisits: number;
    subscriptionDays: number;
    subscriptionDeferred: boolean;
  } = this.emptyProductForm();

  warehouseForm: {
    name: string;
    code: string;
    type: WarehouseType;
    center: string;
    keeper: string;
  } = { name: '', code: '', type: 'branch', center: '', keeper: '' };

  grnForm = {
    poId: '',
    sku: '',
    warehouseId: 'wh-main',
    qty: 10,
    unitCost: 0,
    uomMode: 'base' as 'base' | 'secondary',
    batchNo: '',
    expiryDate: '2027-12-31',
    serialText: '',
    notes: '',
    creditAccountId: 'ap' as 'ap' | 'other',
  };

  issueForm = {
    sku: '',
    warehouseId: 'wh-main',
    qty: 1,
    center: '',
    batchId: '',
    notes: '',
  };

  transferForm = {
    sku: '',
    fromWarehouseId: 'wh-main',
    toWarehouseId: 'wh-branch',
    qty: 5,
    inTransit: true,
    notes: '',
  };

  scrapForm = {
    sku: '',
    warehouseId: 'wh-main',
    qty: 1,
    reason: 'تلف عبوات أثناء التخزين',
    action: 'move_to_scrap' as 'move_to_scrap' | 'write_off',
    batchId: '',
  };

  // ---- Additional combobox options ----
  readonly warehouseFilterOpts = computed(() =>
    this.opts(['الكل', ...this.warehouses().map((w) => w.name)]),
  );
  readonly warehouseIdOpts = computed(() =>
    this.warehouses().map((w) => ({
      id: w.id,
      code: w.code,
      name: w.name,
      hint: w.isSellable ? 'قابل للبيع' : 'هوالك (غير قابل للبيع)',
    })),
  );
  readonly skuOpts = computed(() =>
    this.book().products.map((p) => ({
      id: p.sku,
      code: p.sku,
      name: p.name,
      hint: `متاح: ${p.qty} ${p.baseUom ?? 'وحدة'}`,
    })),
  );
  readonly nonBundleSkuOpts = computed(() =>
    this.book()
      .products.filter((p) => !p.isBundle)
      .map((p) => ({ id: p.sku, code: p.sku, name: p.name })),
  );
  readonly openPoOpts = computed(() => [
    { id: '', name: 'بدون أمر شراء (استلام مباشر)' },
    ...this.book()
      .purchaseOrders.filter((po) => po.status !== 'تم التحويل')
      .map((po) => ({
        id: po.id,
        code: po.number,
        name: `${po.number} · ${this.partyName(po.partyId)}`,
        hint: `${po.items.length} أصناف`,
      })),
  ]);

  readonly warehouseTypeOpts = [
    { id: 'main', name: 'مخزن رئيسي' },
    { id: 'branch', name: 'مخزن فرع' },
    { id: 'van', name: 'سيارة توزيع (مندوب)' },
    { id: 'scrap', name: 'مخزن هوالك وتوالف' },
  ];
  readonly trackingModeOpts = [
    { id: 'none', name: 'عادي (كمية فقط)' },
    { id: 'batch', name: 'تشغيلة وصلاحية (Batch & Expiry)' },
    { id: 'serial', name: 'رقم تسلسلي (Serial Number)' },
  ];
  readonly itemTypeOpts = [
    { id: 'stock', name: 'صنف مخزني (Stock)' },
    { id: 'service', name: 'خدمة / مصنعية (Service)' },
    { id: 'recipe', name: 'وصفة F&B بمكونات (Recipe)' },
    { id: 'subscription', name: 'باقة / اشتراك (Subscription)' },
  ];
  itemTypeLabel = (t?: CatalogItemType) =>
    ({ stock: 'مخزني', service: 'خدمة', recipe: 'وصفة F&B', subscription: 'اشتراك' }[t ?? 'stock']);
  readonly creditAccOpts = [
    { id: 'ap', name: 'موردون تجاريون (2101)' },
    { id: 'other', name: 'إيرادات/تسويات أخرى (4201)' },
  ];
  readonly scrapActionOpts = [
    { id: 'move_to_scrap', name: 'نقل لمخزن الهوالك والتوالف (5209)' },
    { id: 'write_off', name: 'إعدام نهائي وإخراج من المخازن (5209)' },
  ];

  // ---- KPIs ----
  readonly totalStockValue = computed(() =>
    this.sum(this.book().products.map((p) => this.round(p.qty * p.price))),
  );
  readonly fifoTotalValue = computed(() =>
    this.sum(
      this.book().products.map((p) => {
        const layers = p.fifoLayers ?? [];
        if (!layers.length) return this.round(p.qty * p.price);
        return this.sum(layers.map((l) => this.round(l.qty * l.unitCost)));
      }),
    ),
  );
  readonly activeSkuCount = computed(() => this.book().products.length);
  readonly multiUomCount = computed(
    () => this.book().products.filter((p) => !!p.secondaryUom && (p.uomFactor ?? 1) > 1).length,
  );
  readonly bundleCount = computed(() => this.book().products.filter((p) => !!p.isBundle).length);
  readonly lowStockItems = computed(() =>
    this.book().products.filter((p) => !p.isBundle && p.qty <= p.minimum),
  );
  readonly scrapWarehouseValue = computed(() => {
    const scrapIds = new Set(this.warehouses().filter((w) => !w.isSellable).map((w) => w.id));
    return this.sum(
      this.book().products.map((p) => {
        const sq = Object.entries(p.warehouseQty ?? {}).reduce(
          (acc, [wId, q]) => acc + (scrapIds.has(wId) ? q : 0),
          0,
        );
        return this.round(sq * p.price);
      }),
    );
  });
  readonly nearOrExpiredBatches = computed(() =>
    this.sortedBatches().filter((b) => b.qty > 0 && this.daysUntilExpiry(b.expiryDate) <= 60),
  );
  readonly nearOrExpiredValue = computed(() =>
    this.sum(this.nearOrExpiredBatches().map((b) => this.round(b.qty * b.unitCost))),
  );
  readonly riskValue = computed(() =>
    this.round(this.scrapWarehouseValue() + this.nearOrExpiredValue()),
  );
  readonly inTransitCount = computed(
    () => this.book().transfers.filter((tr) => tr.status === 'in_transit').length,
  );

  // ---- Filtered Products ----
  readonly filteredProducts = computed(() => {
    const q = normalize(this.search().trim());
    const whFilter = this.filter();
    const st = this.stockStatus();
    return this.book().products.filter((p) => {
      if (whFilter !== 'الكل') {
        const wh = this.warehouses().find((w) => w.name === whFilter);
        if (wh && (p.warehouseQty?.[wh.id] ?? 0) <= 0 && p.warehouse !== whFilter) return false;
      }
      const statusLabel = this.productStatus(p);
      if (st === 'باقات' && !p.isBundle) return false;
      if (st !== 'الكل' && st !== 'باقات' && statusLabel !== st) return false;
      if (!q) return true;
      return normalize([p.sku, p.name, p.barcode ?? '', p.category ?? '', p.batchNo ?? ''].join(' ')).includes(q);
    });
  });
  readonly pagedProducts = computed(() => this.paginate(this.filteredProducts()));

  // ---- Warehouses summary ----
  readonly warehouseCards = computed(() =>
    this.warehouses().map((w) => {
      let skuCount = 0;
      let totalUnits = 0;
      let totalValue = 0;
      for (const p of this.book().products) {
        const q = p.warehouseQty?.[w.id] ?? 0;
        if (q > 0) {
          skuCount++;
          totalUnits += q;
          totalValue = this.round(totalValue + q * p.price);
        }
      }
      return { ...w, skuCount, totalUnits, totalValue };
    }),
  );

  // ---- Vouchers / Movements ----
  readonly filteredMovements = computed(() => {
    const q = normalize(this.search().trim());
    const tf = this.voucherFilter();
    return (this.book().stockMovements ?? []).filter((m) => {
      if (tf !== 'الكل' && !m.type.startsWith(tf)) return false;
      if (!q) return true;
      return normalize([m.ref, m.sku, m.productName, m.warehouseName, m.notes ?? '', m.batchNo ?? ''].join(' ')).includes(q);
    });
  });
  readonly pagedMovements = computed(() => this.paginate(this.filteredMovements()));

  // ---- Tracking: Batches (FEFO sorted) & Serials ----
  readonly sortedBatches = computed(() =>
    [...(this.book().stockBatches ?? [])]
      .filter((b) => b.qty > 0)
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)),
  );
  readonly filteredBatches = computed(() => {
    const q = normalize(this.search().trim());
    return this.sortedBatches().filter((b) => {
      if (!q) return true;
      return normalize([b.sku, b.productName, b.batchNo, this.warehouseName(b.warehouseId)].join(' ')).includes(q);
    });
  });
  readonly filteredSerials = computed(() => {
    const q = normalize(this.search().trim());
    const sf = this.serialFilter();
    const mapLabel: Record<StockSerial['status'], string> = {
      in_stock: 'في المخزن',
      sold: 'مُباع',
      returned: 'مرتجع',
      scrapped: 'تالف',
    };
    return (this.book().stockSerials ?? []).filter((s) => {
      if (sf !== 'الكل' && mapLabel[s.status] !== sf) return false;
      if (!q) return true;
      return normalize([s.serial, s.sku, s.productName, s.invoiceNumber ?? '', s.customerName ?? ''].join(' ')).includes(q);
    });
  });

  // ---- Stocktake ----
  readonly stocktakeRows = computed(() => {
    const whId = this.stocktakeWarehouse();
    const map = this.counts();
    const q = normalize(this.search().trim());
    return this.book()
      .products.filter((p) => !q || normalize([p.sku, p.name, p.category ?? ''].join(' ')).includes(q))
      .map((p) => {
        const systemQty = whId === 'ALL' ? p.qty : (p.warehouseQty?.[whId] ?? 0);
        const actualQty = map[p.sku] ?? systemQty;
        const diffQty = actualQty - systemQty;
        const diffValue = this.round(diffQty * p.price);
        return { product: p, systemQty, actualQty, diffQty, diffValue };
      });
  });
  readonly stocktakeSummary = computed(() => {
    let surplusQty = 0;
    let surplusVal = 0;
    let shortageQty = 0;
    let shortageVal = 0;
    for (const r of this.stocktakeRows()) {
      if (r.diffQty > 0) {
        surplusQty += r.diffQty;
        surplusVal = this.round(surplusVal + r.diffValue);
      } else if (r.diffQty < 0) {
        shortageQty += Math.abs(r.diffQty);
        shortageVal = this.round(shortageVal + Math.abs(r.diffValue));
      }
    }
    return {
      surplusQty,
      surplusVal,
      shortageQty,
      shortageVal,
      netVal: this.round(surplusVal - shortageVal),
      changedCount: this.stocktakeRows().filter((r) => r.diffQty !== 0).length,
    };
  });

  // ---- Reorder & Profitability ----
  readonly reorderQueue = computed(() =>
    this.lowStockItems().map((p) => {
      const target = Math.max(p.maxStock ?? p.minimum * 3, p.minimum * 2);
      const suggestedQty = Math.max(10, target - p.qty);
      return {
        product: p,
        suggestedQty,
        estCost: this.round(suggestedQty * p.price),
      };
    }),
  );

  readonly itemProfitability = computed(() => {
    const mode = this.costingMethod();
    const map = new Map<string, { qtySold: number; revenue: number; cogs: number }>();
    for (const inv of this.book().invoices) {
      if (inv.kind !== 'sale') continue;
      for (const item of inv.items) {
        const key = item.sku || this.book().products.find((p) => p.name === item.name)?.sku || item.name;
        const curr = map.get(key) ?? { qtySold: 0, revenue: 0, cogs: 0 };
        const p = this.book().products.find((x) => x.sku === key || x.name === item.name);
        const factor = item.uomFactor ?? 1;
        const baseUnits = item.qty * factor;
        const unitCost = p ? this.effectiveUnitCost(p, mode) : this.round(item.price * 0.72);
        curr.qtySold += baseUnits;
        curr.revenue = this.round(curr.revenue + item.qty * item.price);
        curr.cogs = this.round(curr.cogs + baseUnits * unitCost);
        map.set(key, curr);
      }
    }
    return this.book().products.map((p) => {
      const stat = map.get(p.sku) ?? { qtySold: 0, revenue: 0, cogs: 0 };
      const grossProfit = this.round(stat.revenue - stat.cogs);
      const margin = stat.revenue > 0 ? this.round((grossProfit / stat.revenue) * 100) : 0;
      const unitCost = this.effectiveUnitCost(p, mode);
      return {
        product: p,
        unitCost,
        ...stat,
        grossProfit,
        margin,
        tiedCapital: this.round(p.qty * unitCost),
      };
    });
  });

  readonly invoiceProfitability = computed(() => {
    const mode = this.costingMethod();
    return this.book()
      .invoices.filter((i) => i.kind === 'sale')
      .map((inv) => {
        const cogs =
          mode === 'wac' && inv.cogsTotal && inv.cogsTotal > 0
            ? inv.cogsTotal
            : this.sum(
                inv.items.map((item) => {
                  const p = this.book().products.find(
                    (x) => x.sku === item.sku || x.name === item.name,
                  );
                  const unitCost = p ? this.effectiveUnitCost(p, mode) : this.round(item.price * 0.72);
                  return this.round(item.qty * (item.uomFactor ?? 1) * unitCost);
                }),
              );
        const profit = this.round(inv.subtotal - cogs);
        const margin = inv.subtotal > 0 ? this.round((profit / inv.subtotal) * 100) : 0;
        return {
          invoice: inv,
          customer: this.partyName(inv.partyId),
          cogs,
          profit,
          margin,
        };
      });
  });

  readonly slowMovingStock = computed(() =>
    this.itemProfitability()
      .filter((r) => r.qtySold <= 5 && r.product.qty > 0)
      .sort((a, b) => b.tiedCapital - a.tiedCapital),
  );

  // ---- Selected Item Movement Card ----
  readonly selectedCardProduct = computed(() =>
    this.book().products.find((p) => p.sku === this.selectedCardSku()),
  );
  readonly selectedCardMovements = computed(() => {
    const sku = this.selectedCardSku();
    if (!sku) return [];
    return (this.book().stockMovements ?? [])
      .filter((m) => m.sku === sku)
      .sort((a, b) => a.date.localeCompare(b.date));
  });

  // ---- Barcode preview ----
  readonly barcodeProduct = computed(() =>
    this.book().products.find((p) => p.sku === this.barcodeSku()),
  );
  readonly barcodeBars = computed(() => {
    const p = this.barcodeProduct();
    if (!p) return [];
    return generateBarcodeBars(p.barcode || p.sku);
  });
  readonly barcodeWidth = computed(() => {
    const p = this.barcodeProduct();
    return barcodeViewBoxWidth(p?.barcode || p?.sku || 'MIZAN');
  });
  readonly barcodeRepeat = computed(() =>
    Array.from({ length: Math.max(1, Math.min(24, this.barcodeCount())) }, (_, i) => i),
  );

  // ---- Helpers ----
  emptyProductForm() {
    return {
      sku: undefined,
      name: '',
      category: 'عام',
      barcode: '',
      baseUom: 'قطعة',
      secondaryUom: '',
      uomFactor: 12,
      trackingMode: 'none' as TrackingMode,
      price: 0,
      salePrice: 0,
      minimum: 20,
      maxStock: 200,
      warehouseId: this.sellableWarehouses?.()[0]?.id ?? 'wh-main',
      initialQty: 0,
      isBundle: false,
      bundleComponents: [] as BundleComponent[],
      itemType: 'stock' as CatalogItemType,
      recipeIngredients: [] as { sku: string; qty: number; unitLabel?: string }[],
      subscriptionVisits: 10,
      subscriptionDays: 365,
      subscriptionDeferred: true,
    };
  }

  warehouseName(id?: string): string {
    if (!id) return '—';
    return this.warehouses().find((w) => w.id === id)?.name ?? id;
  }

  partyName(id: string): string {
    return this.book().parties.find((p) => p.id === id)?.name ?? '—';
  }

  productSalePrice(p: Product): number {
    return p.salePrice ?? this.round(p.price * 1.25);
  }

  productMargin(p: Product): number {
    const sp = this.productSalePrice(p);
    if (sp <= 0) return 0;
    return this.round(((sp - p.price) / sp) * 100);
  }

  productStatus(p: Product): string {
    if (p.qty <= 0) return 'نفد';
    if (!p.isBundle && p.qty <= p.minimum) return 'تحت حد الطلب';
    return 'متوفر';
  }

  effectiveUnitCost(p: Product, mode: 'wac' | 'fifo'): number {
    if (mode === 'fifo' && p.fifoLayers?.length) {
      return p.fifoLayers[0].unitCost;
    }
    return p.price;
  }

  whTypeLabel(t: WarehouseType): string {
    return (
      { main: 'رئيسي', branch: 'فرع', van: 'سيارة توزيع', scrap: 'هوالك وتوالف' }[t] ?? t
    );
  }

  movementTypeLabel(t: StockMovement['type']): string {
    const map: Record<StockMovement['type'], string> = {
      OPENING: 'رصيد افتتاحي',
      GRN: 'استلام مخزني (GRN)',
      PURCHASE: 'مشتريات',
      SALE: 'مبيعات',
      ISSUE: 'صرف مخزني',
      TRANSFER_OUT: 'تحويل صادر',
      TRANSFER_IN: 'تحويل وارد',
      RETURN_IN: 'مرتجع مبيعات',
      RETURN_OUT: 'مرتجع مشتريات',
      SCRAP: 'هوالك / تالف',
      ADJUST_IN: 'تسوية زيادة',
      ADJUST_OUT: 'تسوية عجز',
    };
    return map[t] ?? t;
  }

  daysUntilExpiry(expiryDate: string): number {
    return Math.ceil((Date.parse(expiryDate) - REF_DATE_MS) / 86400000);
  }

  expiryBadge(expiryDate: string): { label: string; cls: string } {
    const days = this.daysUntilExpiry(expiryDate);
    if (days < 0) return { label: `منتهي الصلاحية (${Math.abs(days)} يوم)`, cls: 'danger' };
    if (days <= 30) return { label: `ينتهي خلال ${days} يوم`, cls: 'warn' };
    if (days <= 60) return { label: `ينتهي خلال ${days} يوم`, cls: 'amber' };
    return { label: `ساري (${days} يوم)`, cls: 'ok' };
  }

  serialStatusLabel(s: StockSerial['status']): string {
    return { in_stock: 'في المخزن', sold: 'مُباع', returned: 'مرتجع', scrapped: 'تالف' }[s];
  }

  // ---- Weighted Avg Cost live preview in GRN ----
  readonly grnWacPreview = computed(() => {
    const p = this.book().products.find((x) => x.sku === this.grnSku());
    if (!p) return 0;
    const factor =
      this.grnForm.uomMode === 'secondary' && p.secondaryUom ? (p.uomFactor ?? 1) : 1;
    const addBaseQty = Math.max(0, (Number(this.grnForm.qty) || 0) * factor);
    const unitBaseCost = (Number(this.grnForm.unitCost) || 0) / Math.max(1, factor);
    return this.round((p.qty * p.price + addBaseQty * unitBaseCost) / Math.max(1, p.qty + addBaseQty));
  });

  // ---- Selected product helpers for modals ----
  getGrnProduct(): Product | undefined {
    return this.book().products.find((p) => p.sku === this.grnForm.sku);
  }

  getIssueAvailable(): number {
    const p = this.book().products.find((x) => x.sku === this.issueForm.sku);
    if (!p) return 0;
    return p.warehouseQty?.[this.issueForm.warehouseId] ?? 0;
  }

  getIssueBatches(): StockBatch[] {
    return this.sortedBatches().filter(
      (b) => b.sku === this.issueForm.sku && b.warehouseId === this.issueForm.warehouseId,
    );
  }

  getTransferAvailable(): number {
    const p = this.book().products.find((x) => x.sku === this.transferForm.sku);
    if (!p) return 0;
    return p.warehouseQty?.[this.transferForm.fromWarehouseId] ?? 0;
  }

  getScrapAvailable(): number {
    const p = this.book().products.find((x) => x.sku === this.scrapForm.sku);
    if (!p) return 0;
    return p.warehouseQty?.[this.scrapForm.warehouseId] ?? 0;
  }

  // ---- Actions & Modal Triggers ----
  setTab(tab: InvTab) {
    this.activeTab.set(tab);
    this.page.set(1);
    if (tab === 'stocktake') this.resetStocktakeCounts();
  }

  resetStocktakeCounts() {
    const whId = this.stocktakeWarehouse();
    this.counts.set(
      Object.fromEntries(
        this.book().products.map((p) => [p.sku, whId === 'ALL' ? p.qty : (p.warehouseQty?.[whId] ?? 0)]),
      ),
    );
  }

  setStocktakeCount(sku: string, val: number) {
    const next = Math.max(0, Math.round(Number(val) || 0));
    this.counts.update((prev) => ({ ...prev, [sku]: next }));
  }

  onStocktakeWarehouseChange(whId: string) {
    this.stocktakeWarehouse.set(whId);
    this.resetStocktakeCounts();
  }

  openNewProduct() {
    this.productForm = this.emptyProductForm();
    this.modal.set('product');
  }

  openEditProduct(p: Product) {
    this.productForm = {
      sku: p.sku,
      name: p.name,
      category: p.category ?? 'عام',
      barcode: p.barcode ?? '',
      baseUom: p.baseUom ?? 'قطعة',
      secondaryUom: p.secondaryUom ?? '',
      uomFactor: p.uomFactor ?? 12,
      trackingMode: p.trackingMode ?? 'none',
      price: p.price,
      salePrice: this.productSalePrice(p),
      minimum: p.minimum,
      maxStock: p.maxStock ?? 200,
      warehouseId: this.sellableWarehouses?.()[0]?.id ?? 'wh-main',
      initialQty: p.qty,
      isBundle: !!p.isBundle,
      bundleComponents: structuredClone(p.bundleComponents ?? []),
      itemType: (p.itemType ?? 'stock') as CatalogItemType,
      recipeIngredients: structuredClone(p.recipeIngredients ?? []),
      subscriptionVisits: p.subscriptionMeta?.visits ?? 10,
      subscriptionDays: p.subscriptionMeta?.durationDays ?? 365,
      subscriptionDeferred: p.subscriptionMeta?.deferRevenue ?? true,
    };
    this.modal.set('product');
  }

  addRecipeRow() {
    const firstSku = this.book().products.find((p) => (p.itemType ?? 'stock') === 'stock')?.sku ?? '';
    this.productForm.recipeIngredients.push({ sku: firstSku, qty: 1, unitLabel: '' });
  }
  removeRecipeRow(idx: number) {
    this.productForm.recipeIngredients.splice(idx, 1);
  }

  addBundleRow() {
    const firstSku = this.book().products.find((p) => !p.isBundle)?.sku ?? '';
    this.productForm.bundleComponents.push({ sku: firstSku, qty: 1 });
  }

  removeBundleRow(idx: number) {
    this.productForm.bundleComponents.splice(idx, 1);
  }

  async submitProduct() {
    const res = await firstValueFrom(
      this.invApi.saveProduct({
        ...this.productForm,
        bundleComponents: this.productForm.isBundle ? this.productForm.bundleComponents : undefined,
        recipeIngredients:
          this.productForm.itemType === 'recipe' ? this.productForm.recipeIngredients : undefined,
        subscriptionMeta:
          this.productForm.itemType === 'subscription'
            ? {
                visits: this.productForm.subscriptionVisits,
                durationDays: this.productForm.subscriptionDays,
                deferRevenue: this.productForm.subscriptionDeferred,
              }
            : undefined,
      }),
    );
    if (res.data) this.close();
  }

  openItemCard(p: Product) {
    this.selectedCardSku.set(p.sku);
    this.modal.set('itemCard');
  }

  exportItemCardCsv() {
    const p = this.selectedCardProduct();
    if (!p) return;
    exportCsv(
      `item-card-${p.sku}`,
      ['التاريخ', 'المرجع', 'المستودع', 'النوع', 'وارد', 'صادر', 'الرصيد', 'تكلفة الوحدة', 'القيمة', 'ملاحظات'],
      this.selectedCardMovements().map((m) => [
        m.date,
        m.ref,
        m.warehouseName,
        this.movementTypeLabel(m.type),
        m.qtyIn,
        m.qtyOut,
        m.balanceAfter,
        m.unitCost,
        m.totalValue,
        m.notes ?? '',
      ]),
    );
  }

  openBarcode(p: Product) {
    this.barcodeSku.set(p.sku);
    this.barcodeCount.set(6);
    this.modal.set('barcode');
  }

  openAddWarehouse() {
    this.warehouseForm = {
      name: '',
      code: '',
      type: 'branch',
      center: this.book().centers[0] ?? '',
      keeper: this.book().users[0]?.name ?? '',
    };
    this.modal.set('warehouse');
  }

  async submitWarehouse() {
    const res = await firstValueFrom(this.invApi.addWarehouse(this.warehouseForm));
    if (res.data) this.close();
  }

  openGrn(p?: Product) {
    const prod = p ?? this.book().products.find((x) => !x.isBundle) ?? this.book().products[0];
    this.grnSku.set(prod?.sku ?? '');
    this.grnForm = {
      poId: '',
      sku: prod?.sku ?? '',
      warehouseId: this.sellableWarehouses?.()[0]?.id ?? 'wh-main',
      qty: 10,
      unitCost: prod?.price ?? 0,
      uomMode: 'base',
      batchNo: prod?.trackingMode === 'batch' ? `B26-${Date.now().toString().slice(-4)}` : '',
      expiryDate: '2027-12-31',
      serialText: '',
      notes: '',
      creditAccountId: 'ap',
    };
    this.modal.set('grn');
  }

  onGrnPoSelect(poId: string) {
    this.grnForm.poId = poId;
    const po = this.book().purchaseOrders.find((x) => x.id === poId);
    if (po && po.items.length) {
      const it = po.items[0];
      const match = this.book().products.find((p) => p.sku === it.sku || p.name === it.name);
      if (match) {
        this.grnForm.sku = match.sku;
        this.grnSku.set(match.sku);
      }
      this.grnForm.qty = it.qty;
      this.grnForm.unitCost = it.price;
      this.grnForm.notes = `استلام مقابل أمر الشراء ${po.number}`;
    }
  }

  onGrnSkuSelect(sku: string) {
    this.grnForm.sku = sku;
    this.grnSku.set(sku);
    const prod = this.book().products.find((p) => p.sku === sku);
    if (prod) {
      this.grnForm.unitCost = prod.price;
      this.grnForm.uomMode = 'base';
      if (prod.trackingMode === 'batch') {
        this.grnForm.batchNo = `B26-${Date.now().toString().slice(-4)}`;
      }
    }
  }

  async submitGrn() {
    const prod = this.getGrnProduct();
    const useSec = this.grnForm.uomMode === 'secondary' && !!prod?.secondaryUom;
    const serials = this.grnForm.serialText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await firstValueFrom(
      this.invApi.receiveGrn({
        sku: this.grnForm.sku,
        warehouseId: this.grnForm.warehouseId,
        qty: Number(this.grnForm.qty),
        unitCost: Number(this.grnForm.unitCost),
        uom: useSec ? prod?.secondaryUom : prod?.baseUom,
        uomFactor: useSec ? (prod?.uomFactor ?? 1) : 1,
        poId: this.grnForm.poId || undefined,
        batchNo: this.grnForm.batchNo || undefined,
        expiryDate: this.grnForm.batchNo ? this.grnForm.expiryDate : undefined,
        serials: serials.length ? serials : undefined,
        notes: this.grnForm.notes,
        creditAccountId: this.grnForm.creditAccountId,
      }),
    );
    if (res.data) this.close();
  }

  openIssue(p?: Product) {
    const prod = p ?? this.book().products[0];
    const whId = this.sellableWarehouses?.()[0]?.id ?? 'wh-main';
    this.issueSku.set(prod?.sku ?? '');
    this.issueWarehouseId.set(whId);
    this.issueForm = {
      sku: prod?.sku ?? '',
      warehouseId: whId,
      qty: 1,
      center: this.book().centers[0] ?? '',
      batchId: '',
      notes: '',
    };
    const batches = this.getIssueBatches();
    if (batches.length) this.issueForm.batchId = batches[0].id;
    this.modal.set('issue');
  }

  onIssueSkuChange(sku: string) {
    this.issueForm.sku = sku;
    this.issueSku.set(sku);
    const batches = this.getIssueBatches();
    this.issueForm.batchId = batches[0]?.id ?? '';
  }

  onIssueWarehouseChange(whId: string) {
    this.issueForm.warehouseId = whId;
    this.issueWarehouseId.set(whId);
    const batches = this.getIssueBatches();
    this.issueForm.batchId = batches[0]?.id ?? '';
  }

  async submitIssue() {
    const res = await firstValueFrom(
      this.invApi.issueStock({
        sku: this.issueForm.sku,
        warehouseId: this.issueForm.warehouseId,
        qty: Number(this.issueForm.qty),
        center: this.issueForm.center,
        batchId: this.issueForm.batchId || undefined,
        notes: this.issueForm.notes,
      }),
    );
    if (res.data) this.close();
  }

  openTransfer(p?: Product) {
    const prod = p ?? this.book().products[0];
    const fromId = this.sellableWarehouses()[0]?.id ?? 'wh-main';
    const toId = this.sellableWarehouses().find((w) => w.id !== fromId)?.id ?? fromId;
    this.transferForm = {
      sku: prod?.sku ?? '',
      fromWarehouseId: fromId,
      toWarehouseId: toId,
      qty: Math.max(1, Math.min(5, prod?.warehouseQty?.[fromId] ?? 1)),
      inTransit: true,
      notes: '',
    };
    this.modal.set('transfer');
  }

  async submitTransfer() {
    const res = await firstValueFrom(
      this.invApi.transferStock({
        sku: this.transferForm.sku,
        fromWarehouseId: this.transferForm.fromWarehouseId,
        toWarehouseId: this.transferForm.toWarehouseId,
        qty: Number(this.transferForm.qty),
        inTransit: this.transferForm.inTransit,
        notes: this.transferForm.notes,
      }),
    );
    if (res.data) this.close();
  }

  async confirmReceiveTransfer(tr: WarehouseTransfer) {
    await firstValueFrom(this.invApi.confirmTransferReceipt(tr.id));
  }

  openPrintTransfer(tr: WarehouseTransfer) {
    this.printTransfer.set(tr);
    this.modal.set('printTransfer');
  }

  openPrintGrn(m: StockMovement) {
    this.printGrnMovement.set(m);
    this.modal.set('printGrn');
  }

  openScrap(p?: Product, batch?: StockBatch) {
    const prod = p ?? this.book().products.find((x) => x.sku === batch?.sku) ?? this.book().products[0];
    const whId = batch?.warehouseId ?? this.sellableWarehouses()[0]?.id ?? 'wh-main';
    this.scrapForm = {
      sku: prod?.sku ?? '',
      warehouseId: whId,
      qty: batch ? Math.min(batch.qty, 5) : 1,
      reason: batch && this.daysUntilExpiry(batch.expiryDate) < 0 ? 'انتهاء صلاحية التشغيلة' : 'تلف عبوات أثناء التخزين',
      action: 'move_to_scrap',
      batchId: batch?.id ?? '',
    };
    this.modal.set('scrap');
  }

  async submitScrap() {
    const res = await firstValueFrom(
      this.invApi.recordScrap({
        sku: this.scrapForm.sku,
        warehouseId: this.scrapForm.warehouseId,
        qty: Number(this.scrapForm.qty),
        reason: this.scrapForm.reason,
        action: this.scrapForm.action,
        batchId: this.scrapForm.batchId || undefined,
      }),
    );
    if (res.data) this.close();
  }

  async submitStocktake() {
    const adjustments = this.stocktakeRows()
      .filter((r) => r.diffQty !== 0)
      .map((r) => ({ sku: r.product.sku, actualQty: r.actualQty }));
    const res = await firstValueFrom(
      this.invApi.postStocktake(adjustments, this.stocktakeWarehouse()),
    );
    if (res.data) this.resetStocktakeCounts();
  }

  async autoCreatePo(sku?: string) {
    await firstValueFrom(this.invApi.autoCreateReorderPo(sku ? [sku] : undefined));
  }

  exportProductsCsv() {
    exportCsv(
      'inventory-products',
      ['SKU', 'الباركود', 'الصنف', 'الفئة', 'الوحدة الأساسية', 'الوحدة الثانوية', 'معامل التحويل', 'الرصيد المتاح', 'المحجوز', 'التكلفة', 'سعر البيع', 'الهامش %'],
      this.filteredProducts().map((p) => [
        p.sku,
        p.barcode ?? '',
        p.name,
        p.category ?? '',
        p.baseUom ?? 'قطعة',
        p.secondaryUom ?? '',
        p.uomFactor ?? 1,
        p.qty,
        p.reservedQty ?? 0,
        p.price,
        this.productSalePrice(p),
        this.productMargin(p),
      ]),
    );
  }

  printPage() {
    window.print();
  }
}
