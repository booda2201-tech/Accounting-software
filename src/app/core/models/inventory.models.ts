export type WarehouseType = 'main' | 'branch' | 'van' | 'scrap';

export type TrackingMode = 'none' | 'batch' | 'serial';

export type StockMovementType =
  | 'OPENING'
  | 'GRN'
  | 'PURCHASE'
  | 'SALE'
  | 'ISSUE'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN'
  | 'RETURN_IN'
  | 'RETURN_OUT'
  | 'SCRAP'
  | 'ADJUST_IN'
  | 'ADJUST_OUT';

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  type: WarehouseType;
  center: string;
  keeper: string;
  isSellable: boolean;
  active: boolean;
}

export interface BundleComponent {
  sku: string;
  qty: number;
}

export interface FifoLayer {
  id: string;
  date: string;
  qty: number;
  unitCost: number;
  ref: string;
  warehouseId?: string;
}

export interface StockBatch {
  id: string;
  sku: string;
  productName: string;
  batchNo: string;
  expiryDate: string;
  warehouseId: string;
  qty: number;
  unitCost: number;
}

export interface StockSerial {
  id: string;
  serial: string;
  sku: string;
  productName: string;
  warehouseId: string;
  status: 'in_stock' | 'sold' | 'returned' | 'scrapped';
  invoiceNumber?: string;
  customerName?: string;
  warrantyExpiry?: string;
  date: string;
}

export interface StockMovement {
  id: string;
  date: string;
  ref: string;
  sku: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  type: StockMovementType;
  qtyIn: number;
  qtyOut: number;
  balanceAfter: number;
  unitCost: number;
  totalValue: number;
  notes?: string;
  batchNo?: string;
  uom?: string;
}

export interface ScrapRecord {
  id: string;
  number: string;
  date: string;
  sku: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  qty: number;
  unitCost: number;
  totalCost: number;
  reason: string;
  action: 'move_to_scrap' | 'write_off';
  batchNo?: string;
  journalNumber?: string;
}
