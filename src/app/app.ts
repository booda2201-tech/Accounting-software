import { Component, effect, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TenantService } from './core/services/tenant.service';
import { I18nService } from './core/services/i18n.service';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app-root.html',
})
export class App {
  constructor() {
    const tenants = inject(TenantService);
    const i18n = inject(I18nService);
    effect(() => {
      document.documentElement.dataset['theme'] = tenants.theme();
    });
    effect(() => {
      document.documentElement.dir = i18n.dir();
      document.documentElement.lang = i18n.lang();
    });
  }
}
