import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { JournalPicker } from '../../shared/components/journal-picker';
import { TenantService } from '../../core/services/tenant.service';
import { COUNTRY_PACK_LIST, CountryCode, getCountryPack } from '../../core/models/localization.models';
import {
  INDUSTRY_PACK_LIST,
  IndustryPackId,
  getIndustryPack,
} from '../../core/models/industry-pack.models';

@Component({
  standalone: true,
  selector: 'app-auth-page',
  imports: [RouterLink, FormsModule, JournalPicker],
  templateUrl: './auth-page.html',
  styleUrl: './auth-page.scss',
})
export class AuthPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly tenants = inject(TenantService);

  readonly countryPacks = COUNTRY_PACK_LIST;
  readonly industryPacks = INDUSTRY_PACK_LIST;
  readonly selectedCountry = signal<CountryCode>('EG');
  readonly selectedIndustry = signal<IndustryPackId>('enterprise_trading');
  readonly activePack = computed(() => getCountryPack(this.selectedCountry()));
  readonly activeIndustry = computed(() => getIndustryPack(this.selectedIndustry()));

  sectors = [
    { id: 'trading', name: 'تجاري' },
    { id: 'services', name: 'خدمي وهندسي' },
    { id: 'medical', name: 'طبي وتوريدات' },
  ];
  cycles = ['شهرية', 'ربع سنوية'].map((n) => ({ id: n, name: n }));

  mode = signal<'login' | 'register'>('login');
  step = signal(1);
  toast = signal('');

  companyName = 'شركة التوريدات الحديثة';
  taxId = '123-456-789';
  crNumber = '184522';
  sector: 'trading' | 'services' | 'medical' = 'trading';
  fiscalStart = '2026-01-01';
  fiscalEnd = '2026-12-31';
  cycle = 'شهرية';

  constructor() {
    this.route.data.subscribe((d) =>
      this.mode.set(d['mode'] === 'register' ? 'register' : 'login'),
    );
  }

  selectCountry(code: CountryCode) {
    this.selectedCountry.set(code);
    if (code === 'SA') {
      this.taxId = '310987654300003';
      this.crNumber = '1010998877';
      this.companyName = 'شركة الرياض الحديثة للخدمات';
    } else if (code === 'KW') {
      this.taxId = 'KW-CL-2026-77210';
      this.crNumber = '441908';
      this.companyName = 'شركة الخليج الكويتية للتجارة';
    } else {
      this.taxId = '123-456-789';
      this.crNumber = '184522';
      this.companyName = 'شركة التوريدات الحديثة';
    }
  }

  fill(role: string) {
    this.toast.set(`تم اختيار دور ${role} للتجربة`);
  }

  next() {
    this.step.update((v) => Math.min(3, v + 1));
  }

  selectIndustry(id: IndustryPackId) {
    this.selectedIndustry.set(id);
    this.sector = getIndustryPack(id).defaultSector;
  }

  createCompany() {
    const pack = this.activePack();
    const ind = this.activeIndustry();
    const id = 'co-' + Date.now();
    this.tenants.addTenant({
      id,
      name: this.companyName.trim() || 'شركة جديدة',
      type: this.sector,
      industryPack: ind.id,
      plan: 'أعمال',
      active: true,
      color: ind.color,
      currency: pack.currencyCode,
      countryPack: pack,
      taxId: this.taxId.trim(),
      address: `${pack.countryNameAr} · س.ت ${this.crNumber}`,
      modules: { ...ind.defaultModules },
    });
    this.tenants.switchTenant(id);
    this.toast.set(`تم إنشاء الشركة بحزمة ${pack.countryNameAr} · ${ind.nameAr}`);
    setTimeout(() => this.router.navigateByUrl('/dashboard'), 700);
  }
}
