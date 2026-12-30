import { Component, computed, signal } from '@angular/core';
import {
  LucideBookOpenText,
  LucideChevronLeft,
  LucideChevronRight,
  LucideHardDrive,
  LucideLandmark,
  LucideMonitor,
  LucidePackage,
  LucideQrCode,
  LucideReceiptText,
  LucideRepeat,
  LucideShieldCheck,
  LucideShoppingBag,
  LucideSlidersHorizontal,
  LucideSparkles,
  LucideStore,
  LucideTarget,
  LucideUsers,
  LucideWrench,
} from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { roles, modules } from '../../core/services/demo-data';
import { ModuleKey, Tenant } from '../../core/models/accounting.models';
import { COUNTRY_PACK_LIST, CountryCode, getCountryPack } from '../../core/models/localization.models';
import {
  INDUSTRY_PACK_LIST,
  IndustryPackId,
  getIndustryPack,
} from '../../core/models/industry-pack.models';
import { income, ledger, round, sum } from '../../core/services/ledger';
import { formatMoney } from '../../core/utils/money.util';

@Component({
  imports: [
    ...ui,
    LucideBookOpenText,
    LucideChevronLeft,
    LucideChevronRight,
    LucideHardDrive,
    LucideLandmark,
    LucideMonitor,
    LucidePackage,
    LucideQrCode,
    LucideReceiptText,
    LucideRepeat,
    LucideShieldCheck,
    LucideShoppingBag,
    LucideSlidersHorizontal,
    LucideSparkles,
    LucideStore,
    LucideTarget,
    LucideUsers,
    LucideWrench,
  ],
  templateUrl: './admin.html',
  styleUrl: './admin.scss',
})
export class Administration extends Workspace {
  roles = roles;
  typeOptions = [
    { id: 'trading', name: 'تجاري' },
    { id: 'services', name: 'خدمات هندسية' },
    { id: 'medical', name: 'توريدات طبية' },
  ];
  countryOptions = COUNTRY_PACK_LIST.map((p) => ({
    id: p.countryCode,
    code: p.countryCode,
    name: `${p.countryNameAr} (${p.currencyCode} · ${p.currencyDecimals} منازل)`,
    hint: `ضريبة ${p.defaultVatRate}% · ${p.eInvoicingProvider}`,
  }));
  industryOptions = INDUSTRY_PACK_LIST.map((p) => ({
    id: p.id,
    name: p.nameAr,
    hint: p.nameEn,
  }));
  permissions = ['القيود', 'الفواتير', 'التقارير', 'المخزون', 'الإعدادات'];
  labels: Record<ModuleKey, string> = {
    accounting: 'المحاسبة',
    costCenters: 'مراكز التكلفة',
    sales: 'المبيعات',
    purchases: 'المشتريات',
    treasury: 'الخزينة',
    inventory: 'المخزون',
    fixedAssets: 'الأصول',
    eInvoicing: 'الامتثال والفوترة الإلكترونية',
    payroll: 'المرتبات والسلف',
    aiCopilot: 'المساعد الذكي AI',
    pos: 'نقاط البيع POS',
    serviceDesk: 'مكتب الخدمة وأوامر الشغل',
    shifts: 'ورديات الكاشير (Z-Report)',
  };
  keys = (Object.keys(modules) as ModuleKey[]).filter((k) => k !== 'eInvoicing');
  readonly moduleGroups: ReadonlyArray<{
    title: string;
    items: ReadonlyArray<{ key: ModuleKey; label: string; desc: string }>;
  }> = [
    {
      title: 'الأساسيات المالية والضرائب',
      items: [
        { key: 'accounting', label: 'المحاسبة', desc: 'شجرة الحسابات والقيود وميزان المراجعة' },
        { key: 'costCenters', label: 'مراكز التكلفة', desc: 'تتبع الربحية حسب الفروع والمشاريع' },
        { key: 'sales', label: 'المبيعات', desc: 'فواتير المبيعات وعروض الأسعار والعملاء' },
        { key: 'purchases', label: 'المشتريات', desc: 'أوامر الشراء وفواتير الموردين والمرتجعات' },
        { key: 'treasury', label: 'الخزينة', desc: 'الخزائن والبنوك والشيكات والتسوية البنكية' },
        {
          key: 'eInvoicing',
          label: 'الفوترة الإلكترونية والامتثال',
          desc: 'الربط الضريبي ETA / ZATCA والامتثال',
        },
      ],
    },
    {
      title: 'المخزون والأصول والموارد',
      items: [
        { key: 'inventory', label: 'المخزون', desc: 'المستودعات والتحويلات والجرد والتشغيلات' },
        { key: 'fixedAssets', label: 'الأصول الثابتة', desc: 'سجل الأصول الثابتة والإهلاك الشهري' },
        { key: 'payroll', label: 'المرتبات والسلف', desc: 'شؤون الموظفين والسلف ومسير الرواتب' },
      ],
    },
    {
      title: 'القطاعات المتقدمة والذكاء',
      items: [
        { key: 'pos', label: 'نقاط البيع POS', desc: 'نقاط البيع السريعة وإيصالات 80mm' },
        { key: 'shifts', label: 'ورديات الكاشير (Z-Report)', desc: 'فتح وإغلاق الورديات وتقرير Z-Report' },
        {
          key: 'serviceDesk',
          label: 'مكتب الخدمة وأوامر الشغل',
          desc: 'أوامر الشغل والصيانة والباقات والاشتراكات',
        },
        { key: 'aiCopilot', label: 'المساعد الذكي AI', desc: 'المساعد المالي الذكي ومسح الفواتير OCR' },
      ],
    },
  ];
  draft: Tenant = { ...this.company() };
  name = '';
  email = '';
  role = roles[1];
  type: Tenant['type'] = 'trading';
  industryPackId: IndustryPackId = 'enterprise_trading';
  plan: Tenant['plan'] = 'أعمال';
  countryCode: CountryCode = 'EG';

  industryLabel = (id?: IndustryPackId) => getIndustryPack(id).nameAr;
  activeModulesCount = (c: Tenant) => Object.values(c.modules).filter(Boolean).length;
  readonly groupOverview = computed(() =>
    this.t.tenants().map((c) => {
      const b = this.t.bookFor(c.id);
      const dec = c.countryPack.currencyDecimals;
      const rows = b ? ledger(b.accounts, b.entries, '', '9999', '', dec) : [];
      const pnl = income(rows, dec);
      const cash = sum(
        rows.filter((a) => a.id === 'cash' || a.id === 'bank' || a.id === 'bank2').map((a) => a.balance),
        dec,
      );
      const openWo = b ? (b.workOrders ?? []).filter((w) => w.status !== 'تم الفوترة').length : 0;
      const openShifts = b ? (b.posShifts ?? []).filter((s) => s.status === 'open').length : 0;
      return { tenant: c, revenue: pnl.revenue, profit: pnl.profit, cash, openWo, openShifts };
    }),
  );
  readonly totalGroupAlerts = computed(() =>
    this.groupOverview().reduce((acc, g) => acc + g.openWo + g.openShifts, 0),
  );
  readonly totalActiveSectors = computed(
    () => new Set(this.t.tenants().map((c) => c.industryPack ?? 'enterprise_trading')).size,
  );
  readonly totalGroupRevenueUnits = computed(() =>
    round(this.groupOverview().reduce((acc, g) => acc + g.revenue, 0), 2),
  );
  readonly countryFilters = ['الكل', 'EG', 'SA', 'KW'] as const;
  readonly superCountryFilter = signal<string>('الكل');
  readonly editingTenantId = signal<string | null>(null);
  readonly editingTenant = computed(
    () => this.t.tenants().find((x) => x.id === this.editingTenantId()) ?? null,
  );
  readonly filteredGroupOverview = computed(() =>
    this.groupOverview().filter(
      (r) =>
        (this.superCountryFilter() === 'الكل' ||
          r.tenant.countryPack.countryCode === this.superCountryFilter()) &&
        this.matches(
          r.tenant.name,
          r.tenant.countryPack.countryCode,
          r.tenant.countryPack.countryNameAr,
          r.tenant.countryPack.currencyCode,
          this.industryLabel(r.tenant.industryPack),
          r.tenant.plan,
        ),
    ),
  );
  readonly pagedGroupOverview = computed(() => this.paginate(this.filteredGroupOverview()));
  readonly actionFilter = signal('الكل');
  readonly actionTabs = ['الكل', 'عمليات مالية', 'فتح صفحة', 'معاينة وتقارير'];

  setSuperCountry(code: string) {
    this.superCountryFilter.set(code);
    this.page.set(1);
  }
  countryCount(code: string): number {
    if (code === 'الكل') return this.t.tenants().length;
    return this.t.tenants().filter((c) => c.countryPack.countryCode === code).length;
  }
  tenantInitials(name: string): string {
    const skip = new Set(['شركة', 'مجموعة', 'مركز', 'كافيه', 'ومطعم']);
    const words = name
      .trim()
      .split(/\s+/)
      .filter((w) => !skip.has(w));
    const source = words.length ? words : name.trim().split(/\s+/);
    if (source.length >= 2) {
      return (source[0][0] ?? '') + (source[1][0] ?? '');
    }
    return (source[0] ?? 'م').slice(0, 2);
  }
  profitMargin(revenue: number, profit: number): number {
    return revenue > 0 ? Math.round((profit / revenue) * 1000) / 10 : 0;
  }
  groupActiveCount(c: Tenant, items: ReadonlyArray<{ key: ModuleKey }>): number {
    return items.filter((item) => c.modules[item.key]).length;
  }
  tenantMoney(v: number, tenant: Tenant) {
    return formatMoney(v, tenant.countryPack, { showSymbol: true, lang: this.i18n.lang() });
  }
  openModules(c: Tenant) {
    this.editingTenantId.set(c.id);
    this.modal.set('modules');
  }
  applyPresetModules(c: Tenant) {
    const preset = getIndustryPack(c.industryPack).defaultModules;
    this.t.updateTenant(
      { ...c, modules: { ...preset } },
      'تطبيق وحدات حزمة ' + this.industryLabel(c.industryPack),
    );
  }
  enableAllModules(c: Tenant) {
    const allOn = Object.keys(c.modules).reduce(
      (acc, k) => ({ ...acc, [k]: true }),
      {} as Record<ModuleKey, boolean>,
    );
    this.t.updateTenant({ ...c, modules: allOn }, 'تفعيل جميع الوحدات');
  }

  override reset() {
    super.reset();
    this.draft = { ...this.company() };
    this.actionFilter.set('الكل');
    this.superCountryFilter.set('الكل');
    this.editingTenantId.set(null);
    this.page.set(1);
  }
  open() {
    this.name = '';
    this.email = '';
    this.role = roles[1];
    this.countryCode = 'SA';
    this.modal.set('add');
  }
  save() {
    if (!this.name.trim()) return this.engine.reject('أدخل الاسم');
    if (this.kind === 'users') {
      if (
        !/^\S+@\S+\.\S+$/.test(this.email) ||
        this.book().users.some((u) => u.email === this.email)
      )
        return this.engine.reject('أدخل بريداً فريداً وصحيحاً');
      this.t.save(
        {
          users: [
            ...this.book().users,
            { name: this.name, role: this.role, email: this.email, active: true },
          ],
        },
        'تمت إضافة مستخدم',
        this.name,
      );
    } else {
      const pack = getCountryPack(this.countryCode);
      const ind = getIndustryPack(this.industryPackId);
      this.t.addTenant({
        id: crypto.randomUUID(),
        name: this.name,
        type: ind.defaultSector,
        industryPack: ind.id,
        plan: this.plan,
        active: true,
        color: ind.color,
        currency: pack.currencyCode,
        countryPack: pack,
        taxId:
          pack.countryCode === 'SA'
            ? '310123456700003'
            : pack.countryCode === 'KW'
              ? 'KW-CL-2026-00100'
              : '400-100-200',
        address: pack.countryNameAr,
        modules: { ...ind.defaultModules },
      });
    }
    this.reset();
    return true;
  }
  user(i: number, patch: { role?: string; active?: boolean }) {
    const users = this.book().users.map((u, j) => (i === j ? { ...u, ...patch } : u));
    if (!users.some((u) => u.active && u.role === roles[0]))
      return this.engine.reject('يلزم مدير مالي نشط واحد على الأقل');
    this.t.save({ users }, 'تحديث بيانات المستخدم', users[i].name);
    return true;
  }
  permission(role: string, i: number) {
    const permissions = { ...this.book().permissions };
    permissions[role] = permissions[role].map((v, j) => (i === j ? !v : v));
    this.t.save({ permissions }, 'تعديل الصلاحيات', role + ' · ' + this.permissions[i]);
  }
  lock(id: string) {
    const locks = this.book().locks;
    const closed = locks.includes(id);
    this.t.save(
      { locks: closed ? locks.filter((m) => m !== id) : [...locks, id] },
      closed ? 'تم فتح الفترة المالية' : 'تم إغلاق الفترة المالية',
      id,
    );
  }
  settings() {
    if (!this.draft.name.trim()) return;
    this.t.updateTenant(
      {
        ...this.company(),
        name: this.draft.name,
        taxId: this.draft.taxId,
        address: this.draft.address,
      },
      'تم حفظ إعدادات الشركة',
    );
  }
  toggle(c: Tenant, key: ModuleKey) {
    const enabled = !c.modules[key];
    this.t.updateTenant(
      { ...c, modules: { ...c.modules, [key]: enabled } },
      (enabled ? 'تفعيل ' : 'إيقاف ') + this.labels[key],
    );
  }
  events = computed(() => {
    const mode = this.actionFilter();
    return this.t.audit().filter((a) => {
      if (!this.matches(a.action, a.reference, a.user, a.timestamp)) return false;
      if (this.filter() !== 'الكل' && a.user !== this.filter()) return false;
      if (mode === 'فتح صفحة') return a.action === 'فتح صفحة';
      if (mode === 'معاينة وتقارير')
        return /معاينة|تقرير|تصدير|طباعة|كشف/.test(a.action);
      if (mode === 'عمليات مالية')
        return a.action !== 'فتح صفحة' && !/معاينة|عرض تقرير|تغيير المظهر/.test(a.action);
      return true;
    });
  });
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.events().length / this.pageSize)));
  readonly currentPage = computed(() => Math.min(this.page(), this.totalPages()));
  readonly pagedEvents = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.events().slice(start, start + this.pageSize);
  });
  readonly rangeStart = computed(() =>
    this.events().length ? (this.currentPage() - 1) * this.pageSize + 1 : 0,
  );
  readonly rangeEnd = computed(() => Math.min(this.currentPage() * this.pageSize, this.events().length));
  readonly pages = computed(() => Array.from({ length: this.totalPages() }, (_, i) => i + 1));
  setActor(value: string) {
    this.filter.set(value);
    this.page.set(1);
  }
  setActionFilter(value: string) {
    this.actionFilter.set(value);
    this.page.set(1);
  }
  goToPage(n: number) {
    this.page.set(Math.max(1, Math.min(n, this.totalPages())));
  }
  actors = computed(() => Array.from(new Set(this.t.audit().map((a) => a.user))));
  csv() {
    this.download(
      'audit',
      ['المستخدم', 'الإجراء', 'المرجع', 'التوقيت'],
      this.events().map((e) => [e.user, e.action, e.reference, e.timestamp]),
    );
  }
}
