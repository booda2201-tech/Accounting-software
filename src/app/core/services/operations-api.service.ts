import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CurrencyCode,
  CustomerSubscription,
  Employee,
  LineItem,
  OrderMode,
  PosReceipt,
  PosShift,
  WarehouseTransfer,
  WorkOrder,
  WorkOrderStatus,
} from '../models/accounting.models';

interface ApiResult<T> {
  ok: boolean;
  data: T;
}

@Injectable({ providedIn: 'root' })
export class OperationsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/api/v1`;

  private async post<T = boolean>(endpoint: string, payload: unknown): Promise<T> {
    const res = await firstValueFrom(this.http.post<ApiResult<T>>(`${this.base}/${endpoint}`, payload));
    return res.data;
  }

  // Expenses
  recordExpense(payload: {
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
    return this.post('expenses', payload);
  }
  approveExpense(id: string) {
    return this.post(`expenses/${id}/approve`, {});
  }

  // Custody
  createCustody(payload: {
    employeeName: string;
    title: string;
    limit: number;
    initialAmount: number;
    source: 'cash' | 'bank';
  }) {
    return this.post('treasury/custody', payload);
  }
  issueCustody(payload: { custodyId: string; amount: number; source: 'cash' | 'bank'; notes: string }) {
    return this.post('treasury/custody/issue', payload);
  }
  settleCustody(payload: {
    custodyId: string;
    accountId: string;
    center: string;
    amount: number;
    vatIncluded: boolean;
    receiptRef: string;
    notes: string;
  }) {
    return this.post('treasury/custody/settle', payload);
  }

  // Payroll
  addEmployee(payload: Omit<Employee, 'id' | 'code' | 'activeAdvance' | 'active'>) {
    return this.post('payroll/employees', payload);
  }
  issueAdvance(payload: {
    employeeId: string;
    amount: number;
    monthlyDeduction: number;
    source: 'cash' | 'bank';
    notes: string;
  }) {
    return this.post('payroll/advances', payload);
  }
  postPayrollRun(payload: { month: string; monthLabel: string; paymentAccount: 'bank' | 'bank2' | 'cash' }) {
    return this.post('payroll/runs', payload);
  }
  postEosbAccrual(payload: { month: string; monthLabel: string }) {
    return this.post('payroll/eosb-accrual', payload);
  }

  // Purchase Orders
  createPurchaseOrder(payload: {
    partyId: string;
    center: string;
    expectedDate: string;
    items: LineItem[];
    notes: string;
  }) {
    return this.post('purchases/orders', payload);
  }
  approvePurchaseOrder(id: string) {
    return this.post(`purchases/orders/${id}/approve`, {});
  }
  convertPurchaseOrder(id: string) {
    return this.post(`purchases/orders/${id}/convert`, {});
  }

  // Credit / Debit Notes
  issueReturnNote(kind: 'credit' | 'debit', payload: { invoiceId: string; items: LineItem[]; reason: string }) {
    return this.post(kind === 'credit' ? 'sales/credit-notes' : 'purchases/debit-notes', payload);
  }

  // Bank Reconciliation
  recordBankAdjustment(payload: {
    bankAccountId: string;
    kind: 'fee' | 'interest';
    amount: number;
    description: string;
  }) {
    return this.post('treasury/reconciliation/adjustment', payload);
  }
  approveReconciliation(payload: {
    bankAccountId: string;
    statementDate: string;
    statementBalance: number;
    bookBalance: number;
    clearedIds: string[];
  }) {
    return this.post('treasury/reconciliation', payload);
  }

  // Currencies & FX
  updateCurrencyRate(code: CurrencyCode, rate: number) {
    return firstValueFrom(this.http.put<ApiResult<boolean>>(`${this.base}/settings/currencies`, { code, rate })).then((r) => r.data);
  }
  postFxRevaluation(payload: {
    code: CurrencyCode;
    foreignBalance: number;
    oldRate: number;
    newRate: number;
    targetAccountId: string;
    kind: 'unrealized' | 'realized';
    notes: string;
  }) {
    return this.post('settings/currencies/revalue', payload);
  }

  // Budgets
  saveBudget(payload: {
    accountId: string;
    center: string;
    period: 'شهري' | 'سنوي';
    budgetAmount: number;
    notes: string;
  }) {
    return this.post('accounting/budgets', payload);
  }
  deleteBudget(id: string) {
    return firstValueFrom(this.http.delete<ApiResult<boolean>>(`${this.base}/accounting/budgets/${id}`)).then((r) => r.data);
  }

  // Recurring
  createRecurring(payload: {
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
    return this.post('accounting/recurring', payload);
  }
  toggleRecurring(id: string) {
    return this.post(`accounting/recurring/${id}/toggle`, {});
  }
  runRecurringNow(id: string) {
    return this.post(`accounting/recurring/${id}/run`, {});
  }

  // Year-End Closing
  executeYearEndClose(year = 2026) {
    return this.post('accounting/year-end-closing', { year });
  }

  // ETA / ZATCA E-Invoicing & Kuwait GCC Readiness
  toggleEtaToken() {
    return this.post<boolean>('tax/eta/token', {});
  }
  toggleGccVatReadiness() {
    return this.post<boolean>('tax/gcc-vat-readiness', {});
  }
  submitToEta(id: string, taxId?: string) {
    return this.post(`tax/eta/${id}/submit`, { taxId });
  }
  submitToZatca(id: string, taxId?: string) {
    return this.post(`tax/zatca/${id}/submit`, { taxId });
  }
  cancelEtaDoc(id: string) {
    return this.post(`tax/eta/${id}/cancel`, {});
  }
  updateProductEtaCode(sku: string, etaCode: string, taxType: 'T1' | 'T4') {
    return firstValueFrom(
      this.http.put<ApiResult<boolean>>(`${this.base}/tax/eta/mapping`, { sku, etaCode, taxType }),
    ).then((r) => r.data);
  }

  // Egyptian Cheques & Endorsement
  receiveCheque(payload: { number: string; bankName: string; partyId: string; due: string; amount: number }) {
    return this.post('treasury/cheques/receive', payload);
  }
  issueOutgoingCheque(payload: { number: string; bankName: string; partyId: string; due: string; amount: number }) {
    return this.post('treasury/cheques/issue', payload);
  }
  depositCheque(id: string, bankId = 'bank') {
    return this.post('treasury/cheques/deposit', { id, bankId });
  }
  endorseCheque(id: string, vendorId: string) {
    return this.post('treasury/cheques/endorse', { id, vendorId });
  }
  collectCheque(id: string) {
    return this.post('treasury/cheques/collect', { id });
  }
  bounceCheque(id: string) {
    return this.post('treasury/cheques/bounce', { id });
  }
  clearOutgoingCheque(id: string) {
    return this.post('treasury/cheques/clear', { id });
  }

  // Inventory Ops
  transferStock(payload: { sku: string; toWarehouse: string; qty: number; notes: string }) {
    return this.post<WarehouseTransfer | false>('inventory/transfers', payload);
  }
  postStocktake(adjustments: { sku: string; actualQty: number }[]) {
    return this.post('inventory/stocktake', { adjustments });
  }

  // POS Checkout & Shifts
  checkoutPos(payload: {
    items: LineItem[];
    discount: number;
    paymentMethod: 'كاش' | 'فيزا' | 'محفظة إلكترونية';
    warehouseId?: string;
    orderMode?: OrderMode;
    tableNumber?: string;
    deliveryFee?: number;
    deliveryChannel?: string;
  }) {
    return this.post<PosReceipt | null>('pos/checkout', payload);
  }
  openPosShift(payload: { cashier: string; openingFloat: number; warehouseId: string }) {
    return this.post<PosShift | false>('pos/shifts/open', payload);
  }
  closePosShift(payload: { actualCash: number; notes?: string }) {
    return this.post<PosShift | false>('pos/shifts/close', payload);
  }

  // Service Desk: Work Orders & Subscriptions
  createWorkOrder(payload: {
    partyId: string;
    assetRef: string;
    technician: string;
    center: string;
    items: LineItem[];
    notes?: string;
  }) {
    return this.post<WorkOrder | false>('service-desk/work-orders', payload);
  }
  updateWorkOrderStatus(id: string, status: WorkOrderStatus) {
    return this.post<boolean>(`service-desk/work-orders/${encodeURIComponent(id)}/status`, { status });
  }
  invoiceWorkOrder(id: string) {
    return this.post<boolean>(`service-desk/work-orders/${encodeURIComponent(id)}/invoice`, {});
  }
  createSubscription(payload: {
    partyId: string;
    packageName: string;
    price: number;
    totalVisits: number;
    durationDays: number;
    deferred: boolean;
    paymentAccount: 'cash' | 'bank' | 'ar';
  }) {
    return this.post<CustomerSubscription | false>('service-desk/subscriptions', payload);
  }
  consumeSubscriptionVisit(id: string, note?: string) {
    return this.post<boolean>(`service-desk/subscriptions/${encodeURIComponent(id)}/visit`, { note });
  }
  renewSubscription(id: string) {
    return this.post<boolean>(`service-desk/subscriptions/${encodeURIComponent(id)}/renew`, {});
  }
}
