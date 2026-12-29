# Mizan Cloud (ميزان) — Backend Handoff Specification

> Production-ready architecture, database schema (ERD), double-entry accounting rules, RBAC matrix, Egyptian Tax Authority (ETA) compliance rules, and API contract for the **Mizan Cloud Multi-Tenant Accounting SaaS**.

---

## 1. Multi-Tenancy & Isolation Architecture

- **Tenant Header:** Every authenticated request includes `Authorization: Bearer <JWT>` and `X-Tenant-Id: <tenantId>`.
- **Row-Level Isolation (PostgreSQL RLS):** Every operational table carries `tenant_id UUID NOT NULL` indexed as the leading key column. Enforce RLS policies via `current_setting('app.current_tenant_id')`.
- **Module Gating:** Each tenant stores feature flags (`accounting`, `costCenters`, `sales`, `purchases`, `treasury`, `inventory`, `fixedAssets`, `eInvoicing`, `payroll`) editable live from `/super-admin`.

---

## 2. Complete Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    TENANT ||--o{ USER : has
    TENANT ||--o{ ACCOUNT : owns
    TENANT ||--o{ COST_CENTER : owns
    TENANT ||--o{ CURRENCY_RATE : configures
    TENANT ||--o{ PERIOD_LOCK : enforces
    TENANT ||--o{ FISCAL_YEAR_CLOSE : records
    TENANT ||--o{ AUDIT_LOG : records

    ACCOUNT ||--o{ JOURNAL_LINE : referenced_by
    COST_CENTER ||--o{ JOURNAL_LINE : tags
    JOURNAL_ENTRY ||--|{ JOURNAL_LINE : contains

    PARTY ||--o{ INVOICE : billed_to
    INVOICE ||--o{ RETURN_NOTE : reversed_by
    PARTY ||--o{ PURCHASE_ORDER : ordered_from
    PURCHASE_ORDER ||--o| INVOICE : converts_to

    EMPLOYEE_CUSTODY ||--o{ OPERATING_EXPENSE : settles
    ACCOUNT ||--o{ OPERATING_EXPENSE : debits
    COST_CENTER ||--o{ OPERATING_EXPENSE : allocates

    EMPLOYEE ||--o{ PAYROLL_LINE : included_in
    PAYROLL_RUN ||--|{ PAYROLL_LINE : contains

    ACCOUNT ||--o{ BUDGET_LINE : planned_for
    COST_CENTER ||--o{ BUDGET_LINE : scoped_to
    RECURRING_SCHEDULE ||--o{ JOURNAL_ENTRY : generates

    ACCOUNT ||--o{ BANK_RECONCILIATION : reconciles
    PRODUCT ||--o{ INVOICE : stocked_in
    ASSET ||--o{ JOURNAL_ENTRY : depreciates_via
    VOUCHER }o--o| INVOICE : settles
```

---

## 3. Chart of Accounts (Core System Codes)

| Code | ID | Arabic Name | Nature | Usage |
|---|---|---|---|---|
| `1101` | `cash` | الصندوق الرئيسي | Debit | Main Cash Box |
| `1102` | `bank` | البنك الأهلي المصري / مصرف الراجحي / NBK | Debit | Primary Bank Account (localized per Country Pack) |
| `1103` | `bank2` | بنك مصر / البنك الأهلي السعودي (SNB) / KFH | Debit | Secondary Bank Account (GCC tenants) |
| `1105` | `custody` | عُهد موظفين ونثرية | Debit | Employee Petty Cash / Custody |
| `1106` | `advances` | سلف العاملين | Debit | Employee Salary Advances |
| `1201` | `ar` | عملاء تجاريون | Debit | Accounts Receivable |
| `1202` | `input` | ضريبة القيمة المضافة على المشتريات | Debit | Input VAT (14%) |
| `1301` | `inventory` | المخزون السلعي | Debit | Inventory Stock |
| `1401` | `assets` | الأصول الثابتة | Debit | Fixed Assets Cost |
| `1402` | `accum` | مجمع الإهلاك | Credit | Accumulated Depreciation (Contra) |
| `2101` | `ap` | موردون تجاريون | Credit | Accounts Payable |
| `2203` | `vat` | ضريبة القيمة المضافة على المبيعات | Credit | Output VAT (14%) |
| `2204` | `insurancePayable` | تأمينات اجتماعية مستحقة | Credit | Social Insurance Payable |
| `2205` | `payrollTax` | ضريبة كسب عمل مستحقة | Credit | Income Tax Payable |
| `2206` | `eosbProvision` | مخصص مكافأة نهاية الخدمة | Credit | GCC End-of-Service Benefits Provision |
| `3101` | `capital` | رأس المال المدفوع | Credit | Paid-in Capital |
| `3201` | `retained` | الأرباح المحتجزة | Credit | Retained Earnings (Year-End Close) |
| `4101` | `sales` | إيراد المبيعات | Credit | Sales Revenue |
| `4102` | `salesReturns` | مردودات المبيعات | Debit | Sales Returns (Contra Revenue) |
| `4201` | `other` | إيرادات أخرى | Credit | Other Income / Bank Interest |
| `4202` | `fxDiff` | فروق تقييم عملة | Credit | FX Gain / Loss Account |
| `5101` | `expense` | تكلفة البضاعة المباعة | Debit | COGS |
| `5201` | `salary` | الرواتب | Debit | Salaries & Allowances |
| `5202` | `rent` | الإيجار | Debit | Rent Expense |
| `5203` | `general` | مصروفات تشغيل | Debit | General Operating Expense |
| `5204` | `dep` | إهلاك الأصول | Debit | Depreciation Expense |
| `5205` | `bankFees` | عمولات ومصاريف بنكية | Debit | Bank Fees & Charges |
| `5206` | `utilities` | كهرباء ومرافق واتصالات | Debit | Utilities & Subscriptions |
| `5207` | `maintenance` | صيانة وتشغيل | Debit | Maintenance & Repairs |
| `5208` | `eosbExpense` | مصروف مكافأة نهاية الخدمة | Debit | Monthly EOSB Accrual Expense (GCC) |
| `5209` | `scrapLoss` | خسائر تالف ومخزون راكد | Debit | Damaged/Expired Inventory & Stocktake Shortage Loss |

---

## 4. Complete Double-Entry Posting Rules Matrix

All amounts stored in the General Ledger are strictly in base currency **`EGP`** (`DECIMAL(18,2)`), rounded half-up to 2 decimal places. Foreign-currency documents persist `currency`, `fx_rate`, and `original_amount` and convert to `EGP` at posting time.

| Operation | Debit Account(s) | Credit Account(s) | Extra Side Effects |
|---|---|---|---|
| **Sales Invoice** | `1201` AR (`total`) | `4101` Sales (`subtotal`), `2203` Output VAT (`14%`) | Cost Center tagged on `4101` |
| **Purchase Bill** | `1301` Inventory (`subtotal`), `1202` Input VAT (`14%`) | `2101` AP (`total`) | Increases `products.qty` |
| **Customer Collection (`قبض`)** | `1101`/`1102` Cash/Bank | `1201` AR | Increases `invoice.paid` |
| **Vendor Payment (`صرف`)** | `2101` AP | `1101`/`1102` Cash/Bank | Increases `invoice.paid` |
| **Internal Transfer (`تحويل`)** | Destination Cash/Bank | Source Cash/Bank | Balance check enforced |
| **Operating Expense** | `5xxx` Expense (`net`), `1202` Input VAT (if enabled) | `1101`/`1102`/`1105` | If `custody`, increments `custody.settled` |
| **Custody Issue / Top-Up** | `1105` Custody | `1101`/`1102` Cash/Bank | Validates `issued - settled <= limit` |
| **Custody Settlement** | `5xxx` Expense (+ optional `1202` VAT) | `1105` Custody | Synced to `expenses` table |
| **Employee Advance** | `1106` Advances | `1101`/`1102` Cash/Bank | Increments `employee.activeAdvance` |
| **Monthly Payroll Run** | `5201` Salaries (grouped by Cost Center = `totalGross`) | `2204` Insurance, `2205` Tax, `1106` Advances, `1102`/`1101` Net | Locks month run, reduces `activeAdvance` |
| **PO Approval / Convert** | On convert: same as Purchase Bill | On convert: same as Purchase Bill | Marks PO `تم التحويل` + links `BILL-*` |
| **Sales Credit Note (Return)** | `4102` Sales Returns (`subtotal`), `2203` Output VAT (`14%`) | `1201` AR (`total`) | Restores `products.qty` |
| **Purchase Debit Note (Return)** | `2101` AP (`total`) | `1301` Inventory (`subtotal`), `1202` Input VAT (`14%`) | Deducts `products.qty` |
| **Bank Fee / Interest** | Fee: `5205` / Interest: `1102` | Fee: `1102` / Interest: `4201` | Appears immediately in reconciliation |
| **Bank Reconciliation** | No GL entry (status snapshot) | — | Requires `abs(statement - cleared) < 0.01` |
| **FX Revaluation Gain** | `targetAccount` (asset↑ or liability↓) | `4202` FX Diff | Tagged `realized` or `unrealized` |
| **FX Revaluation Loss** | `4202` FX Diff | `targetAccount` (asset↓ or liability↑) | Tagged `realized` or `unrealized` |
| **Fixed Asset Depreciation** | `5204` Depreciation | `1402` Accum. Depreciation | Locks month in `depreciation[]` |
| **Recurring Schedule Run** | Scheduled Dr. or Sales Invoice | Scheduled Cr. or Sales Invoice | Advances `nextDate` by frequency |
| **Year-End Closing (`2026`)** | Zero all `4xxx` revenues + Net Loss to `3201` | Zero all `5xxx` expenses + Net Profit to `3201` | Creates `2027-01-01` opening entry & locks all 12 months of `2026` |

---

## 5. Egyptian Tax & Regulatory Compliance

- **VAT (14%):** Output VAT (`2203`) minus Input VAT (`1202`).
- **ETA E-Invoicing:** Invoices, Credit Notes, and Debit Notes embed `UUID` (`EG26...`), Seller Tax ID, Commercial Register (`س.ت`), and QR payload (`name|taxId|number|date|total|vat`).
- **WHT Form 41 (`نموذج 41`):** Quarterly report computing **1% supplies / 3% services** withholding tax against `purchase` bills with Vendor Tax IDs.
- **Period Locking:** Closed months reject any `POST`/`reverse` journal entry inside `YYYY-MM`.

---

## 6. RBAC Permissions Matrix

| Role | القيود (Journal) | الفواتير (Invoices) | التقارير (Reports) | المخزون (Inventory) | الإعدادات (Settings) |
|---|:---:|:---:|:---:|:---:|:---:|
| **مدير مالي (CFO)** | ✓ | ✓ | ✓ | ✓ | ✓ |
| **محاسب (Accountant)** | ✓ | ✓ | ✓ | — | — |
| **أمين مخزن (Storekeeper)** | — | — | — | ✓ | — |
| **مراجع (Auditor)** | — | — | ✓ | — | — |

---

## 7. Frontend Mock-to-Production Switch

In `src/environments/environment.ts`, toggle `enableDemoMode: false` (or disable individual keys under `mockModules`) once real REST endpoints are live. Every call in `OperationsApiService` targets `${apiUrl}/api/v1/...` with `Authorization` and `X-Tenant-Id` headers attached by interceptors.

---

## 8. Egyptian Market Competitor-Killer Modules (v3)

### 8.1 ETA E-Invoicing Hub (`/tax/eta-hub`)
- **USB e-Token Signer Check:** `POST /tax/eta/token` toggles/checks hardware signing certificate status before submission.
- **Submission Validation Rules:** Invoices with `total >= 50,000 EGP` require non-empty `partyTaxId`; items must map to `EGS-xxxx` or `GS1` codes with tax types `T1` (VAT 14%) or `T4` (WHT 1%/3%).
- **State Machine:** `بانتظار الإرسال` → `معتمدة` (receives `EG26...` UUID) or `مرفوضة` (stores `errorReason`, allows fix + resubmission); `معتمدة` → `ملغاة` within ETA cancellation window.

### 8.2 Egyptian Cheques & Endorsement State Machine (`/treasury`)
| Transition | Action | Debit Account | Credit Account | Side Effect |
|---|---|---|---|---|
| New Incoming | `receive` | `1203` أوراق قبض | `1201` العملاء | Added to portfolio |
| `في الحافظة` → `تحت التحصيل` | `deposit` | `1204` شيكات تحت التحصيل | `1203` أوراق قبض | Tracks deposit bank |
| `في الحافظة` → `مُظهّر` | `endorse` | `2101` الموردين | `1203` أوراق قبض | Settles vendor liability directly |
| `تحت التحصيل` → `مُحصّل` | `collect` | `1102` البنك | `1204` شيكات تحت التحصيل | Increases bank balance |
| `تحت التحصيل` → `مرتد` | `bounce` | `1201` العملاء | `1204` شيكات تحت التحصيل | Flags `party.riskFlag = true` |
| New Outgoing | `issue` | `2101` الموردين | `2102` أوراق دفع | Maturity 7-day alert |
| `صادر` → `مصروف من البنك` | `clear` | `2102` أوراق دفع | `1102` البنك | Checks sufficient balance |

### 8.3 AI CFO Copilot & OCR Scanner Contract (`/ai-assistant`)
- Recommended production OCR webhook: `POST /api/v1/ai/ocr-scan` accepting `multipart/form-data` (image/PDF), returning `{ vendorName, taxId, date, receiptRef, subtotal, vat, total, confidence, suggestedAccountId }`.
- Confirmed bills post directly via `POST /api/v1/expenses` or `POST /api/v1/purchases/bills`.

### 8.4 Multi-Warehouse Transfers, Stocktake & Quick POS (`/inventory`, `/pos`)
- **Transfers:** `POST /inventory/transfers` moves SKU quantity between warehouses and records a printable transfer voucher (`TRF-*`).
- **Stocktake Variance:** `POST /inventory/stocktake` calculates physical vs. system variance value and posts balanced gain (`Dr. 1301 / Cr. 4201`) or shortage (`Dr. 5101 / Cr. 1301`).
- **Quick POS:** `POST /pos/checkout` deducts inventory, posts `Dr. 1101 (cash) or 1102 (visa/wallet) / Cr. 4101 + Cr. 2203 (14% VAT)`, generates an 80mm QR thermal receipt, and queues a B2C `Receipt` in `etaSubmissions`.

---

## 9. GCC & Multi-Country Localization Architecture (`EG` / `SA` / `KW`)

Mizan Cloud runs a single multi-tenant codebase that dynamically adapts currency precision, tax rules, e-invoicing providers, payroll engines, and bilingual printing per tenant using a **Country Localization Pack**.

### 9.1 `tenant_localizations` Database Schema & Universal Precision Rule

All General Ledger debit/credit amounts are stored in **`DECIMAL(18, 4)`** (never `FLOAT` or `DECIMAL(18, 2)`), preserving exact 2-decimal precision for **EGP/SAR** and exact 3-decimal **Fils** precision for **KWD** (`0.001`) with zero rounding drift across countries.

```sql
CREATE TABLE tenant_localizations (
  tenant_id                 UUID PRIMARY KEY REFERENCES tenants(id),
  country_code              CHAR(2) NOT NULL CHECK (country_code IN ('EG','SA','KW')),
  currency_code             CHAR(3) NOT NULL CHECK (currency_code IN ('EGP','SAR','KWD')),
  currency_symbol_ar        VARCHAR(8) NOT NULL,   -- 'ج.م' | 'ر.س' | 'د.ك'
  currency_symbol_en        VARCHAR(8) NOT NULL,   -- 'EGP' | 'SAR' | 'KWD'
  currency_decimals         SMALLINT NOT NULL CHECK (currency_decimals IN (2, 3)),
  default_vat_rate          NUMERIC(5,2) NOT NULL, -- 14.00 | 15.00 | 0.00
  wht_enabled               BOOLEAN NOT NULL DEFAULT false,
  zakat_enabled             BOOLEAN NOT NULL DEFAULT false,
  e_invoicing_provider      VARCHAR(16) NOT NULL CHECK (e_invoicing_provider IN ('ETA','ZATCA','NONE')),
  payroll_pack              VARCHAR(24) NOT NULL CHECK (payroll_pack IN ('EG_TAX_INSURANCE','SA_GOSI_EOSB','KW_PIFSS_EOSB')),
  bilingual_invoice_default BOOLEAN NOT NULL DEFAULT false,
  gcc_vat_ready             BOOLEAN NOT NULL DEFAULT false,
  tax_id_label_ar           VARCHAR(64) NOT NULL,
  tax_id_label_en           VARCHAR(64) NOT NULL
);
```

### 9.2 Backend Strategy Pattern Interfaces

Inject the tenant's resolved strategies via DI container scoped to `X-Tenant-Id`:

```ts
export interface IEInvoicingProvider {
  readonly code: 'ETA' | 'ZATCA' | 'NONE';
  validateDocument(doc: InvoiceDto): ValidationResult;
  signAndSubmit(doc: InvoiceDto, credentials: TenantSignerCreds): Promise<SubmissionResult>;
  generateQrPayload(doc: InvoiceDto, tenant: TenantDto): string;
  exportPayload(doc: InvoiceDto, tenant: TenantDto): { mimeType: string; content: string };
}
// Implementations: EgyptEtaProvider, SaudiZatcaPhase2Provider, NoOpProvider

export interface ITaxCalculationStrategy {
  calculateLineTax(subtotal: number, rate: number, decimals: 2 | 3): number;
  buildReturnSummary(tenantId: string, from: string, to: string): Promise<TaxReturnDto>;
}
// Implementations: EgyptVatWhtStrategy, SaudiVatZakatStrategy, KuwaitZeroVatReadyStrategy

export interface IPayrollCountryEngine {
  readonly pack: 'EG_TAX_INSURANCE' | 'SA_GOSI_EOSB' | 'KW_PIFSS_EOSB';
  computeEmployeeDeductions(emp: EmployeeDto, decimals: 2 | 3): PayrollCalcResult;
  computeMonthlyEosb(emp: EmployeeDto, decimals: 2 | 3): number;
  exportWpsFile(run: PayrollRunDto): Buffer;
}
// Implementations: EgyptPayrollEngine, SaudiGosiEosbEngine, KuwaitPifssEosbEngine
```

### 9.3 ZATCA Phase 2 (Fatoora) Implementation Notes (`SA`)
- **Validation (`BR-KSA-37`):** Standard B2B invoices require a valid 15-digit Saudi VAT number matching `^3\d{13}3$`.
- **Clearance vs. Reporting:**
  - `B2B_CLEARANCE` (Standard Tax Invoice, subtype `0100000`): synchronous real-time API call to ZATCA before issuing PDF/XML to the buyer.
  - `B2C_REPORTING` (Simplified Tax Invoice, subtype `0200000`): submitted asynchronously within 24 hours.
- **UBL 2.1 XML & CSID Cryptographic Stamp:** Sign canonicalized invoice XML hash (SHA-256) with tenant ECDSA `secp256k1` **CSID** certificate, attach signature in `ext:UBLExtensions`, and chain `PIH` (Previous Invoice Hash).
- **TLV Base64 QR Payload:** Encode Tags 1–5 (Seller Name, VAT Number, ISO-8601 Timestamp, Total incl. VAT, VAT Total) as UTF-8 binary `[tag, byteLen, ...utf8Bytes]` converted to Base64. In Phase 2 production, append Tags 6–9 (XML Invoice Hash, ECDSA Signature, Public Key, CSID Stamp).
- **Saudi PDPL Hosting & Data Residency:** All PII, payroll records, and tax invoices belonging to `SA` tenants **must** be hosted in-country (e.g., Google Cloud `me-central2` Riyadh region or regional PostgreSQL shard) to comply with the Saudi Personal Data Protection Law (PDPL) and NCA ECC cybersecurity controls.

### 9.4 Kuwait Localization & Future GCC VAT Readiness (`KW`)
- Currency: `KWD` (`د.ك`) with **`currency_decimals = 3`** (Fils precision).
- Default VAT: **`0%`** — invoices omit VAT journal lines when `vat === 0` and print as `فاتورة تجارية / COMMERCIAL INVOICE`.
- `gcc_vat_ready` toggle prepares the tenant for future 5% GCC Unified VAT Framework adoption with zero schema migrations.
- **PIFSS & EOSB:** `0%` personal income tax, Kuwaiti national PIFSS deduction (`10.5%`), monthly EOSB accrual (`Dr. 5208 / Cr. 2206`) posted via `POST /api/v1/payroll/eosb-accrual`.

---

## 10. Enterprise Multi-Warehouse & Inventory ERP Architecture

### 10.1 Relational Schema (11 Core Tables)
Every table is scoped by `tenant_id` (enforced via PostgreSQL RLS / SQL Server Row-Level Security). Monetary amounts use `DECIMAL(18,4)` universally to support 2-decimal (`EGP`, `SAR`) and 3-decimal (`KWD`) tenants with zero rounding drift.

1. **`warehouses`**: `(id, tenant_id, code, name, type ['main'|'branch'|'van'|'scrap'], cost_center_id, keeper_name, is_sellable, active)`
   - **Rule:** `is_sellable = (type <> 'scrap')`. Scrap warehouse stock is **excluded** from POS, Sales availability checks, and total sellable inventory KPIs.
2. **`products`**: `(sku, tenant_id, name, category, barcode, base_uom, tracking_mode ['none'|'batch'|'serial'], weighted_avg_cost, sale_price, min_stock, max_stock, reserved_qty, is_bundle, eta_code, tax_type)`
3. **`product_uoms`**: `(id, tenant_id, product_sku, uom_name, conversion_factor, sale_price_override, barcode)` — Multi-UOM conversions (e.g., `1 كرتونة = 24 قطعة`).
4. **`product_bundles`**: `(id, tenant_id, bundle_sku, component_sku, component_qty)` — Bill of Materials / Kits; selling 1 bundle recursively deducts its component SKUs.
5. **`stock_balances`**: `(tenant_id, product_sku, warehouse_id, qty, reserved_qty, row_version ROWVERSION)` — Primary per-warehouse balance with `CHECK (qty >= 0)` constraint.
6. **`stock_batches`**: `(id, tenant_id, product_sku, warehouse_id, batch_no, expiry_date, qty, unit_cost)` — FEFO lot tracking (`ORDER BY expiry_date ASC`).
7. **`stock_serials`**: `(id, tenant_id, serial_no, product_sku, warehouse_id, status ['in_stock'|'sold'|'returned'|'scrapped'], invoice_number, customer_name, warranty_expiry)` — Unique `(tenant_id, serial_no)`.
8. **`stock_movements`**: `(id, tenant_id, move_date, ref_no, product_sku, warehouse_id, type ['OPENING'|'GRN'|'PURCHASE'|'SALE'|'ISSUE'|'TRANSFER_OUT'|'TRANSFER_IN'|'RETURN_IN'|'RETURN_OUT'|'SCRAP'|'ADJUST_IN'|'ADJUST_OUT'], qty_in, qty_out, balance_after, unit_cost, total_value, batch_no, uom, notes)` — Append-only audit ledger backing the **Item Movement Card**.
9. **`warehouse_transfers`**: `(id, tenant_id, number, transfer_date, product_sku, from_warehouse_id, to_warehouse_id, qty, unit_cost, status ['in_transit'|'received'], received_at, notes)` — Supports 2-step In-Transit custody transfer.
10. **`stocktakes`**: `(id, tenant_id, number, warehouse_id, counted_at, status ['draft'|'posted'], surplus_value, shortage_value, net_variance, journal_id)` + `stocktake_lines(stocktake_id, product_sku, system_qty, actual_qty, unit_cost, diff_value)`.
11. **`scrap_writeoffs`**: `(id, tenant_id, number, writeoff_date, product_sku, source_warehouse_id, qty, unit_cost, total_cost, action ['move_to_scrap'|'write_off'], batch_no, reason, journal_id)`.

### 10.2 Costing Formulas (Weighted Average & FIFO Simulation)
- **Weighted Average Cost (WAC — Default GL Costing):**
  $$WAC_{new} = \frac{(Q_{old} \times WAC_{old}) + (Q_{added,base} \times C_{unit,base})}{Q_{old} + Q_{added,base}}$$
  where $Q_{added,base} = Q_{uom} \times \text{conversion\_factor}$ and $C_{unit,base} = C_{uom} / \text{conversion\_factor}$.
- **FIFO Layer Simulation:** Every inbound receipt (`OPENING`, `GRN`, `PURCHASE`) appends a layer `(date, qty, unit_cost, ref)`. Outbound movements consume oldest layers first to compute simulated FIFO valuation and item/invoice profitability margins without mutating the WAC-posted GL.

### 10.3 SQL Server Concurrency & Negative-Stock Prevention
- Wrap every stock-mutating transaction (`SALE`, `ISSUE`, `TRANSFER_OUT`, `SCRAP`, `ADJUST_OUT`) in `SERIALIZABLE` or `READ COMMITTED` with row-level update locks:
  ```sql
  SELECT qty FROM stock_balances WITH (UPDLOCK, ROWLOCK)
  WHERE tenant_id = @tenantId AND product_sku = @sku AND warehouse_id = @whId;
  ```
- Sort lock acquisition order by `(product_sku, warehouse_id)` to prevent deadlocks on multi-line invoices and bundle explosions.
- Enforce `CHECK (qty >= 0)` on `stock_balances` and optimistic concurrency via `ROWVERSION` when confirming In-Transit transfer receipts (`WHERE id = @id AND status = 'in_transit'`).

### 10.4 Inventory ERP Double-Entry Journal Matrix
| Inventory Operation | Debit Account(s) | Credit Account(s) | Side Effects |
|---|---|---|---|
| **Sales Invoice / POS Receipt** | `1201`/`1101`/`1102` + **`5101` COGS** | `4101` Sales (+ `2203` VAT if > 0) + **`1301` Inventory** | Deducts UOM-converted qty / bundle components, FEFO batches, marks serials `sold` |
| **Sales Credit Note (Return)** | `4102` Sales Returns (+ `2203` VAT) + **`1301` Inventory** | `1201` AR + **`5101` COGS** | Restores qty to source warehouse, marks serials `returned` |
| **GRN (Goods Receipt Note)** | `1301` Inventory (Center tagged) | `2101` AP (or `4201` Adjustment) | Recalculates WAC, pushes FIFO layer, creates batch/serials, links & closes PO |
| **Stock Issue Voucher** | `5203` Operating Expense (Center tagged) | `1301` Inventory | Validates warehouse stock, depletes FEFO batch |
| **Scrap / Damage (`move_to_scrap` or `write_off`)** | **`5209` Scrap & Obsolescence Loss** | `1301` Inventory | Moves to `wh-scrap` (or removes permanently), reduces expired batch |
| **Stocktake Reconciliation** | Shortage: **`5209` Scrap Loss** / Net Surplus: `1301` Inventory | Surplus: `4201` Other Income / Net Shortage: `1301` Inventory | Logs `ADJUST_IN` / `ADJUST_OUT` per SKU |
| **Inter-Warehouse Transfer** | No GL entry (internal custody move) | — | Optional 2-step `in_transit` → `received` confirmation |
