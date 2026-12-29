import { Component, computed, inject } from '@angular/core';
import { LucideCheckCircle2, LucideEye, LucidePlus } from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { OperationsApiService } from '../../core/services/operations-api.service';
import { EmployeeCustody, OperatingExpense } from '../../core/models/accounting.models';
import { round } from '../../core/services/ledger';

@Component({
  standalone: true,
  imports: [...ui, LucideCheckCircle2, LucideEye, LucidePlus],
  templateUrl: './expenses.html',
})
export class Expenses extends Workspace {
  private readonly api = inject(OperationsApiService);

  // ---- Shared Options ----
  readonly expenseAccounts = computed(() =>
    this.t
      .accounts()
      .filter((a) => a.code.startsWith('5'))
      .map((a) => ({ id: a.id, code: a.code, name: a.name })),
  );
  readonly paymentSources = computed(() => [
    { id: 'cash', name: 'الصندوق الرئيسي (خزينة)' },
    { id: 'bank', name: this.primaryBankName() },
    { id: 'custody', name: 'عُهدة موظف' },
  ]);
  readonly cashBankSources = computed(() => [
    { id: 'cash', name: 'الصندوق الرئيسي (خزينة)' },
    { id: 'bank', name: this.primaryBankName() },
  ]);
  readonly custodyOptions = computed(() =>
    this.book().custodies.map((c) => ({
      id: c.id,
      code: c.id,
      name: c.employeeName,
      hint: 'المتبقي ' + this.money(round(c.issued - c.settled)),
    })),
  );
  readonly filters = ['الكل', 'معتمد', 'بانتظار الاعتماد', 'عُهد'];

  // ---- Expenses KPIs & View ----
  readonly monthExpenses = computed(() =>
    this.book().expenses.filter((e) => e.date.startsWith(this.t.periodId())),
  );
  readonly totalMonth = computed(() => this.sum(this.monthExpenses().map((e) => e.total)));
  readonly pendingCount = computed(
    () => this.book().expenses.filter((e) => e.status === 'بانتظار الاعتماد').length,
  );
  readonly pendingTotal = computed(() =>
    this.sum(
      this.book()
        .expenses.filter((e) => e.status === 'بانتظار الاعتماد')
        .map((e) => e.total),
    ),
  );
  readonly deductibleVat = computed(() => this.sum(this.book().expenses.map((e) => e.vat)));
  readonly custodyExpenses = computed(() =>
    this.sum(
      this.book()
        .expenses.filter((e) => e.paymentSource === 'custody')
        .map((e) => e.total),
    ),
  );
  readonly visibleExpenses = computed(() =>
    this.book().expenses.filter((e) => {
      const f = this.filter();
      if (f === 'عُهد' && e.paymentSource !== 'custody') return false;
      if ((f === 'معتمد' || f === 'بانتظار الاعتماد') && e.status !== f) return false;
      return this.matches(e.number, e.notes, e.receiptRef, this.accountName(e.accountId), e.center);
    }),
  );
  readonly pagedExpenses = computed(() => this.paginate(this.visibleExpenses()));

  // ---- Custody KPIs ----
  readonly totalCustodyLimit = computed(() => this.sum(this.book().custodies.map((c) => c.limit)));
  readonly totalCustodyIssued = computed(() => this.sum(this.book().custodies.map((c) => c.issued)));
  readonly totalCustodySettled = computed(() => this.sum(this.book().custodies.map((c) => c.settled)));
  readonly totalCustodyRemaining = computed(() =>
    this.round(this.totalCustodyIssued() - this.totalCustodySettled()),
  );
  readonly visibleCustodies = computed(() =>
    this.book().custodies.filter((c) => this.matches(c.employeeName, c.title, c.id)),
  );
  readonly pagedCustodies = computed(() => this.paginate(this.visibleCustodies()));

  // ---- Expense Form State ----
  form = {
    accountId: 'general',
    center: '',
    amount: 0,
    vatIncluded: true,
    paymentSource: 'cash' as 'cash' | 'bank' | 'custody',
    custodyId: '',
    receiptRef: '',
    notes: '',
    approveNow: true,
  };
  selectedExpense?: OperatingExpense;

  // ---- Custody Form State ----
  custodyForm = {
    employeeName: '',
    title: '',
    limit: 15000,
    initialAmount: 5000,
    source: 'cash' as 'cash' | 'bank',
  };
  topupForm = { custodyId: '', amount: 2500, source: 'cash' as 'cash' | 'bank', notes: '' };
  settleForm = {
    custodyId: '',
    accountId: 'general',
    center: '',
    amount: 0,
    vatIncluded: false,
    receiptRef: '',
    notes: '',
  };
  selectedCustody?: EmployeeCustody;

  accountName = (id: string) => this.t.accounts().find((a) => a.id === id)?.name ?? id;
  sourceLabel = (e: OperatingExpense) => {
    if (e.paymentSource === 'cash') return 'الصندوق الرئيسي';
    if (e.paymentSource === 'bank') return this.primaryBankName();
    const c = this.book().custodies.find((x) => x.id === e.custodyId);
    return c ? 'عُهدة · ' + c.employeeName : 'عُهدة موظف';
  };
  calcVat = (amount: number, include: boolean) =>
    include && this.vatRate() > 0 ? this.round((amount || 0) * (this.vatRate() / 100)) : 0;
  calcTotal = (amount: number, include: boolean) =>
    this.round((amount || 0) + this.calcVat(amount, include));

  open() {
    this.form = {
      accountId: this.expenseAccounts()[0]?.id ?? 'general',
      center: this.book().centers[0] ?? '',
      amount: 0,
      vatIncluded: true,
      paymentSource: 'cash',
      custodyId: this.book().custodies[0]?.id ?? '',
      receiptRef: '',
      notes: '',
      approveNow: true,
    };
    this.modal.set('expense');
  }
  previewExpense(e: OperatingExpense) {
    this.selectedExpense = e;
    this.modal.set('preview');
  }
  async saveExpense() {
    if (await this.api.recordExpense(this.form)) this.close();
  }
  async approve(e: OperatingExpense) {
    await this.api.approveExpense(e.id);
  }

  openNewCustody() {
    this.custodyForm = {
      employeeName: '',
      title: '',
      limit: 15000,
      initialAmount: 5000,
      source: 'cash',
    };
    this.modal.set('new-custody');
  }
  async saveNewCustody() {
    if (await this.api.createCustody(this.custodyForm)) this.close();
  }
  openTopup(c: EmployeeCustody) {
    this.selectedCustody = c;
    this.topupForm = { custodyId: c.id, amount: 2500, source: 'cash', notes: '' };
    this.modal.set('topup');
  }
  async saveTopup() {
    if (await this.api.issueCustody(this.topupForm)) this.close();
  }
  openSettle(c: EmployeeCustody) {
    this.selectedCustody = c;
    this.settleForm = {
      custodyId: c.id,
      accountId: this.expenseAccounts()[0]?.id ?? 'general',
      center: this.book().centers[0] ?? '',
      amount: 0,
      vatIncluded: false,
      receiptRef: '',
      notes: '',
    };
    this.modal.set('settle');
  }
  async saveSettle() {
    if (await this.api.settleCustody(this.settleForm)) this.close();
  }
  csv() {
    if (this.kind === 'custody') {
      this.download(
        'custodies',
        ['الكود', 'الموظف', 'المسمى', 'السقف', 'المصروف', 'المسوّى', 'المتبقي'],
        this.visibleCustodies().map((c) => [
          c.id,
          c.employeeName,
          c.title,
          c.limit,
          c.issued,
          c.settled,
          this.round(c.issued - c.settled),
        ]),
      );
      return;
    }
    this.download(
      'expenses',
      ['الرقم', 'التاريخ', 'الحساب', 'المركز', 'الصافي', 'الضريبة', 'الإجمالي', 'المصدر', 'الحالة'],
      this.visibleExpenses().map((e) => [
        e.number,
        e.date,
        this.accountName(e.accountId),
        e.center,
        e.amount,
        e.vat,
        e.total,
        this.sourceLabel(e),
        e.status,
      ]),
    );
  }
}
