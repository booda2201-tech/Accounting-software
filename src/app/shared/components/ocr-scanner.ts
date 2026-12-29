import { Component, inject, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideCheckCircle2, LucideScanLine, LucideSparkles, LucideUpload } from '@lucide/angular';
import { Sheet } from '../workspace';
import { AccountingEngineService } from '../../core/services/accounting-engine.service';
import { OperationsApiService } from '../../core/services/operations-api.service';
import { TenantService } from '../../core/services/tenant.service';
import { formatMoney } from '../../core/utils/money.util';
import { round } from '../../core/services/ledger';
import { MizanMoneyPipe } from '../pipes/mizan-money.pipe';

interface OcrSample {
  id: string;
  label: string;
  vendorName: string;
  taxId: string;
  date: string;
  kind: 'expense' | 'purchase';
  accountId: string;
  receiptRef: string;
  notes: string;
  subtotal: number;
  vat: number;
  total: number;
  confidence: number;
}

@Component({
  selector: 'app-ocr-scanner',
  standalone: true,
  imports: [CommonModule, FormsModule, Sheet, MizanMoneyPipe, LucideCheckCircle2, LucideScanLine, LucideSparkles, LucideUpload],
  template: `
    <app-sheet heading="مسح فاتورة بالذكاء الاصطناعي (OCR)" (closed)="closed.emit()">
      <div class="stack">
        <div
          class="ocr-dropzone"
          (click)="scanSample(samples[0])"
          role="button"
          tabindex="0"
          (keydown.enter)="scanSample(samples[0])"
        >
          <span class="ocr-drop-icon">
            <svg lucideUpload [size]="24"></svg>
          </span>
          <strong>اسحب صورة الفاتورة أو PDF هنا للتحليل الفوري</strong>
          <small>يدعم العربية والإنجليزية · استخراج تلقائي للضريبة {{ vatRate() }}% والبنود</small>
        </div>

        <div class="ocr-samples">
          <small>أو جرّب فاتورة نموذجية بنقرة واحدة:</small>
          <div class="ocr-sample-row">
            @for (s of samples; track s.id) {
              <button type="button" class="ocr-sample-btn" (click)="scanSample(s)">
                <svg lucideSparkles [size]="13"></svg>
                <span>{{ s.label }}</span>
              </button>
            }
          </div>
        </div>

        @if (scanning()) {
          <div class="ocr-scanning summary stack">
            <div class="ocr-scan-head">
              <span class="ocr-scan-icon">
                <svg lucideScanLine [size]="18"></svg>
              </span>
              <div>
                <b>جارٍ قراءة الفاتورة وتحليل البنود...</b>
                <small>مطابقة الرقم الضريبي وحساب ضريبة القيمة المضافة {{ vatRate() }}%</small>
              </div>
            </div>
            <div class="ocr-progress"><i></i></div>
          </div>
        }

        @if (result(); as r) {
          <div class="ocr-result summary stack">
            <div class="pair">
              <div class="ocr-ok">
                <svg lucideCheckCircle2 [size]="18" class="green"></svg>
                <b>تم الاستخراج بنجاح</b>
              </div>
              <span class="badge">دقة {{ r.confidence }}%</span>
            </div>
            <div class="columns">
              <label>المورد / الجهة<input [(ngModel)]="r.vendorName" /></label>
              <label>الرقم الضريبي<input [(ngModel)]="r.taxId" /></label>
            </div>
            <div class="columns">
              <label>التاريخ<input type="date" [(ngModel)]="r.date" /></label>
              <label>رقم المرجع<input [(ngModel)]="r.receiptRef" /></label>
            </div>
            <label>البيان<input [(ngModel)]="r.notes" /></label>
            <div class="ocr-totals">
              <div class="pair"><span>الصافي</span><b class="numeric">{{ r.subtotal | mizanMoney }}</b></div>
              <div class="pair"><span>ضريبة القيمة المضافة {{ vatRate() }}%</span><b class="numeric">{{ r.vat | mizanMoney }}</b></div>
              <div class="pair ocr-grand"><b>الإجمالي</b><strong class="numeric">{{ r.total | mizanMoney }}</strong></div>
            </div>
            <button type="button" class="primary-full" (click)="commit(r)">
              {{ r.kind === 'purchase' ? 'اعتماد وإنشاء فاتورة مشتريات' : 'اعتماد وتسجيل مصروف تشغيلي' }}
            </button>
          </div>
        }
      </div>
    </app-sheet>
  `,
  styles: [
    `
      .ocr-dropzone {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        gap: 8px;
        padding: 30px 20px;
        border: 1.5px dashed color-mix(in srgb, var(--accent) 55%, var(--border-strong));
        border-radius: 16px;
        background: var(--gold-tint);
        cursor: pointer;
        transition:
          transform 0.18s var(--ease-out),
          border-color 0.18s,
          box-shadow 0.18s;
      }
      .ocr-dropzone:hover {
        transform: translateY(-1px);
        border-color: var(--accent);
        box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 14%, transparent);
      }
      .ocr-drop-icon {
        width: 48px;
        height: 48px;
        border-radius: 14px;
        display: grid;
        place-items: center;
        background: var(--bg-surface);
        color: var(--accent);
        border: 1px solid var(--focus-ring);
        margin-bottom: 4px;
      }
      .ocr-dropzone strong {
        font-size: 14px;
        color: var(--text-primary);
      }
      .ocr-samples {
        display: grid;
        gap: 9px;
      }
      .ocr-sample-row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .ocr-sample-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 7px 12px;
        border-radius: 9px;
        font-size: 12.5px;
        font-weight: 600;
        background: var(--bg-surface-subtle);
        color: var(--text-secondary);
        border: 1px solid var(--border-strong);
        transition:
          border-color 0.16s,
          color 0.16s,
          background-color 0.16s;
      }
      .ocr-sample-btn svg {
        color: var(--accent);
      }
      .ocr-sample-btn:hover {
        border-color: var(--focus-ring);
        background: var(--gold-tint);
        color: var(--accent);
      }
      .ocr-scanning {
        border-color: var(--focus-ring);
      }
      .ocr-scan-head {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .ocr-scan-head small {
        display: block;
        margin-top: 2px;
      }
      .ocr-scan-icon {
        width: 38px;
        height: 38px;
        flex: none;
        border-radius: 10px;
        display: grid;
        place-items: center;
        background: var(--gold-tint);
        color: var(--accent);
      }
      .ocr-progress {
        height: 6px;
        border-radius: 99px;
        background: var(--border-subtle);
        overflow: hidden;
      }
      .ocr-progress i {
        display: block;
        height: 100%;
        width: 100%;
        background: linear-gradient(90deg, transparent, var(--accent), var(--emerald), transparent);
        background-size: 200% 100%;
        animation: shimmer 1.1s linear infinite;
      }
      .ocr-ok {
        display: inline-flex;
        align-items: center;
        gap: 7px;
      }
      .ocr-totals {
        display: grid;
        gap: 8px;
        padding-top: 12px;
        border-top: 1px solid var(--border-subtle);
        font-size: 13px;
      }
      .ocr-grand {
        padding-top: 10px;
        border-top: 1px dashed var(--border-strong);
        color: var(--accent);
        font-size: 15px;
      }
    `,
  ],
})
export class OcrScanner {
  private readonly tenants = inject(TenantService);
  private readonly engine = inject(AccountingEngineService);
  private readonly api = inject(OperationsApiService);
  readonly closed = output<void>();
  readonly scanning = signal(false);
  readonly result = signal<OcrSample | null>(null);

  readonly samples: OcrSample[] = [
    {
      id: 'sup',
      label: 'فاتورة مورد توريدات',
      vendorName: 'شركة النور للتوريدات المتكاملة',
      taxId: '412-559-883',
      date: '2026-12-29',
      kind: 'purchase',
      accountId: 'inventory',
      receiptRef: 'SUP-8821',
      notes: 'توريد مستلزمات تشغيلية (ممسوحة عبر OCR)',
      subtotal: 12500,
      vat: 1750,
      total: 14250,
      confidence: 98,
    },
    {
      id: 'util',
      label: 'إيصال كهرباء ومرافق',
      vendorName: 'شركة شمال القاهرة لتوزيع الكهرباء',
      taxId: '100-200-300',
      date: '2026-12-28',
      kind: 'expense',
      accountId: 'utilities',
      receiptRef: 'ELC-4410',
      notes: 'فاتورة كهرباء المقر الرئيسي لشهر ديسمبر',
      subtotal: 3400,
      vat: 476,
      total: 3876,
      confidence: 99,
    },
    {
      id: 'ship',
      label: 'فاتورة شحن',
      vendorName: 'مؤسسة السريع للشحن واللوجستيات',
      taxId: '509-118-774',
      date: '2026-12-29',
      kind: 'expense',
      accountId: 'general',
      receiptRef: 'SHP-7742',
      notes: 'مصاريف شحن وتوصيل طلبات الإسكندرية',
      subtotal: 2150,
      vat: 301,
      total: 2451,
      confidence: 97,
    },
  ];

  readonly vatRate = this.tenants.vatRate;
  money = (v: number) => formatMoney(v, this.tenants.countryPack(), { showSymbol: false });

  scanSample(s: OcrSample) {
    this.result.set(null);
    this.scanning.set(true);
    const vr = this.vatRate();
    const dec = this.tenants.decimals();
    const subtotal = round(s.subtotal, dec);
    const vat = vr > 0 ? round(subtotal * (vr / 100), dec) : 0;
    const total = round(subtotal + vat, dec);
    setTimeout(() => {
      this.scanning.set(false);
      this.result.set({ ...s, subtotal, vat, total });
    }, 900);
  }

  async commit(r: OcrSample) {
    const b = this.tenants.book();
    if (r.kind === 'expense') {
      const ok = await this.api.recordExpense({
        accountId: r.accountId,
        center: b.centers[0] ?? '',
        amount: round(r.subtotal, this.tenants.decimals()),
        vatIncluded: this.vatRate() > 0,
        paymentSource: 'bank',
        receiptRef: r.receiptRef,
        notes: r.notes,
        approveNow: true,
      });
      if (ok) this.closed.emit();
    } else {
      const vendor = b.parties.find((p) => p.vendor);
      if (
        vendor &&
        this.engine.issue(
          'purchase',
          vendor.id,
          [{ name: r.notes, qty: 1, price: round(r.subtotal, this.tenants.decimals()) }],
          b.centers[0] ?? '',
        )
      ) {
        this.closed.emit();
      }
    }
  }
}
