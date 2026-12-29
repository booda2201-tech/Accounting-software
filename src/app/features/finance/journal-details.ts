import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import {
  LucideBookOpen,
  LucideCalendarDays,
  LucideChevronLeft,
  LucideChevronRight,
  LucideCircleCheck,
  LucideCircleAlert,
  LucideHash,
  LucideX,
} from '@lucide/angular';
import { JournalEntry } from '../../core/models/accounting.models';
import { AccountingEngineService } from '../../core/services/accounting-engine.service';
import { TenantService } from '../../core/services/tenant.service';
import { MizanMoneyPipe } from '../../shared/pipes/mizan-money.pipe';

@Component({
  selector: 'app-journal-details',
  imports: [
    MizanMoneyPipe,
    LucideBookOpen,
    LucideCalendarDays,
    LucideChevronLeft,
    LucideChevronRight,
    LucideCircleCheck,
    LucideCircleAlert,
    LucideHash,
    LucideX,
  ],
  templateUrl: './journal-details.html',
  styleUrl: './journal-details.scss',
})
export class JournalDetails {
  readonly tenants = inject(TenantService);
  private readonly engine = inject(AccountingEngineService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('drawer');
  private readonly body = viewChild.required<ElementRef<HTMLElement>>('body');
  readonly initial = input.required<JournalEntry>();
  readonly closed = output<void>();
  readonly entries = this.tenants.entries;
  readonly entry = linkedSignal(() => this.initial());
  readonly index = computed(() => this.entries().findIndex((e) => e.id === this.entry().id));
  readonly totals = computed(() => this.engine.summarize(this.entry().lines));
  readonly lines = computed(() => {
    const accounts = new Map(this.tenants.book().accounts.map((a) => [a.id, a]));
    return this.entry().lines.map((line) => ({ ...line, account: accounts.get(line.accountId) }));
  });
  readonly status = { posted: 'مُرحّل', draft: 'مسودة', reversed: 'معكوس' };

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      this.tenants.log('عرض تفاصيل القيد', this.entry().number);
    });
  }

  move(step: number) {
    const next = this.entries()[this.index() + step];
    if (!next) return;
    this.entry.set(next);
    this.body().nativeElement.scrollTop = 0;
    this.tenants.log('عرض تفاصيل القيد', next.number);
  }
}
