import { Component, computed, inject } from '@angular/core';
import { LucidePause, LucidePlay, LucidePlus, LucideTrash2 } from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { OperationsApiService } from '../../core/services/operations-api.service';
import { BudgetLine, RecurringSchedule } from '../../core/models/accounting.models';
import { ledger, round, sum } from '../../core/services/ledger';

@Component({
  standalone: true,
  imports: [...ui, LucidePause, LucidePlay, LucidePlus, LucideTrash2],
  templateUrl: './budgets-recurring.html',
})
export class BudgetsRecurring extends Workspace {
  private readonly api = inject(OperationsApiService);

  readonly isBudgets = this.kind === 'budgets';

  // ---- Shared Options ----
  readonly pnlAccounts = computed(() =>
    this.t
      .accounts()
      .filter((a) => /^[45]/.test(a.code))
      .map((a) => ({ id: a.id, code: a.code, name: a.name })),
  );
  readonly allAccountOptions = computed(() =>
    this.t.accounts().map((a) => ({ id: a.id, code: a.code, name: a.name })),
  );
  readonly customerOptions = computed(() =>
    this.book()
      .parties.filter((p) => !p.vendor)
      .map((p) => ({ id: p.id, name: p.name })),
  );
  readonly periodOptions = this.opts(['سنوي', 'شهري']);
  readonly freqOptions = this.opts(['شهري', 'ربع سنوي', 'سنوي']);
  readonly recKindOptions = [
    { id: 'journal', name: 'قيد يومية متكرر' },
    { id: 'invoice', name: 'فاتورة مبيعات متكررة' },
  ];

  // ---- Budgets Computed Variance Grid ----
  readonly budgetRows = computed(() => {
    const b = this.book();
    const filterCenter = this.filter();
    return b.budgets
      .filter((x) => filterCenter === 'الكل' || x.center === filterCenter || x.center === 'الكل')
      .map((x) => {
        const acc = b.accounts.find((a) => a.id === x.accountId);
        const from = x.period === 'شهري' ? this.t.periodId() + '-01' : '2026-01-01';
        const to = x.period === 'شهري' ? this.t.periodId() + '-31' : '2026-12-31';
        const rows = ledger(b.accounts, b.entries, from, to, x.center === 'الكل' ? '' : x.center, this.decimals());
        const row = rows.find((r) => r.id === x.accountId);
        const actual = row
          ? row.code.startsWith('4')
            ? this.round(row.credit - row.debit)
            : this.round(row.debit - row.credit)
          : 0;
        const variance = this.round(x.budgetAmount - actual);
        const pct = x.budgetAmount ? round((actual / x.budgetAmount) * 100, 1) : 0;
        const isRevenue = acc?.code.startsWith('4') ?? false;
        const healthy = isRevenue ? actual >= x.budgetAmount * 0.9 : actual <= x.budgetAmount;
        return {
          ...x,
          accountName: acc?.name ?? x.accountId,
          accountCode: acc?.code ?? '',
          isRevenue,
          actual,
          variance,
          pct,
          healthy,
        };
      });
  });

  readonly visibleBudgets = computed(() =>
    this.budgetRows().filter((r) =>
      this.matches(r.accountName, r.accountCode, r.center, r.notes ?? ''),
    ),
  );
  readonly pagedBudgets = computed(() => this.paginate(this.visibleBudgets()));
  readonly totalBudgeted = computed(() => this.sum(this.budgetRows().map((r) => r.budgetAmount)));
  readonly totalActual = computed(() => this.sum(this.budgetRows().map((r) => r.actual)));
  readonly overBudgetCount = computed(() => this.budgetRows().filter((r) => !r.healthy).length);

  // ---- Recurring KPIs ----
  readonly visibleRecurring = computed(() =>
    this.book().recurring.filter((r) => {
      if (this.filter() === 'نشط' && !r.active) return false;
      if (this.filter() === 'متوقف' && r.active) return false;
      return this.matches(r.name, r.center, r.frequency);
    }),
  );
  readonly pagedRecurring = computed(() => this.paginate(this.visibleRecurring()));
  readonly activeRecCount = computed(() => this.book().recurring.filter((r) => r.active).length);
  readonly monthlyCommitment = computed(() =>
    this.sum(
      this.book()
        .recurring.filter((r) => r.active && r.frequency === 'شهري')
        .map((r) => r.amount),
    ),
  );
  readonly totalRuns = computed(() => sum(this.book().recurring.map((r) => r.runCount)));

  // ---- Forms ----
  budgetForm = {
    accountId: 'general',
    center: 'الكل',
    period: 'سنوي' as 'شهري' | 'سنوي',
    budgetAmount: 150000,
    notes: '',
  };
  recForm = {
    name: '',
    kind: 'journal' as 'journal' | 'invoice',
    frequency: 'شهري' as 'شهري' | 'ربع سنوي' | 'سنوي',
    nextDate: '2027-01-01',
    amount: 0,
    debitAccountId: 'rent',
    creditAccountId: 'bank',
    partyId: '',
    center: '',
  };

  open() {
    if (this.isBudgets) {
      this.budgetForm = {
        accountId: 'general',
        center: 'الكل',
        period: 'سنوي',
        budgetAmount: 150000,
        notes: '',
      };
      this.modal.set('budget');
    } else {
      this.recForm = {
        name: '',
        kind: 'journal',
        frequency: 'شهري',
        nextDate: '2027-01-01',
        amount: 0,
        debitAccountId: 'rent',
        creditAccountId: 'bank',
        partyId: this.customerOptions()[0]?.id ?? '',
        center: this.book().centers[0] ?? '',
      };
      this.modal.set('recurring');
    }
  }
  async saveBudget() {
    if (await this.api.saveBudget(this.budgetForm)) this.close();
  }
  async removeBudget(row: BudgetLine) {
    await this.api.deleteBudget(row.id);
  }
  async saveRecurring() {
    if (await this.api.createRecurring(this.recForm)) this.close();
  }
  async toggleRec(r: RecurringSchedule) {
    await this.api.toggleRecurring(r.id);
  }
  async runNow(r: RecurringSchedule) {
    await this.api.runRecurringNow(r.id);
  }
}
