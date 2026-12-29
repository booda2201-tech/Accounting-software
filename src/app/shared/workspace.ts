import {
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  effect,
  untracked,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TenantService } from '../core/services/tenant.service';
import { AccountingEngineService } from '../core/services/accounting-engine.service';
import { I18nService } from '../core/services/i18n.service';
import { exportCsv } from '../core/utils/export.util';
import { round as rawRound, sum as rawSum } from '../core/services/ledger';
import { formatMoney, stepForDecimals, toleranceForDecimals } from '../core/utils/money.util';
import { JournalPicker, ComboOption } from './components/journal-picker';
import { Pager } from './components/pager';
import { MizanMoneyPipe } from './pipes/mizan-money.pipe';

@Component({
  selector: 'app-sheet',
  host: { '(document:keydown.escape)': 'dismiss()' },
  template: `<div class="sheet-shade" [class.closing]="closing()" (click)="dismiss()">
    <section
      role="dialog"
      aria-modal="true"
      [attr.aria-label]="heading()"
      class="sheet"
      [class.centered]="centered()"
      [class.paper]="paper()"
      (click)="$event.stopPropagation()"
    >
      <div class="section-title no-print">
        <h2>{{ heading() }}</h2>
        <button class="close" aria-label="إغلاق" (click)="dismiss()">×</button>
      </div>
      <ng-content />
    </section>
  </div>`,
})
export class Sheet {
  heading = input.required<string>();
  centered = input(false);
  paper = input(false);
  closed = output<void>();
  closing = signal(false);
  dismiss() {
    if (this.closing()) return;
    this.closing.set(true);
    setTimeout(() => this.closed.emit(), 190);
  }
}

export const ui = [CommonModule, FormsModule, Sheet, JournalPicker, Pager, MizanMoneyPipe] as const;

export abstract class Workspace {
  t = inject(TenantService);
  engine = inject(AccountingEngineService);
  i18n = inject(I18nService);
  route = inject(ActivatedRoute);
  kind: string = this.route.snapshot.data['kind'];
  title: string = this.route.snapshot.data['title'];
  subtitle: string = this.route.snapshot.data['subtitle'];
  book = this.t.book;
  company = this.t.selectedTenant;
  pack = this.t.countryPack;
  decimals = this.t.decimals;
  vatRate = this.t.vatRate;
  moneyStep = computed(() => stepForDecimals(this.decimals()));
  tolerance = computed(() => toleranceForDecimals(this.decimals()));
  symbol = computed(() =>
    this.i18n.isEn() ? this.pack().currencySymbolEn : this.pack().currencySymbolAr,
  );
  currencyLabel = computed(() =>
    this.i18n.isEn()
      ? `${this.pack().currencyNameEn} · ${this.pack().currencyCode}`
      : `${this.pack().currencyNameAr} · ${this.pack().currencyCode}`,
  );
  primaryBankName = computed(
    () => this.t.accounts().find((a) => a.id === 'bank')?.name ?? this.pack().primaryBankNameAr,
  );
  bankAccountOptions = computed(() =>
    this.t
      .accounts()
      .filter((a) => a.id === 'bank' || a.id === 'bank2')
      .map((a) => ({ id: a.id, code: a.code, name: a.name })),
  );
  modal = signal('');
  search = signal('');
  filter = signal('الكل');
  readonly pageSize = 10;
  readonly page = signal(1);
  sum = (values: number[]) => rawSum(values, this.decimals());
  round = (value: number) => rawRound(value, this.decimals());
  private optionCache = new Map<string, ComboOption[]>();
  /** Stable (memoised) option lists for <app-combobox> so inputs never churn. */
  opts = (list: readonly string[]) => {
    const key = list.join('\u0001');
    let found = this.optionCache.get(key);
    if (!found) this.optionCache.set(key, (found = list.map((s) => ({ id: s, name: s }))));
    return found;
  };
  all = (list: readonly string[]) => this.opts(['الكل', ...list]);
  money = (v: number) => formatMoney(v, this.pack(), { showSymbol: false });
  moneyFull = (v: number) =>
    formatMoney(v, this.pack(), { showSymbol: true, lang: this.i18n.lang() });
  matches = (...parts: (string | number | undefined | null)[]) =>
    parts
      .filter((p) => p !== undefined && p !== null)
      .join(' ')
      .toLowerCase()
      .includes(this.search().trim().toLowerCase());
  setSearch(value: string) {
    this.search.set(value);
    this.page.set(1);
  }
  setFilter(value: string) {
    this.filter.set(value);
    this.page.set(1);
  }
  paginate<T>(rows: T[]): T[] {
    const totalPages = Math.max(1, Math.ceil(rows.length / this.pageSize));
    const cur = Math.max(1, Math.min(this.page(), totalPages));
    const start = (cur - 1) * this.pageSize;
    return rows.slice(start, start + this.pageSize);
  }
  close() {
    this.modal.set('');
  }
  reset() {
    this.close();
    this.search.set('');
    this.filter.set('الكل');
    this.page.set(1);
  }
  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const q = params.get('q');
      if (q === null) return;
      this.search.set(q);
      this.filter.set('الكل');
    });
    let current = this.t.selectedTenantId();
    effect(() => {
      const next = this.t.selectedTenantId();
      if (next !== current) {
        current = next;
        untracked(() => this.reset());
      }
    });
  }
  download(name: string, columns: string[], rows: (string | number)[][]) {
    exportCsv(this.company().id + '-' + name, columns, rows);
    this.t.log('تصدير CSV', name);
  }
  print(name: string) {
    this.t.log('طباعة', name);
    window.print();
  }
}
