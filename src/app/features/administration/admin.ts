import { Component, computed, signal } from '@angular/core';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { roles, modules } from '../../core/services/demo-data';
import { ModuleKey, Tenant } from '../../core/models/accounting.models';
import { COUNTRY_PACK_LIST, CountryCode, getCountryPack } from '../../core/models/localization.models';

@Component({
  imports: [...ui, LucideChevronLeft, LucideChevronRight],
  templateUrl: './admin.html',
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
  };
  keys = (Object.keys(modules) as ModuleKey[]).filter((k) => k !== 'eInvoicing');
  draft: Tenant = { ...this.company() };
  name = '';
  email = '';
  role = roles[1];
  type: Tenant['type'] = 'trading';
  plan: Tenant['plan'] = 'أعمال';
  countryCode: CountryCode = 'EG';
  readonly actionFilter = signal('الكل');
  readonly actionTabs = ['الكل', 'عمليات مالية', 'فتح صفحة', 'معاينة وتقارير'];

  override reset() {
    super.reset();
    this.draft = { ...this.company() };
    this.actionFilter.set('الكل');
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
      this.t.addTenant({
        id: crypto.randomUUID(),
        name: this.name,
        type: this.type,
        plan: this.plan,
        active: true,
        color:
          pack.countryCode === 'SA'
            ? '#10B981'
            : pack.countryCode === 'KW'
              ? '#38BDF8'
              : '#E5B94C',
        currency: pack.currencyCode,
        countryPack: pack,
        taxId:
          pack.countryCode === 'SA'
            ? '310123456700003'
            : pack.countryCode === 'KW'
              ? 'KW-CL-2026-00100'
              : '400-100-200',
        address: pack.countryNameAr,
        modules: { ...modules },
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
