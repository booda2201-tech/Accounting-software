import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import {
  BundleComponent,
  CatalogItemType,
  Product,
  PurchaseOrder,
  ScrapRecord,
  TrackingMode,
  Warehouse,
  WarehouseTransfer,
  WarehouseType,
} from '../models/accounting.models';

export interface SaveProductPayload {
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
}

export interface AddWarehousePayload {
  name: string;
  code?: string;
  type: WarehouseType;
  center: string;
  keeper: string;
}

export interface ReceiveGrnPayload {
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
}

export interface IssueStockPayload {
  sku: string;
  warehouseId: string;
  qty: number;
  center: string;
  notes?: string;
  batchId?: string;
}

export interface RecordScrapPayload {
  sku: string;
  warehouseId: string;
  qty: number;
  reason: string;
  action: 'move_to_scrap' | 'write_off';
  batchId?: string;
}

@Injectable({ providedIn: 'root' })
export class InventoryApiService {
  private http = inject(HttpClient);
  private base = environment.apiUrl + '/api/v1/inventory';

  saveProduct(payload: SaveProductPayload) {
    return this.http.post<{ ok: boolean; data: Product | false }>(`${this.base}/products`, payload);
  }

  addWarehouse(payload: AddWarehousePayload) {
    return this.http.post<{ ok: boolean; data: Warehouse | false }>(`${this.base}/warehouses`, payload);
  }

  receiveGrn(payload: ReceiveGrnPayload) {
    return this.http.post<{ ok: boolean; data: boolean }>(`${this.base}/grn`, payload);
  }

  issueStock(payload: IssueStockPayload) {
    return this.http.post<{ ok: boolean; data: boolean }>(`${this.base}/issue`, payload);
  }

  transferStock(payload: {
    sku: string;
    fromWarehouseId?: string;
    toWarehouseId?: string;
    toWarehouse?: string;
    qty: number;
    notes?: string;
    inTransit?: boolean;
  }) {
    return this.http.post<{ ok: boolean; data: WarehouseTransfer | false }>(
      `${this.base}/transfers`,
      payload,
    );
  }

  confirmTransferReceipt(transferId: string) {
    return this.http.post<{ ok: boolean; data: boolean }>(
      `${this.base}/transfers/${encodeURIComponent(transferId)}/receive`,
      {},
    );
  }

  recordScrap(payload: RecordScrapPayload) {
    return this.http.post<{ ok: boolean; data: ScrapRecord | false }>(`${this.base}/scrap`, payload);
  }

  postStocktake(adjustments: { sku: string; actualQty: number }[], warehouseId = 'ALL') {
    return this.http.post<{ ok: boolean; data: boolean }>(`${this.base}/stocktake`, {
      adjustments,
      warehouseId,
    });
  }

  autoCreateReorderPo(skus?: string[]) {
    return this.http.post<{ ok: boolean; data: PurchaseOrder | false }>(`${this.base}/reorder-po`, {
      skus,
    });
  }
}
