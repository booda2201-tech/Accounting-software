import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AccountingEngineService } from '../services/accounting-engine.service';
import { TenantService } from '../services/tenant.service';

export const mockBackendInterceptor: HttpInterceptorFn = (req, next) => {
  if (!environment.enableDemoMode || !req.url.includes('/api/v1/')) {
    return next(req);
  }
  const t = inject(TenantService);
  const engine = inject(AccountingEngineService);
  const path = req.url.split('/api/v1/')[1]?.split('?')[0] ?? '';
  const body = (req.body ?? {}) as Record<string, any>;
  const ok = (data: unknown) => of(new HttpResponse({ status: 200, body: { ok: true, data } }));

  const mods = environment.mockModules;

  // Expenses
  if (mods.expenses && path === 'expenses') {
    if (req.method === 'GET') return ok(t.book().expenses);
    if (req.method === 'POST') return ok(engine.recordExpense(body as any));
  }
  if (mods.expenses && path.startsWith('expenses/') && path.endsWith('/approve') && req.method === 'POST') {
    return ok(engine.approveExpense(path.split('/')[1]));
  }

  // Custody
  if (mods.custody && path === 'treasury/custody') {
    if (req.method === 'GET') return ok(t.book().custodies);
    if (req.method === 'POST')
      return ok(engine.createCustody(body['employeeName'], body['title'], body['limit'], body['initialAmount'], body['source']));
  }
  if (mods.custody && path === 'treasury/custody/issue' && req.method === 'POST') {
    return ok(engine.issueCustody(body['custodyId'], body['amount'], body['source'], body['notes']));
  }
  if (mods.custody && path === 'treasury/custody/settle' && req.method === 'POST') {
    return ok(
      engine.settleCustody(
        body['custodyId'],
        body['accountId'],
        body['center'],
        body['amount'],
        body['vatIncluded'],
        body['receiptRef'],
        body['notes'],
      ),
    );
  }

  // Payroll
  if (mods.payroll && path === 'payroll/employees') {
    if (req.method === 'GET') return ok(t.book().employees);
    if (req.method === 'POST') return ok(engine.addEmployee(body as any));
  }
  if (mods.payroll && path === 'payroll/advances' && req.method === 'POST') {
    return ok(
      engine.issueAdvance(body['employeeId'], body['amount'], body['monthlyDeduction'], body['source'], body['notes']),
    );
  }
  if (mods.payroll && path === 'payroll/runs') {
    if (req.method === 'GET') return ok(t.book().payrollRuns);
    if (req.method === 'POST')
      return ok(engine.postPayrollRun(body['month'], body['monthLabel'], body['paymentAccount']));
  }
  if (mods.payroll && path === 'payroll/eosb-accrual' && req.method === 'POST') {
    return ok(engine.postEosbAccrual(body['month'], body['monthLabel']));
  }

  // Purchase Orders
  if (mods.purchaseOrders && path === 'purchases/orders') {
    if (req.method === 'GET') return ok(t.book().purchaseOrders);
    if (req.method === 'POST')
      return ok(engine.createPurchaseOrder(body['partyId'], body['center'], body['expectedDate'], body['items'], body['notes']));
  }
  if (mods.purchaseOrders && path.startsWith('purchases/orders/') && path.endsWith('/approve') && req.method === 'POST') {
    return ok(engine.approvePurchaseOrder(path.split('/')[2]));
  }
  if (mods.purchaseOrders && path.startsWith('purchases/orders/') && path.endsWith('/convert') && req.method === 'POST') {
    return ok(engine.convertPurchaseOrder(path.split('/')[2]));
  }

  // Credit & Debit Notes
  if (mods.creditNotes && path === 'sales/credit-notes') {
    if (req.method === 'GET') return ok(t.book().returnNotes.filter((n) => n.kind === 'credit'));
    if (req.method === 'POST')
      return ok(engine.issueReturnNote('credit', body['invoiceId'], body['items'], body['reason']));
  }
  if (mods.debitNotes && path === 'purchases/debit-notes') {
    if (req.method === 'GET') return ok(t.book().returnNotes.filter((n) => n.kind === 'debit'));
    if (req.method === 'POST')
      return ok(engine.issueReturnNote('debit', body['invoiceId'], body['items'], body['reason']));
  }

  // Bank Reconciliation
  if (mods.reconciliation && path === 'treasury/reconciliation') {
    if (req.method === 'GET') return ok(t.book().reconciliations);
    if (req.method === 'POST')
      return ok(
        engine.approveReconciliation(
          body['bankAccountId'],
          body['statementDate'],
          body['statementBalance'],
          body['bookBalance'],
          body['clearedIds'],
        ),
      );
  }
  if (mods.reconciliation && path === 'treasury/reconciliation/adjustment' && req.method === 'POST') {
    return ok(engine.recordBankAdjustment(body['bankAccountId'], body['kind'], body['amount'], body['description']));
  }

  // Currencies & FX Revaluation
  if (mods.currencies && path === 'settings/currencies') {
    if (req.method === 'GET') return ok(t.book().currencies);
    if (req.method === 'PUT') return ok(engine.updateCurrencyRate(body['code'], body['rate']));
  }
  if (mods.currencies && path === 'settings/currencies/revalue' && req.method === 'POST') {
    return ok(engine.postFxRevaluation(body as any));
  }

  // Budgets
  if (mods.budgets && path === 'accounting/budgets') {
    if (req.method === 'GET') return ok(t.book().budgets);
    if (req.method === 'POST') return ok(engine.saveBudget(body as any));
  }
  if (mods.budgets && path.startsWith('accounting/budgets/') && req.method === 'DELETE') {
    return ok(engine.deleteBudget(path.split('/')[2]));
  }

  // Recurring Schedules
  if (mods.recurring && path === 'accounting/recurring') {
    if (req.method === 'GET') return ok(t.book().recurring);
    if (req.method === 'POST') return ok(engine.createRecurring(body as any));
  }
  if (mods.recurring && path.startsWith('accounting/recurring/') && path.endsWith('/toggle') && req.method === 'POST') {
    return ok(engine.toggleRecurring(path.split('/')[2]));
  }
  if (mods.recurring && path.startsWith('accounting/recurring/') && path.endsWith('/run') && req.method === 'POST') {
    return ok(engine.runRecurringNow(path.split('/')[2]));
  }

  // Year-End Closing
  if (mods.yearEndClosing && path === 'accounting/year-end-closing') {
    if (req.method === 'GET') return ok(engine.previewYearEndClose(2026));
    if (req.method === 'POST') return ok(engine.executeYearEndClose(body['year'] || 2026));
  }

  // ETA / ZATCA E-Invoicing Hub & Kuwait GCC Readiness
  if (mods.eta && path === 'tax/eta') {
    if (req.method === 'GET') return ok(t.book().etaSubmissions);
  }
  if (mods.eta && path === 'tax/eta/token' && req.method === 'POST') {
    return ok(engine.toggleEtaToken());
  }
  if (mods.eta && path === 'tax/gcc-vat-readiness' && req.method === 'POST') {
    return ok(engine.toggleGccVatReadiness());
  }
  if (mods.eta && (path.startsWith('tax/eta/') || path.startsWith('tax/zatca/')) && path.endsWith('/submit') && req.method === 'POST') {
    return ok(engine.submitToEta(path.split('/')[2], body['taxId']));
  }
  if (mods.eta && path.startsWith('tax/eta/') && path.endsWith('/cancel') && req.method === 'POST') {
    return ok(engine.cancelEtaDoc(path.split('/')[2]));
  }
  if (mods.eta && path === 'tax/eta/mapping' && req.method === 'PUT') {
    return ok(engine.updateProductEtaCode(body['sku'], body['etaCode'], body['taxType']));
  }

  // Egyptian Cheques & Endorsement
  if (mods.cheques && path === 'treasury/cheques/receive' && req.method === 'POST') {
    return ok(engine.receiveCheque(body as any));
  }
  if (mods.cheques && path === 'treasury/cheques/issue' && req.method === 'POST') {
    return ok(engine.issueOutgoingCheque(body as any));
  }
  if (mods.cheques && path === 'treasury/cheques/deposit' && req.method === 'POST') {
    return ok(engine.depositCheque(body['id'], body['bankId']));
  }
  if (mods.cheques && path === 'treasury/cheques/endorse' && req.method === 'POST') {
    return ok(engine.endorseCheque(body['id'], body['vendorId']));
  }
  if (mods.cheques && path === 'treasury/cheques/collect' && req.method === 'POST') {
    return ok(engine.collectCheque(body['id']));
  }
  if (mods.cheques && path === 'treasury/cheques/bounce' && req.method === 'POST') {
    return ok(engine.bounceCheque(body['id']));
  }
  if (mods.cheques && path === 'treasury/cheques/clear' && req.method === 'POST') {
    return ok(engine.clearOutgoingCheque(body['id']));
  }

  // Inventory ERP Operations
  if (mods.inventoryErp && path === 'inventory/products' && req.method === 'POST') {
    return ok(engine.saveProduct(body as any));
  }
  if (mods.inventoryErp && path === 'inventory/warehouses' && req.method === 'POST') {
    return ok(engine.addWarehouse(body as any));
  }
  if (mods.inventoryErp && path === 'inventory/grn' && req.method === 'POST') {
    return ok(engine.receiveGrn(body as any));
  }
  if (mods.inventoryErp && path === 'inventory/issue' && req.method === 'POST') {
    return ok(engine.issueStockVoucher(body as any));
  }
  if ((mods.inventoryOps || mods.inventoryErp) && path === 'inventory/transfers' && req.method === 'POST') {
    return ok(
      engine.transferStock(body['sku'], body['toWarehouse'] ?? body['toWarehouseId'], body['qty'], body['notes'], {
        fromWarehouseId: body['fromWarehouseId'],
        toWarehouseId: body['toWarehouseId'],
        inTransit: body['inTransit'],
      }),
    );
  }
  if (mods.inventoryErp && path.startsWith('inventory/transfers/') && path.endsWith('/receive') && req.method === 'POST') {
    return ok(engine.confirmTransferReceipt(decodeURIComponent(path.split('/')[2])));
  }
  if (mods.inventoryErp && path === 'inventory/scrap' && req.method === 'POST') {
    return ok(engine.recordScrap(body as any));
  }
  if ((mods.inventoryOps || mods.inventoryErp) && path === 'inventory/stocktake' && req.method === 'POST') {
    return ok(engine.postStocktake(body['adjustments'] ?? [], body['warehouseId'] ?? 'ALL'));
  }
  if (mods.inventoryErp && path === 'inventory/reorder-po' && req.method === 'POST') {
    return ok(engine.autoCreateReorderPo(body['skus']));
  }

  // POS Checkout & Shifts
  if (mods.pos && path === 'pos/checkout' && req.method === 'POST') {
    return ok(
      engine.checkoutPos(body['items'] ?? [], body['discount'] ?? 0, body['paymentMethod'], body['warehouseId'], {
        orderMode: body['orderMode'],
        tableNumber: body['tableNumber'],
        deliveryFee: body['deliveryFee'],
        deliveryChannel: body['deliveryChannel'],
      }),
    );
  }
  if (mods.shifts && path === 'pos/shifts' && req.method === 'GET') {
    return ok(t.book().posShifts);
  }
  if (mods.shifts && path === 'pos/shifts/open' && req.method === 'POST') {
    return ok(engine.openPosShift(body['cashier'], body['openingFloat'], body['warehouseId']));
  }
  if (mods.shifts && path === 'pos/shifts/close' && req.method === 'POST') {
    return ok(engine.closePosShift(body['actualCash'], body['notes']));
  }

  // Service Desk: Work Orders & Subscriptions
  if (mods.serviceDesk && path === 'service-desk/work-orders') {
    if (req.method === 'GET') return ok(t.book().workOrders);
    if (req.method === 'POST') return ok(engine.createWorkOrder(body as any));
  }
  if (mods.serviceDesk && path.startsWith('service-desk/work-orders/') && path.endsWith('/status') && req.method === 'POST') {
    return ok(engine.updateWorkOrderStatus(decodeURIComponent(path.split('/')[2]), body['status']));
  }
  if (mods.serviceDesk && path.startsWith('service-desk/work-orders/') && path.endsWith('/invoice') && req.method === 'POST') {
    return ok(engine.invoiceWorkOrder(decodeURIComponent(path.split('/')[2])));
  }
  if (mods.serviceDesk && path === 'service-desk/subscriptions') {
    if (req.method === 'GET') return ok(t.book().subscriptions);
    if (req.method === 'POST') return ok(engine.createSubscription(body as any));
  }
  if (mods.serviceDesk && path.startsWith('service-desk/subscriptions/') && path.endsWith('/visit') && req.method === 'POST') {
    return ok(engine.consumeSubscriptionVisit(decodeURIComponent(path.split('/')[2]), body['note']));
  }
  if (mods.serviceDesk && path.startsWith('service-desk/subscriptions/') && path.endsWith('/renew') && req.method === 'POST') {
    return ok(engine.renewSubscription(decodeURIComponent(path.split('/')[2])));
  }

  return next(req);
};
