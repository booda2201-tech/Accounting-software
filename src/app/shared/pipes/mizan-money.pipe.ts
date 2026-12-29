import { inject, Pipe, PipeTransform } from '@angular/core';
import { TenantService } from '../../core/services/tenant.service';
import { I18nService } from '../../core/services/i18n.service';
import { formatMoney } from '../../core/utils/money.util';

@Pipe({
  name: 'mizanMoney',
  standalone: true,
  pure: false,
})
export class MizanMoneyPipe implements PipeTransform {
  private readonly tenants = inject(TenantService);
  private readonly i18n = inject(I18nService);

  transform(value: number | null | undefined, showSymbol = true): string {
    return formatMoney(value ?? 0, this.tenants.countryPack(), {
      showSymbol,
      lang: this.i18n.lang(),
    });
  }
}
