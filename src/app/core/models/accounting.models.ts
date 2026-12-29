import { BaseCurrencyCode, CountryPack } from './localization.models';
import {
  BundleComponent,
  FifoLayer,
  ScrapRecord,
  StockBatch,
  StockMovement,
  StockSerial,
  TrackingMode,
  Warehouse,
} from './inventory.models';

export * from './inventory.models';

export type ModuleKey =
  | 'accounting'
  | 'sales'
  | 'purchases'
  | 'treasury'
  | 'inventory'
  | 'fixedAssets'
  | 'eInvoicing'
  | 'costCenters'
  | 'payroll'
  | 'aiCopilot'
  | 'pos';

export interface Tenant {
  id: string;
  name: string;
  nameEn?: string;
  type: 'trading' | 'services' | 'medical';
  plan: 'أساسي' | 'أعمال' | 'شركات كبرى';
  active: boolean;
  currency: BaseCurrencyCode;
  countryPack: CountryPack;
  modules: Record<ModuleKey, boolean>;
  color: string;
  taxId: string;
  address: string;
  addressEn?: string;
}

export interface Account {
  id: string;
  code: string;
  name: string;
  nature: 'debit' | 'credit';
  parentId?: string;
  balance: number;
}

export interface JournalLine {
  accountId: string;
  costCenterId?: string;
  description: string;
  debit: number;
  credit: number;
}

export interface JournalEntry {
  id: string;
  number: string;
  date: string;
  reference: string;
  description: string;
  status: 'draft' | 'posted' | 'reversed';
  lines: JournalLine[];
  manual?: boolean;
}

export type LineItem = {
  name: string;
  qty: number;
  price: number;
  sku?: string;
  uom?: string;
  uomFactor?: number;
  warehouseId?: string;
};
export type CurrencyCode = 'EGP' | 'SAR' | 'KWD' | 'USD' | 'EUR';

export interface Invoice {
  id: string;
  number: string;
  partyId: string;
  date: string;
  dueDate: string;
  items: LineItem[];
  subtotal: number;
  vat: number;
  total: number;
  paid: number;
  kind: 'sale' | 'purchase' | 'quote';
  converted?: string;
  center: string;
  currency?: CurrencyCode;
  fxRate?: number;
  originalTotal?: number;
  warehouseId?: string;
  cogsTotal?: number;
}
export type Party = {
  id: string;
  name: string;
  taxId: string;
  phone: string;
  limit: number;
  vendor: boolean;
  riskFlag?: boolean;
};
export type Voucher = {
  number: string;
  date: string;
  type: 'قبض' | 'صرف' | 'تحويل';
  account: string;
  description: string;
  amount: number;
  invoiceId?: string;
  currency?: CurrencyCode;
  fxRate?: number;
  originalAmount?: number;
};
export type Asset = {
  name: string;
  date: string;
  cost: number;
  accumulated: number;
  months: number;
};
export type Product = {
  sku: string;
  name: string;
  warehouse: string;
  qty: number;
  minimum: number;
  price: number;
  salePrice?: number;
  batchNo?: string;
  expiryDate?: string;
  category?: string;
  etaCode?: string;
  taxType?: 'T1' | 'T4';
  barcode?: string;
  baseUom?: string;
  secondaryUom?: string;
  uomFactor?: number;
  trackingMode?: TrackingMode;
  maxStock?: number;
  reservedQty?: number;
  warehouseQty?: Record<string, number>;
  isBundle?: boolean;
  bundleComponents?: BundleComponent[];
  fifoLayers?: FifoLayer[];
};

export type ChequeDirection = 'incoming' | 'outgoing';
export type ChequeStatus =
  | 'في الحافظة'
  | 'تحت التحصيل'
  | 'مُحصّل'
  | 'مُظهّر'
  | 'مرتد'
  | 'صادر'
  | 'مصروف من البنك';

export interface Cheque {
  id: string;
  number: string;
  direction: ChequeDirection;
  bankName: string;
  partyId: string;
  party: string;
  due: string;
  amount: number;
  status: ChequeStatus;
  depositBankId?: string;
  endorsedTo?: string;
}

export type EtaDocType = 'Invoice' | 'Credit Note' | 'Debit Note' | 'Receipt';
export type EtaStatus = 'بانتظار الإرسال' | 'معتمدة' | 'مرفوضة' | 'ملغاة';

export interface EtaSubmission {
  id: string;
  docNumber: string;
  docType: EtaDocType;
  partyName: string;
  partyTaxId: string;
  date: string;
  subtotal: number;
  vat: number;
  total: number;
  uuid: string;
  status: EtaStatus;
  errorReason?: string;
  submittedAt?: string;
  clearanceMode?: 'B2B_CLEARANCE' | 'B2C_REPORTING';
  zatcaTlv?: string;
}

export interface WarehouseTransfer {
  id: string;
  number: string;
  date: string;
  sku: string;
  productName: string;
  fromWarehouse: string;
  toWarehouse: string;
  fromWarehouseId?: string;
  toWarehouseId?: string;
  qty: number;
  notes: string;
  status?: 'in_transit' | 'received';
  receivedAt?: string;
  unitCost?: number;
}

export interface PosReceipt {
  id: string;
  number: string;
  date: string;
  items: LineItem[];
  subtotal: number;
  discount: number;
  vat: number;
  total: number;
  paymentMethod: 'كاش' | 'فيزا' | 'محفظة إلكترونية';
  cashier: string;
  etaUuid: string;
}
export type Staff = { name: string; email: string; role: string; active: boolean };

export interface OperatingExpense {
  id: string;
  number: string;
  date: string;
  accountId: string;
  center: string;
  amount: number;
  vatIncluded: boolean;
  vat: number;
  total: number;
  paymentSource: 'cash' | 'bank' | 'custody';
  custodyId?: string;
  receiptRef: string;
  notes: string;
  status: 'معتمد' | 'بانتظار الاعتماد';
}

export interface EmployeeCustody {
  id: string;
  employeeName: string;
  title: string;
  limit: number;
  issued: number;
  settled: number;
  lastDate: string;
}

export interface Employee {
  id: string;
  code: string;
  name: string;
  title: string;
  center: string;
  basicSalary: number;
  allowances: number;
  socialInsurance: number;
  incomeTax: number;
  activeAdvance: number;
  monthlyDeduction: number;
  active: boolean;
  nationality?: 'local' | 'expat';
  serviceYears?: number;
  eosbAccrual?: number;
}

export interface PayrollLine {
  employeeId: string;
  code: string;
  name: string;
  title: string;
  center: string;
  basicSalary: number;
  allowances: number;
  gross: number;
  socialInsurance: number;
  incomeTax: number;
  advanceDeduction: number;
  netSalary: number;
  nationality?: 'local' | 'expat';
  eosbAccrual?: number;
}

export interface PayrollRun {
  id: string;
  month: string;
  monthLabel: string;
  date: string;
  status: 'مرحل' | 'مسودة';
  lines: PayrollLine[];
  totalGross: number;
  totalInsurance: number;
  totalTax: number;
  totalAdvances: number;
  totalNet: number;
  journalNumber?: string;
}

export interface PurchaseOrder {
  id: string;
  number: string;
  partyId: string;
  date: string;
  expectedDate: string;
  center: string;
  items: LineItem[];
  subtotal: number;
  vat: number;
  total: number;
  status: 'مسودة' | 'بانتظار الاعتماد' | 'معتمد' | 'تم التحويل';
  convertedBill?: string;
  notes?: string;
}

export interface ReturnNote {
  id: string;
  kind: 'credit' | 'debit';
  number: string;
  invoiceId: string;
  invoiceNumber: string;
  partyId: string;
  date: string;
  center: string;
  reason: string;
  items: LineItem[];
  subtotal: number;
  vat: number;
  total: number;
  status: 'مرحل';
}

export interface BankReconciliation {
  id: string;
  bankAccountId: string;
  statementDate: string;
  statementBalance: number;
  bookBalance: number;
  clearedIds: string[];
  status: 'معتمدة' | 'قيد المراجعة';
  approvedAt?: string;
}

export interface CurrencyRate {
  code: CurrencyCode;
  name: string;
  symbol: string;
  rate: number;
  isBase?: boolean;
  updatedAt: string;
  history: { date: string; rate: number }[];
}

export interface BudgetLine {
  id: string;
  accountId: string;
  center: string;
  period: 'شهري' | 'سنوي';
  year: number;
  budgetAmount: number;
  notes?: string;
}

export interface RecurringSchedule {
  id: string;
  name: string;
  kind: 'journal' | 'invoice';
  frequency: 'شهري' | 'ربع سنوي' | 'سنوي';
  nextDate: string;
  amount: number;
  debitAccountId?: string;
  creditAccountId?: string;
  partyId?: string;
  center: string;
  active: boolean;
  lastRun?: string;
  runCount: number;
}

export interface FiscalYearClose {
  year: number;
  closedAt: string;
  netProfit: number;
  closingEntryNumber: string;
  openingEntryNumber: string;
  closedBy: string;
}

export interface Book {
  accounts: Account[];
  entries: JournalEntry[];
  audit: AuditRecord[];
  invoices: Invoice[];
  parties: Party[];
  vouchers: Voucher[];
  products: Product[];
  centers: string[];
  assets: Asset[];
  depreciation: string[];
  users: Staff[];
  cheques: Cheque[];
  permissions: Record<string, boolean[]>;
  locks: string[];
  expenses: OperatingExpense[];
  custodies: EmployeeCustody[];
  employees: Employee[];
  payrollRuns: PayrollRun[];
  purchaseOrders: PurchaseOrder[];
  returnNotes: ReturnNote[];
  reconciliations: BankReconciliation[];
  currencies: CurrencyRate[];
  budgets: BudgetLine[];
  recurring: RecurringSchedule[];
  closedYears: FiscalYearClose[];
  etaSubmissions: EtaSubmission[];
  transfers: WarehouseTransfer[];
  posReceipts: PosReceipt[];
  etaTokenConnected: boolean;
  gccVatReady?: boolean;
  eosbPostedMonths?: string[];
  warehouses: Warehouse[];
  stockBatches: StockBatch[];
  stockSerials: StockSerial[];
  stockMovements: StockMovement[];
  scrapRecords: ScrapRecord[];
}
export interface AuditRecord {
  id: string;
  tenantId: string;
  user: string;
  action: string;
  reference: string;
  timestamp: string;
  device: string;
}
