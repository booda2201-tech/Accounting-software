import { Component, computed, inject } from '@angular/core';
import { LucideRefreshCw, LucidePencil } from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { OperationsApiService } from '../../core/services/operations-api.service';
import { CurrencyCode, CurrencyRate } from '../../core/models/accounting.models';

@Component({
  standalone: true,
  imports: [...ui, LucideRefreshCw, LucidePencil],
  templateUrl: './currencies.html',
})
export class Currencies extends Workspace {
  private readonly api = inject(OperationsApiService);

  readonly foreignOptions = computed(() =>
    this.book()
      .currencies.filter((c) => !c.isBase)
      .map((c) => ({ id: c.code, code: c.code, name: c.name, hint: `1 = ${c.rate} ${this.symbol()}` })),
  );
  readonly revalAccountOptions = computed(() =>
    this.t
      .accounts()
      .filter((a) => ['bank', 'cash', 'ar', 'ap'].includes(a.id))
      .map((a) => ({ id: a.id, code: a.code, name: a.name })),
  );
  readonly kindOptions = [
    { id: 'unrealized', name: 'تقييم غير محقق (نهاية الفترة)' },
    { id: 'realized', name: 'فروق عملة محققة (تسوية فعلية)' },
  ];

  rateEdit = { code: 'USD' as CurrencyCode, name: '', rate: 49.5 };
  fxForm = {
    code: 'USD' as CurrencyCode,
    foreignBalance: 10000,
    oldRate: 48.5,
    newRate: 49.5,
    targetAccountId: 'bank',
    kind: 'unrealized' as 'unrealized' | 'realized',
    notes: 'إعادة تقييم رصيد العملة الأجنبية',
  };

  fxDiff = () =>
    this.round((this.fxForm.foreignBalance || 0) * ((this.fxForm.newRate || 0) - (this.fxForm.oldRate || 0)));

  fxCount = computed(() =>
    this.t.entries().filter((e) => e.reference.startsWith('FX-')).length,
  );
  fxBalance = computed(() => this.t.accounts().find((a) => a.id === 'fxDiff')?.balance ?? 0);

  openRate(c: CurrencyRate) {
    this.rateEdit = { code: c.code, name: c.name, rate: c.rate };
    this.modal.set('rate');
  }
  async saveRate() {
    if (await this.api.updateCurrencyRate(this.rateEdit.code, this.rateEdit.rate)) this.close();
  }
  openFx() {
    const usd = this.book().currencies.find((c) => c.code === 'USD');
    this.fxForm = {
      code: 'USD',
      foreignBalance: 10000,
      oldRate: usd?.history[0]?.rate ?? 48.35,
      newRate: usd?.rate ?? 49.5,
      targetAccountId: 'bank',
      kind: 'unrealized',
      notes: 'إعادة تقييم رصيد العملة الأجنبية',
    };
    this.modal.set('fx');
  }
  syncFxRate(code: CurrencyCode) {
    const c = this.book().currencies.find((x) => x.code === code);
    if (!c) return;
    this.fxForm.code = code;
    this.fxForm.oldRate = c.history[0]?.rate ?? c.rate;
    this.fxForm.newRate = c.rate;
  }
  async postFx() {
    if (await this.api.postFxRevaluation(this.fxForm)) this.close();
  }
}
