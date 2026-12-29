import { computed } from '@angular/core';
import { income, ledger, sum, round, status } from '../../core/services/ledger';
import { exportCsv } from '../../core/utils/export.util';
import { formatMoney } from '../../core/utils/money.util';
import {
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  afterNextRender,
  effect,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  LucideArrowUpRight,
  LucideDownload,
  LucideEye,
  LucideChartLine,
  LucideLandmark,
  LucideMessageCircle,
  LucideReceiptText,
  LucideWalletCards,
} from '@lucide/angular';
import { WhatsappModal } from '../../shared/components/whatsapp-modal';
import { MizanMoneyPipe } from '../../shared/pipes/mizan-money.pipe';
import { Chart, registerables } from 'chart.js';
import gsap from 'gsap';
import { TenantService } from '../../core/services/tenant.service';
import { I18nService } from '../../core/services/i18n.service';

Chart.register(...registerables);

@Component({
  standalone: true,
  selector: 'app-dashboard',
  imports: [
    CommonModule,
    RouterLink,
    LucideArrowUpRight,
    LucideDownload,
    LucideEye,
    LucideChartLine,
    LucideLandmark,
    LucideMessageCircle,
    LucideReceiptText,
    LucideWalletCards,
    WhatsappModal,
    MizanMoneyPipe,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnDestroy {
  tenants = inject(TenantService);
  i18n = inject(I18nService);
  @ViewChild('cashflow') cashflowRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('expense') expenseRef?: ElementRef<HTMLCanvasElement>;

  readonly ranges = [
    { months: 3, label: '3M' },
    { months: 6, label: '6M' },
    { months: 12, label: '1Y' },
  ];
  readonly range = signal(6);
  readonly waOpen = signal(false);

  readonly pack = this.tenants.countryPack;
  readonly symbol = computed(() =>
    this.i18n.isEn() ? this.pack().currencySymbolEn : this.pack().currencySymbolAr,
  );
  readonly tenantName = computed(() => {
    const t = this.tenants.selectedTenant();
    return this.i18n.isEn() && t.nameEn ? t.nameEn : t.name;
  });

  readonly dailyBrief = computed(() => {
    const c = this.current();
    return `📊 الملخص التنفيذي اليومي — ${this.tenants.selectedTenant().name}\nالتاريخ: ${this.tenants.date()}\n\n💰 السيولة (خزينة + بنك): ${this.money(c.total)}\n📈 الإيرادات: ${this.money(c.revenue)}\n📉 المصروفات: ${this.money(c.costs)}\n✅ صافي الربح: ${this.money(c.profit)} (${c.margin}%)\n⚠️ فواتير متأخرة: ${this.overdue()}\n🧾 شيكات تحت التحصيل: ${this.pending()}\n📦 أصناف تحت حد الطلب: ${this.low()}`;
  });
  private cashflow?: Chart<'bar', (number | null)[], string>;
  private expense?: Chart<'doughnut'>;

  readonly timeline = computed(() => {
    const dec = this.tenants.decimals();
    return this.tenants.periods
      .slice()
      .reverse()
      .map((p) => {
        const rows = ledger(
          this.tenants.book().accounts,
          this.tenants.entries(),
          p.id,
          p.id + '-31',
          '',
          dec,
        );
        const cumulative = ledger(
          this.tenants.book().accounts,
          this.tenants.entries(),
          '',
          p.id + '-31',
          '',
          dec,
        );
        const balance = (id: string) => cumulative.find((a) => a.id === id)?.balance ?? 0;
        const cash = balance('cash');
        const bank = balance('bank');
        const bank2 = balance('bank2');
        return {
          ...income(rows, dec),
          rows,
          cash,
          bank,
          bank2,
          total: sum([cash, bank, bank2], dec),
        };
      });
  });

  current = computed(() => this.timeline()[Number(this.tenants.periodId().slice(-2)) - 1]);

  readonly treasuryRows = computed(() => {
    const c = this.current();
    const accs = this.tenants.book().accounts;
    const out: { id: string; name: string; sub: string; balance: number; isBank: boolean }[] = [
      {
        id: 'cash',
        name: this.i18n.t('الصندوق الرئيسي', 'Main Cash Box'),
        sub: this.i18n.t('خزين نقدي', 'Cash Vault'),
        balance: c.cash,
        isBank: false,
      },
      {
        id: 'bank',
        name: accs.find((a) => a.id === 'bank')?.name ?? this.pack().primaryBankNameAr,
        sub: this.i18n.t('حساب جاري رئيسي', 'Primary Current Account'),
        balance: c.bank,
        isBank: true,
      },
    ];
    const bank2Acc = accs.find((a) => a.id === 'bank2');
    if (bank2Acc) {
      out.push({
        id: 'bank2',
        name: bank2Acc.name,
        sub: this.i18n.t('حساب بنكي ثانوي', 'Secondary Bank Account'),
        balance: c.bank2,
        isBank: true,
      });
    }
    return out;
  });

  spark(key: 'profit' | 'revenue' | 'costs' | 'total') {
    const values = this.timeline()
      .slice(0, Number(this.tenants.periodId().slice(-2)))
      .slice(-6)
      .map((row) => row[key]);
    const lo = Math.min(...values),
      span = Math.max(...values) - lo || 1;
    return values
      .map(
        (v, i) =>
          (i ? 'L' : 'M') +
          (220 * i) / Math.max(1, values.length - 1) +
          ' ' +
          (47 - ((v - lo) * 40) / span),
      )
      .join(' ');
  }
  trend(key: 'revenue' | 'costs' | 'profit' | 'total') {
    const previous = this.timeline()[Number(this.tenants.periodId().slice(-2)) - 2]?.[key];
    return previous
      ? round(((this.current()[key] - previous) / Math.abs(previous)) * 100, 1) + '%'
      : '—';
  }
  readonly aging = computed(() => {
    const dec = this.tenants.decimals();
    const labels = [
      this.i18n.tr('current'),
      this.i18n.tr('days1_30'),
      this.i18n.tr('days31_60'),
      this.i18n.tr('days60p'),
    ];
    return labels.map((name, index) => {
      const amount = (kind: string) =>
        sum(
          this.tenants
            .book()
            .invoices.filter((d) => {
              const days = (Date.parse('2026-12-29') - Date.parse(d.dueDate)) / 86400000;
              return (
                d.kind === kind && index === (days <= 0 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : 3)
              );
            })
            .map((d) => d.total - d.paid),
          dec,
        );
      return { name, ar: amount('sale'), ap: amount('purchase') };
    });
  });
  low = computed(() => this.tenants.book().products.filter((p) => p.qty <= p.minimum).length);
  overdue = computed(
    () =>
      this.tenants.book().invoices.filter((d) => d.kind === 'sale' && status(d) === 'متأخرة')
        .length,
  );
  pending = computed(
    () => this.tenants.book().cheques.filter((c) => c.status === 'تحت التحصيل').length,
  );
  export() {
    const c = this.current();
    exportCsv(
      'dashboard-' + this.tenants.periodId(),
      ['الشركة', 'الإيرادات', 'المصروفات', 'صافي الربح', 'السيولة'],
      [[this.tenants.selectedTenant().name, c.revenue, c.costs, c.profit, c.total]],
    );
    this.tenants.log('تصدير CSV', 'لوحة التحكم');
  }
  constructor() {
    afterNextRender(() => {
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        gsap.from('.kpi-card', {
          y: 12,
          opacity: 0,
          duration: 0.4,
          stagger: 0.05,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        });
      }
      this.renderCharts();
    });
    effect(() => {
      this.tenants.theme();
      this.tenants.periodId();
      this.range();
      this.timeline();
      this.i18n.lang();
      if (this.cashflow) this.renderCharts();
    });
  }

  private renderCharts() {
    if (!this.cashflowRef || !this.expenseRef) return;
    const text = this.tenants.theme() === 'dark' ? '#cbd5e1' : '#475569';
    const isRtl = !this.i18n.isEn();
    const end = Number(this.tenants.periodId().slice(-2));
    const start = Math.max(0, end - this.range());
    const labels = this.tenants.periods
      .slice()
      .reverse()
      .slice(start, end)
      .map((p) => p.name.split(' ')[0]);
    const useThousands = this.pack().currencyCode === 'KWD';
    const divisor = useThousands ? 1000 : 1000000;
    const unitSuffix = useThousands ? (isRtl ? ' ألف' : 'K') : isRtl ? 'م' : 'M';
    const series = (key: 'revenue' | 'costs') =>
      this.timeline()
        .slice(start, end)
        .map((t) => round(t[key] / divisor, 2));
    const costs = this.current().rows.filter((a) => a.code.startsWith('5'));
    const legend = { rtl: isRtl, labels: { color: text, boxWidth: 10, boxHeight: 10, padding: 14 } };
    this.cashflow?.destroy();
    this.cashflow = new Chart(this.cashflowRef.nativeElement, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: this.i18n.tr('revenue'),
            data: series('revenue'),
            backgroundColor: ({ chart }) => {
              const area = chart.chartArea;
              if (!area) return '#10B981';
              const fill = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
              fill.addColorStop(0, '#10B981');
              fill.addColorStop(1, '#059669');
              return fill;
            },
          },
          {
            label: this.i18n.tr('expenses'),
            data: series('costs'),
            backgroundColor: '#334155',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        datasets: { bar: { borderRadius: 5, maxBarThickness: 28 } },
        plugins: { legend: { ...legend, position: 'top', align: 'end' }, tooltip: { rtl: isRtl } },
        scales: {
          x: { ticks: { color: text }, grid: { display: false } },
          y: {
            beginAtZero: true,
            ticks: { color: text, callback: (v) => v + unitSuffix },
            border: { display: false },
            grid: { color: 'rgba(148,163,184,.13)', drawTicks: false },
          },
        },
      },
    });
    this.expense?.destroy();
    this.expense = new Chart(this.expenseRef.nativeElement, {
      type: 'doughnut',
      data: {
        labels: [
          this.i18n.tr('cogs'),
          this.i18n.tr('salaries'),
          this.i18n.tr('rent'),
          this.i18n.tr('other'),
        ],
        datasets: [
          {
            data: [
              ...costs.slice(0, 3).map((a) => a.balance),
              sum(costs.slice(3).map((a) => a.balance), this.tenants.decimals()),
            ],
            backgroundColor: ['#E5B94C', '#10B981', '#38BDF8', '#F43F5E'],
            borderWidth: 0,
            spacing: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '70%',
        plugins: { legend: { ...legend, position: 'bottom' }, tooltip: { rtl: isRtl } },
      },
    });
  }
  ngOnDestroy() {
    this.cashflow?.destroy();
    this.expense?.destroy();
  }
  money(value: number) {
    return formatMoney(value, this.pack(), { lang: this.i18n.lang() });
  }
}
