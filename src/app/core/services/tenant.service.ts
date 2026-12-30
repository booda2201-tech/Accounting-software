import { Injectable, computed, signal } from '@angular/core';
import { Book, Tenant } from '../models/accounting.models';
import { getIndustryPack } from '../models/industry-pack.models';
import { COUNTRY_PACKS } from '../models/localization.models';
import { companies, seed } from './demo-data';
import { ledger } from './ledger';

const STORAGE_KEY = 'mizan-demo-books-v8';
const THEME_KEY = 'mizan_theme_v2';

const NEW_COA_IDS = ['scrapLoss', 'serviceRevenue', 'deferredRevenue', 'shippingCod', 'cashVariance'];

function hydrateBook(id: string, book: Book, tenant: Tenant): Book {
  const needsHydration =
    !book.warehouses?.length ||
    !book.stockBatches ||
    !book.stockSerials ||
    !book.stockMovements ||
    !book.scrapRecords ||
    !book.posShifts ||
    !book.workOrders ||
    !book.subscriptions ||
    NEW_COA_IDS.some((cid) => !book.accounts.some((a) => a.id === cid));
  if (!needsHydration) return book;
  const fresh = seed(tenant);
  const existingIds = new Set(book.accounts.map((a) => a.id));
  return {
    ...fresh,
    ...book,
    accounts: [...book.accounts, ...fresh.accounts.filter((a) => !existingIds.has(a.id))],
    warehouses: book.warehouses?.length ? book.warehouses : fresh.warehouses,
    stockBatches: book.stockBatches ?? fresh.stockBatches,
    stockSerials: book.stockSerials ?? fresh.stockSerials,
    stockMovements: book.stockMovements ?? fresh.stockMovements,
    scrapRecords: book.scrapRecords ?? fresh.scrapRecords,
    posShifts: book.posShifts ?? fresh.posShifts,
    workOrders: book.workOrders ?? fresh.workOrders,
    subscriptions: book.subscriptions ?? fresh.subscriptions,
  };
}

function hydrateTenant(t: Tenant): Tenant {
  const pack = t.countryPack?.currencyDecimals
    ? t.countryPack
    : t.currency === 'SAR'
      ? COUNTRY_PACKS.SA
      : t.currency === 'KWD'
        ? COUNTRY_PACKS.KW
        : COUNTRY_PACKS.EG;
  const industryPack =
    t.industryPack ?? (t.type === 'services' ? 'institution_services' : 'enterprise_trading');
  const preset = getIndustryPack(industryPack);
  return {
    ...t,
    countryPack: pack,
    industryPack,
    modules: {
      ...preset.defaultModules,
      ...t.modules,
      serviceDesk: t.modules?.serviceDesk ?? preset.defaultModules.serviceDesk,
      shifts: t.modules?.shifts ?? preset.defaultModules.shifts,
    },
  };
}

@Injectable({ providedIn: 'root' })
export class TenantService {
  readonly tenants = signal<Tenant[]>(companies);
  readonly selectedTenantId = signal('rwad');
  readonly selectedTenant = computed(() =>
    this.tenants().find((t) => t.id === this.selectedTenantId())!,
  );
  readonly countryPack = computed(() => this.selectedTenant().countryPack ?? COUNTRY_PACKS.EG);
  readonly industryPack = computed(() => getIndustryPack(this.selectedTenant().industryPack));
  readonly terminology = computed(() => this.industryPack().terminology);
  readonly decimals = computed(() => this.countryPack().currencyDecimals);
  readonly vatRate = computed(() => this.countryPack().defaultVatRate);
  readonly theme = signal<'dark' | 'light'>(
    localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark',
  );
  readonly periods = [
    'ديسمبر',
    'نوفمبر',
    'أكتوبر',
    'سبتمبر',
    'أغسطس',
    'يوليو',
    'يونيو',
    'مايو',
    'أبريل',
    'مارس',
    'فبراير',
    'يناير',
  ].map((m, i) => ({ id: '2026-' + String(12 - i).padStart(2, '0'), name: m + ' 2026' }));
  readonly periodId = signal('2026-12');
  readonly selectedPeriod = computed(() => this.periods.find((p) => p.id === this.periodId())!);
  readonly date = computed(
    () =>
      this.periodId() +
      '-' +
      Math.min(29, new Date(2026, Number(this.periodId().slice(-2)), 0).getDate()),
  );
  readonly locked = computed(() => this.book().locks.includes(this.periodId()));
  private readonly books = signal<Record<string, Book>>({});
  readonly book = computed(() => this.books()[this.selectedTenantId()]);
  bookFor(id: string): Book | undefined {
    return this.books()[id];
  }
  readonly entries = computed(() => this.book().entries);
  readonly accounts = computed(() =>
    ledger(this.book().accounts, this.entries(), '', '9999', '', this.decimals()),
  );
  readonly audit = computed(() => this.book().audit);
  readonly toast = signal('');
  readonly toastSeq = signal(0);
  private timer?: ReturnType<typeof setTimeout>;
  constructor() {
    try {
      const state = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (state?.tenants?.length && state.books?.[state.id]) {
        const hydrated = (state.tenants as Tenant[]).map(hydrateTenant);
        const books: Record<string, Book> = {};
        for (const t of hydrated) {
          books[t.id] = state.books[t.id] ? hydrateBook(t.id, state.books[t.id], t) : seed(t);
        }
        this.tenants.set(hydrated);
        this.books.set(books);
        this.selectedTenantId.set(state.id);
        return;
      }
    } catch {}
    this.books.set(Object.fromEntries(companies.map((t) => [t.id, seed(t)])));
  }
  notify(message: string) {
    this.toast.set(message);
    this.toastSeq.update((n) => n + 1);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.toast.set(''), 3200);
  }
  private persist() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          id: this.selectedTenantId(),
          tenants: this.tenants(),
          books: this.books(),
        }),
      );
    } catch {
      this.notify('تعذر الحفظ المحلي · التغييرات متاحة في الجلسة فقط');
    }
  }
  save(
    patch: Partial<Book>,
    action: string,
    reference: string,
    message = action,
    id = this.selectedTenantId(),
  ) {
    const current = this.books()[id];
    const log = {
      id: crypto.randomUUID(),
      tenantId: id,
      user: current.users[0].name,
      action,
      reference,
      timestamp: new Date().toLocaleString('sv-SE'),
      device: 'تطبيق الويب',
    };
    this.books.update((books) => ({
      ...books,
      [id]: { ...current, ...patch, audit: [log, ...current.audit] },
    }));
    if (message) this.notify(message);
    this.persist();
  }
  log(action: string, reference: string) {
    this.save({}, action, reference, '');
  }
  switchTenant(id: string) {
    if (!this.books()[id] || id === this.selectedTenantId()) return;
    this.selectedTenantId.set(id);
    this.save(
      {},
      'تبديل الشركة',
      this.selectedTenant().name,
      'تم الانتقال إلى ' + this.selectedTenant().name,
    );
  }
  setTheme(theme: 'dark' | 'light') {
    this.theme.set(theme);
    localStorage.setItem(THEME_KEY, theme);
    this.log('تغيير المظهر', theme === 'dark' ? 'داكن' : 'فاتح');
  }
  updateTenant(t: Tenant, action: string) {
    this.tenants.update((rows) => rows.map((old) => (old.id === t.id ? t : old)));
    this.save({}, action, t.name, action, t.id);
  }
  addTenant(t: Tenant) {
    const hydrated = hydrateTenant(t);
    this.tenants.update((rows) => [...rows, hydrated]);
    this.books.update((books) => ({ ...books, [hydrated.id]: seed(hydrated) }));
    this.save({}, 'إنشاء شركة', hydrated.name, 'تم إنشاء الشركة');
  }
}
