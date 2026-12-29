import { Component, inject, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideCopy, LucideSend } from '@lucide/angular';
import { Sheet } from '../workspace';
import { TenantService } from '../../core/services/tenant.service';

@Component({
  selector: 'app-whatsapp-modal',
  standalone: true,
  imports: [FormsModule, Sheet, LucideCopy, LucideSend],
  template: `
    <app-sheet [centered]="true" [heading]="heading()" (closed)="closed.emit()">
      <div class="stack">
        @if (phone()) {
          <div class="pair">
            <small>رقم الهاتف</small>
            <bdi dir="ltr" class="gold">{{ phone() }}</bdi>
          </div>
        }
        <label>
          نص الرسالة (يمكنك التعديل قبل الإرسال)
          <textarea
            rows="6"
            [(ngModel)]="draft"
            style="height: auto; padding: 12px; line-height: 1.6; resize: vertical"
          ></textarea>
        </label>
        <div class="button-row" style="justify-content: flex-end">
          <button type="button" class="secondary-btn" (click)="copy()">
            <svg lucideCopy [size]="15"></svg> نسخ الرسالة
          </button>
          <a
            class="btn-whatsapp"
            [href]="waUrl()"
            target="_blank"
            rel="noopener noreferrer"
            (click)="tenants.notify('جارٍ فتح واتساب بالرسالة الجاهزة')"
          >
            <svg lucideSend [size]="15"></svg> فتح واتساب
          </a>
        </div>
      </div>
    </app-sheet>
  `,
})
export class WhatsappModal {
  readonly tenants = inject(TenantService);
  readonly heading = input('إرسال عبر واتساب');
  readonly phone = input('');
  readonly message = input.required<string>();
  readonly closed = output<void>();
  readonly draft = linkedSignal(() => this.message());

  waUrl() {
    const cleanPhone = this.phone().replace(/[^\d]/g, '');
    const intl = cleanPhone.startsWith('0') ? '20' + cleanPhone.slice(1) : cleanPhone;
    const text = encodeURIComponent(this.draft());
    return intl ? `https://wa.me/${intl}?text=${text}` : `https://wa.me/?text=${text}`;
  }
  async copy() {
    try {
      await navigator.clipboard.writeText(this.draft());
      this.tenants.notify('تم نسخ الرسالة إلى الحافظة ✓');
    } catch {
      this.tenants.notify('تعذر النسخ التلقائي — حدد النص وانسخه يدوياً');
    }
  }
}
