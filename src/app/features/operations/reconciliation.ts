import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { LucideCheckCircle2, LucidePlus } from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { OperationsApiService } from '../../core/services/operations-api.service';

interface BankTx {
  id: string;
  date: string;
  number: string;
  reference: string;
  description: string;
  debit: number;
  credit: number;
  net: number;
}

@Component({
  standalone: true,
  imports: [...ui, LucideCheckCircle2, LucidePlus],
  templateUrl: './reconciliation.html',
})
export class Reconciliation extends Workspace {
  private readonly api = inject(OperationsApiService);

  readonly bankAccountId = signal('bank');
  readonly statementDate = signal('2026-12-31');
  readonly statementBalance = signal(0);
  readonly clearedIds = signal<string[]>([]);
  readonly txFilter = signal<'الكل' | 'مُطابق' | 'معلّق'>('الكل');

  readonly bankOptions = computed(() => this.bankAccountOptions());
  readonly adjKinds = [
    { id: 'fee', name: 'عمولة ومصاريف بنكية (تخصم من البنك)' },
    { id: 'interest', name: 'فائدة / إيداع بنكي (يضاف للبنك)' },
  ];
  adjForm = { kind: 'fee' as 'fee' | 'interest', amount: 250, description: 'رسوم كشف الحساب الشهري' };

  readonly transactions = computed<BankTx[]>(() => {
    const accId = this.bankAccountId();
    return this.t
      .entries()
      .filter((e) => e.status !== 'draft' && e.date <= this.statementDate())
      .flatMap((e) =>
        e.lines
          .filter((l) => l.accountId === accId)
          .map((l, i) => ({
            id: e.id + '-' + i,
            date: e.date,
            number: e.number,
            reference: e.reference || e.number,
            description: l.description || e.description,
            debit: l.debit,
            credit: l.credit,
            net: this.round(l.debit - l.credit),
          })),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  });

  readonly visibleTx = computed(() => {
    const set = new Set(this.clearedIds());
    return this.transactions().filter((tx) => {
      if (this.txFilter() === 'مُطابق' && !set.has(tx.id)) return false;
      if (this.txFilter() === 'معلّق' && set.has(tx.id)) return false;
      return this.matches(tx.number, tx.reference, tx.description, tx.date);
    });
  });
  readonly pagedTx = computed(() => this.paginate(this.visibleTx()));

  readonly bookBalance = computed(() =>
    this.sum(this.transactions().map((tx) => tx.net)),
  );
  readonly clearedBalance = computed(() => {
    const set = new Set(this.clearedIds());
    return this.sum(this.transactions().filter((tx) => set.has(tx.id)).map((tx) => tx.net));
  });
  readonly difference = computed(() =>
    this.round(this.statementBalance() - this.clearedBalance()),
  );
  readonly matched = computed(() => Math.abs(this.difference()) < this.tolerance());

  constructor() {
    super();
    effect(() => {
      this.t.selectedTenantId();
      untracked(() => {
        const pre = this.transactions()
          .filter((tx) => tx.date < '2026-12-01')
          .map((tx) => tx.id);
        this.clearedIds.set(pre);
        this.statementBalance.set(this.round(this.sum(this.transactions().filter((tx) => pre.includes(tx.id)).map((tx) => tx.net))));
      });
    });
  }

  isCleared = (id: string) => this.clearedIds().includes(id);
  toggle(id: string) {
    this.clearedIds.update((list) =>
      list.includes(id) ? list.filter((x) => x !== id) : [...list, id],
    );
  }
  selectAll() {
    this.clearedIds.set(this.transactions().map((tx) => tx.id));
  }
  clearAll() {
    this.clearedIds.set([]);
  }
  syncBookToStatement() {
    this.statementBalance.set(this.clearedBalance());
  }
  openAdjustment() {
    this.adjForm = { kind: 'fee', amount: 250, description: 'رسوم ومصاريف بنكية شهرية' };
    this.modal.set('adj');
  }
  async saveAdjustment() {
    const ok = await this.api.recordBankAdjustment({
      bankAccountId: this.bankAccountId(),
      kind: this.adjForm.kind,
      amount: this.adjForm.amount,
      description: this.adjForm.description,
    });
    if (ok) this.close();
  }
  async approve() {
    await this.api.approveReconciliation({
      bankAccountId: this.bankAccountId(),
      statementDate: this.statementDate(),
      statementBalance: this.statementBalance(),
      bookBalance: this.clearedBalance(),
      clearedIds: this.clearedIds(),
    });
  }
}
