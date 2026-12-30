import { Dropdown } from './dropdown';
import { ClickOutsideDirective } from './click-outside.directive';
import {
  Component,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  signal,
  untracked,
  viewChild,
  inject,
} from '@angular/core';
import { normalize } from '../core/utils/text.util';
import { startCountUp } from '../core/utils/count-up.util';

interface Hit {
  key: string;
  group: string;
  label: string;
  sub?: string;
  tag?: string;
  color?: string;
  run: () => void;
}
import { RouterLink, RouterOutlet, Router } from '@angular/router';
import { NgIf } from '@angular/common';
import {
  LucideBell,
  LucideMoon,
  LucidePanelLeftClose,
  LucidePlus,
  LucideSearch,
  LucideSparkles,
  LucideSun,
} from '@lucide/angular';
import { TenantService } from '../core/services/tenant.service';
import { I18nService } from '../core/services/i18n.service';
import { formatMoney } from '../core/utils/money.util';
import { status } from '../core/services/ledger';
import { Sidebar, NavGroup } from './sidebar/sidebar';
import { OcrScanner } from '../shared/components/ocr-scanner';

const SIDEBAR_KEY = 'mizan_sidebar_collapsed';

function companyMonogram(name: string): string {
  const cleaned = name
    .replace(/^(شركة|مجموعة|مؤسسة)\s+/, '')
    .replace(/^ال/, '')
    .trim();
  return cleaned.slice(0, 2);
}

@Component({
  standalone: true,
  host: { '(document:keydown.control.k)': 'palette($event)' },
  selector: 'app-shell',
  imports: [
    Dropdown,
    Sidebar,
    OcrScanner,
    ClickOutsideDirective,
    RouterOutlet,
    RouterLink,
    NgIf,
    LucideBell,
    LucideMoon,
    LucidePanelLeftClose,
    LucidePlus,
    LucideSearch,
    LucideSparkles,
    LucideSun,
  ],
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.scss',
})
export class AppShell implements OnDestroy {
  sidebarOpen = signal(false);
  sidebarCollapsed = signal(localStorage.getItem(SIDEBAR_KEY) === '1');
  paletteOpen = signal(false);
  switching = signal(false);
  active = signal(0);
  private stopCounters = () => {};
  private outlet = viewChild.required(RouterOutlet);
  private router = inject(Router);
  get initials() {
    return this.tenants
      .book()
      .users[0].name.split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2);
  }
  readonly hits = computed<Hit[]>(() => {
    const terms = normalize(this.search()).trim().split(/\s+/).filter(Boolean);
    const searching = terms.length > 0;
    const fits = (...parts: (string | number | undefined)[]) => {
      const text = normalize(parts.join(' '));
      return terms.every((t) => text.includes(t));
    };
    const go = (route: string, q?: string) => () => {
      this.paletteOpen.set(false);
      this.router.navigate([route], q ? { queryParams: { q } } : {});
    };
    const out: Hit[] = [];
    const m = this.tenants.selectedTenant().modules;
    const pages = this.nav()
      .flatMap((g) => g.items.map((i) => ({ ...i, group: g.title })))
      .filter((p) => fits(p.label, p.group));
    pages
      .slice(0, searching ? 8 : 6)
      .forEach((p) =>
        out.push({ key: 'p' + p.route, group: 'الصفحات', label: p.label, sub: p.group, tag: 'انتقال', run: go(p.route) }),
      );
    const actions: { label: string; show: boolean; run: () => void }[] = [
      { label: 'فاتورة مبيعات جديدة', show: m.sales, run: () => this.quick('/sales/invoices') },
      { label: 'فاتورة مشتريات جديدة', show: m.purchases, run: () => this.quick('/purchases/bills') },
      { label: 'قيد يومية جديد', show: m.accounting, run: go('/accounting/journal-entries') },
      { label: 'سند قبض', show: m.treasury, run: () => this.quick('/treasury', 'قبض') },
      { label: 'سند صرف', show: m.treasury, run: () => this.quick('/treasury', 'صرف') },
      { label: 'تبديل المظهر (فاتح / داكن)', show: true, run: () => this.toggleTheme() },
    ];
    actions
      .filter((a) => a.show && fits(a.label, 'إنشاء جديد إضافة'))
      .slice(0, 5)
      .forEach((a) => {
        out.push({
          key: 'a' + a.label,
          group: 'إجراءات سريعة',
          label: a.label,
          tag: 'تنفيذ',
          run: () => {
            this.paletteOpen.set(false);
            a.run();
          },
        });
      });
    if (searching) {
      const book = this.tenants.book();
      const party = new Map(book.parties.map((p) => [p.id, p]));
      const money = (v: number) =>
        formatMoney(v, this.tenants.countryPack(), { lang: this.i18n.lang() });
      book.parties
        .filter((p) => fits(p.name, p.phone, p.taxId))
        .slice(0, 5)
        .forEach((p) =>
          out.push({
            key: 'c' + p.id,
            group: 'العملاء والموردون',
            label: p.name,
            sub: p.phone,
            tag: p.vendor ? 'مورد' : 'عميل',
            run: go(p.vendor ? '/purchases/vendors' : '/sales/customers', p.name),
          }),
        );
      const kinds = { sale: '/sales/invoices', purchase: '/purchases/bills', quote: '/sales/quotations' };
      const kindName = { sale: 'فاتورة مبيعات', purchase: 'فاتورة مشتريات', quote: 'عرض سعر' };
      book.invoices
        .filter((d) => fits(d.number, party.get(d.partyId)?.name, d.total, d.date))
        .slice(0, 6)
        .forEach((d) =>
          out.push({
            key: 'i' + d.id,
            group: 'الفواتير',
            label: d.number,
            sub: (party.get(d.partyId)?.name ?? '') + ' · ' + money(d.total),
            tag: kindName[d.kind],
            run: go(kinds[d.kind], d.number),
          }),
        );
      this.tenants
        .accounts()
        .filter((a) => fits(a.code, a.name))
        .slice(0, 6)
        .forEach((a) =>
          out.push({
            key: 'ac' + a.id,
            group: 'الحسابات',
            label: a.name,
            sub: a.code,
            tag: 'حساب',
            run: go('/accounting/chart-of-accounts', a.code),
          }),
        );
    }
    this.tenants
      .tenants()
      .filter((t) => fits(t.name, 'تبديل شركة'))
      .slice(0, 4)
      .forEach((t) =>
        out.push({
          key: 't' + t.id,
          group: 'تبديل الشركة',
          label: t.name,
          tag: t.id === this.tenants.selectedTenantId() ? 'الحالية' : 'تبديل',
          color: t.color,
          run: () => {
            this.switchTenant(t.id);
            this.paletteOpen.set(false);
          },
        }),
      );
    return out;
  });
  readonly groups = computed(() => {
    const groups: { title: string; items: (Hit & { index: number })[] }[] = [];
    this.hits().forEach((hit, index) => {
      let g = groups.find((x) => x.title === hit.group);
      if (!g) groups.push((g = { title: hit.group, items: [] }));
      g.items.push({ ...hit, index });
    });
    return groups;
  });
  find(text: string) {
    this.search.set(text);
    this.active.set(0);
  }
  paletteKey(event: KeyboardEvent) {
    const total = this.hits().length;
    if (event.isComposing || !total) return;
    const move = (to: number) => {
      event.preventDefault();
      this.active.set((to + total) % total);
      setTimeout(() =>
        document.querySelector('.palette-item.active')?.scrollIntoView({ block: 'nearest' }),
      );
    };
    if (event.key === 'ArrowDown') move(this.active() + 1);
    else if (event.key === 'ArrowUp') move(this.active() - 1);
    else if (event.key === 'Home') move(0);
    else if (event.key === 'End') move(total - 1);
    else if (event.key === 'Enter') {
      event.preventDefault();
      this.hits()[this.active()]?.run();
    }
  }
  palette(event?: Event) {
    event?.preventDefault();
    this.search.set('');
    this.active.set(0);
    this.paletteOpen.set(true);
    setTimeout(() => document.querySelector<HTMLInputElement>('.palette-search input')?.focus());
  }
  async quick(route: string, type?: string) {
    this.quickOpen.set(false);
    if (this.router.url !== route && !(await this.router.navigateByUrl(route))) return;
    const page = this.outlet().component as { open?: (type?: string) => void };
    page.open?.(type);
  }
  visit() {
    window.scrollTo(0, 0);
    const host = document.querySelector<HTMLElement>('.main-content > router-outlet + *');
    if (host && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      host.animate(
        [
          { opacity: 0, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 340, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      );
    }
    const data = this.router.routerState.snapshot.root.firstChild?.firstChild?.data;
    this.tenants.log('فتح صفحة', data?.['title'] || 'لوحة التحكم');
  }
  period(id: string) {
    this.tenants.periodId.set(id);
    this.tenants.log('اختيار فترة التقرير', id);
  }

  quickOpen = signal(false);
  ocrOpen = signal(false);
  search = signal('');
  readonly i18n = inject(I18nService);
  constructor(public tenants: TenantService) {
    let first = true;
    effect(() => {
      this.tenants.selectedTenantId();
      if (first) return void (first = false);
      untracked(() => {
        this.switching.set(true);
        setTimeout(() => this.switching.set(false), 260);
      });
    });
    afterNextRender(() => {
      const content = document.querySelector<HTMLElement>('.main-content');
      if (content) this.stopCounters = startCountUp(content);
    });
  }
  ngOnDestroy() {
    this.stopCounters();
  }
  readonly companies = computed(() => {
    const industries = {
      trading: this.i18n.tr('trading'),
      services: this.i18n.tr('services'),
      medical: this.i18n.tr('medical'),
    };
    return this.tenants.tenants().map((t) => ({
      id: t.id,
      name: this.i18n.isEn() && t.nameEn ? t.nameEn : t.name,
      tag: industries[t.type],
      badge: t.countryPack?.countryCode ?? 'EG',
      monogram: companyMonogram(t.name),
      color: t.color,
    }));
  });
  nav = computed<NavGroup[]>(() => {
    const m = this.tenants.selectedTenant().modules;
    const book = this.tenants.book();
    const pack = this.tenants.countryPack();
    const pt = (ar: string) => this.i18n.pageTitle(ar);
    const overdueSales = book.invoices.filter(
      (d) => d.kind === 'sale' && status(d) === 'متأخرة',
    ).length;
    const draftEntries = book.entries.filter((e) => e.status === 'draft').length;
    const lowStock = book.products.filter((p) => p.qty <= p.minimum).length;
    const pendingExpenses = book.expenses.filter((e) => e.status === 'بانتظار الاعتماد').length;
    const pendingPos = book.purchaseOrders.filter((p) => p.status === 'بانتظار الاعتماد').length;
    const openWorkOrders = (book.workOrders ?? []).filter((w) => w.status !== 'تم الفوترة').length;
    const term = this.tenants.terminology();
    const ccLabel = this.i18n.isEn() ? term.costCentersLabelEn : term.costCentersLabelAr;
    const custLabel = this.i18n.isEn() ? term.customersLabelEn : term.customersLabelAr;
    const complianceLabel =
      pack.countryCode === 'SA'
        ? this.i18n.t('الزكاة والفوترة (ZATCA)', 'ZATCA & Zakat')
        : pack.countryCode === 'KW'
          ? this.i18n.t('الامتثال المالي (الكويت)', 'Kuwait Compliance')
          : pt('مركز الضرائب (ETA)');
    const complianceBadge =
      pack.eInvoicingProvider === 'NONE'
        ? 0
        : book.etaSubmissions.filter((x) => x.status === 'مرفوضة').length;
    const groups: NavGroup[] = [
      {
        title: pt('الرئيسية'),
        items: [{ label: pt('لوحة التحكم'), route: '/dashboard', icon: 'dashboard' }],
      },
      {
        title: pt('المالية والمحاسبة'),
        items: [
          ...(m.accounting
            ? [{ label: pt('شجرة الحسابات'), route: '/accounting/chart-of-accounts', icon: 'accounts' as const }]
            : []),
          ...(m.costCenters
            ? [{ label: ccLabel, route: '/accounting/cost-centers', icon: 'centers' as const }]
            : []),
          ...(m.accounting
            ? [
                {
                  label: pt('القيود اليومية'),
                  route: '/accounting/journal-entries',
                  icon: 'journal' as const,
                  badge: draftEntries,
                  badgeTone: 'amber' as const,
                  badgeTitle: this.i18n.t('مسودات قيود', 'Draft entries'),
                },
                { label: pt('الموازنات التقديرية'), route: '/accounting/budgets', icon: 'budgets' as const },
                { label: pt('الجداول الدورية'), route: '/accounting/recurring', icon: 'recurring' as const },
                { label: pt('إقفال السنة المالية'), route: '/accounting/year-end-closing', icon: 'closing' as const },
              ]
            : []),
        ],
      },
      {
        title: pt('المبيعات والمشتريات'),
        items: [
          ...(m.sales
            ? [
                {
                  label: pt('فواتير المبيعات'),
                  route: '/sales/invoices',
                  icon: 'sales' as const,
                  badge: overdueSales,
                  badgeTone: 'rose' as const,
                  badgeTitle: this.i18n.t('فواتير متأخرة', 'Overdue invoices'),
                },
                { label: pt('عروض الأسعار'), route: '/sales/quotations', icon: 'quotes' as const },
                { label: pt('إشعارات دائنة (مرتجع)'), route: '/sales/credit-notes', icon: 'creditNotes' as const },
                { label: custLabel, route: '/sales/customers', icon: 'customers' as const },
              ]
            : []),
          ...(m.purchases
            ? [
                {
                  label: pt('أوامر الشراء'),
                  route: '/purchases/orders',
                  icon: 'orders' as const,
                  badge: pendingPos,
                  badgeTone: 'amber' as const,
                  badgeTitle: this.i18n.t('أوامر بانتظار الاعتماد', 'Pending approval'),
                },
                { label: pt('فواتير المشتريات'), route: '/purchases/bills', icon: 'purchases' as const },
                { label: pt('إشعارات مدينة (مرتجع)'), route: '/purchases/debit-notes', icon: 'debitNotes' as const },
                { label: pt('الموردون'), route: '/purchases/vendors', icon: 'vendors' as const },
              ]
            : []),
        ],
      },
      {
        title: pt('العمليات والخزينة'),
        items: [
          ...(m.treasury
            ? [
                {
                  label: pt('المصروفات التشغيلية'),
                  route: '/expenses',
                  icon: 'expenses' as const,
                  badge: pendingExpenses,
                  badgeTone: 'amber' as const,
                  badgeTitle: this.i18n.t('مصروفات بانتظار الاعتماد', 'Pending expenses'),
                },
                { label: pt('الخزينة والبنوك'), route: '/treasury', icon: 'treasury' as const },
                { label: pt('العُهد المالية'), route: '/treasury/custody', icon: 'custody' as const },
                { label: pt('التسوية البنكية'), route: '/treasury/reconciliation', icon: 'reconciliation' as const },
              ]
            : []),
          ...(m.payroll ? [{ label: pt('المرتبات والسلف'), route: '/payroll', icon: 'payroll' as const }] : []),
          ...(m.serviceDesk
            ? [
                {
                  label: this.i18n.t('مكتب الخدمة والاشتراكات', 'Service Desk'),
                  route: '/operations/service-desk',
                  icon: 'serviceDesk' as const,
                  badge: openWorkOrders,
                  badgeTone: 'amber' as const,
                  badgeTitle: this.i18n.t('أوامر شغل مفتوحة', 'Open work orders'),
                },
              ]
            : []),
          ...(m.inventory
            ? [
                {
                  label: pt('المخزون والمستودعات'),
                  route: '/inventory',
                  icon: 'inventory' as const,
                  badge: lowStock,
                  badgeTone: 'amber' as const,
                  badgeTitle: this.i18n.t('أصناف تحت حد الطلب', 'Low stock items'),
                },
              ]
            : []),
          ...(m.fixedAssets
            ? [{ label: pt('الأصول الثابتة'), route: '/fixed-assets', icon: 'assets' as const }]
            : []),
        ],
      },
      {
        title: pt('الإدارة'),
        items: [
          { label: pt('التقارير المالية'), route: '/reports', icon: 'reports' },
          ...(m.eInvoicing
            ? [
                {
                  label: complianceLabel,
                  route: '/tax/eta-hub',
                  icon: 'eta' as const,
                  badge: complianceBadge,
                  badgeTone: 'rose' as const,
                  badgeTitle: this.i18n.t('مستندات مرفوضة', 'Rejected documents'),
                },
              ]
            : []),
          ...(m.aiCopilot ? [{ label: pt('المساعد الذكي AI'), route: '/ai-assistant', icon: 'ai' as const }] : []),
          ...(m.pos ? [{ label: pt('نقاط البيع POS'), route: '/pos', icon: 'pos' as const }] : []),
          { label: pt('المستخدمون والصلاحيات'), route: '/admin/users', icon: 'users' },
          { label: pt('سجل الحركات'), route: '/admin/audit-log', icon: 'audit' },
          { label: pt('العملات وأسعار الصرف'), route: '/settings/currencies', icon: 'currencies' },
          { label: pt('إعدادات الشركة'), route: '/settings', icon: 'settings' },
        ],
      },
    ];
    return groups.filter((g) => g.items.length);
  });
  toggleRail() {
    if (window.innerWidth <= 1120) {
      this.sidebarOpen.set(false);
      return;
    }
    const next = !this.sidebarCollapsed();
    this.sidebarCollapsed.set(next);
    localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0');
  }
  switchTenant(id: string) {
    this.tenants.switchTenant(id);
  }
  toggleTheme() {
    const next = this.tenants.theme() === 'dark' ? 'light' : 'dark';
    const root = document.documentElement;
    root.classList.add('theme-anim');
    setTimeout(() => root.classList.remove('theme-anim'), 450);
    this.tenants.setTheme(next);
  }
}
