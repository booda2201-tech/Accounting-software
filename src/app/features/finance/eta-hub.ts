import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideCheckCircle2,
  LucideCopy,
  LucideDownload,
  LucideFileCode2,
  LucideQrCode,
  LucideRefreshCw,
  LucideSend,
  LucideShieldCheck,
  LucideXCircle,
} from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { OperationsApiService } from '../../core/services/operations-api.service';
import { EtaSubmission, Product } from '../../core/models/accounting.models';
import { income, ledger, round, sum } from '../../core/services/ledger';
import { etaQrCells } from '../../core/utils/invoice-print.util';
import {
  decodeZatcaTlv,
  encodeZatcaTlv,
  generateUbl21Xml,
  isValidSaudiVat,
} from '../../core/utils/zatca-tlv.util';

@Component({
  standalone: true,
  imports: [
    ...ui,
    RouterLink,
    LucideCheckCircle2,
    LucideCopy,
    LucideDownload,
    LucideFileCode2,
    LucideQrCode,
    LucideRefreshCw,
    LucideSend,
    LucideShieldCheck,
    LucideXCircle,
  ],
  templateUrl: './eta-hub.html',
})
export class EtaHub extends Workspace {
  private readonly api = inject(OperationsApiService);

  readonly mainTab = signal<'queue' | 'mapping' | 'returns'>('queue');
  readonly queueFilters = ['الكل', 'بانتظار الإرسال', 'معتمدة', 'مرفوضة', 'ملغاة', 'إيصالات B2C'];
  readonly saQueueFilters = ['الكل', 'بانتظار الإرسال', 'معتمدة', 'مرفوضة', 'B2B Clearance', 'B2C Reporting'];

  readonly isEG = computed(() => this.pack().countryCode === 'EG');
  readonly isSA = computed(() => this.pack().countryCode === 'SA');
  readonly isKW = computed(() => this.pack().countryCode === 'KW');

  readonly hubTitle = computed(() => {
    if (this.isSA()) return this.i18n.t('مركز الزكاة والفوترة الإلكترونية (ZATCA Phase 2 — فاتورة)', 'ZATCA Phase 2 & Zakat Compliance Hub');
    if (this.isKW()) return this.i18n.t('مركز الامتثال التجاري والمالي (الكويت)', 'Kuwait Commercial & Financial Compliance');
    return this.i18n.t(this.title, 'Tax & E-Invoicing Hub (ETA)');
  });

  readonly hubSubtitle = computed(() => {
    if (this.isSA()) {
      return this.i18n.t(
        'الختم التشفيري (CSID)، طابور Clearance/Reporting، تصدير UBL 2.1 XML، QR TLV Base64، وحاسبة الزكاة 2.5%',
        'CSID cryptographic stamp, B2B Clearance / B2C Reporting, UBL 2.1 XML, TLV QR & 2.5% Zakat estimation',
      );
    }
    if (this.isKW()) {
      return this.i18n.t(
        'ضريبة القيمة المضافة 0% (جاهزية خليجية)، الفواتير التجارية ثنائية اللغة، التدقيق المالي، والامتثال العمالي WPS',
        '0% VAT (GCC readiness mode), bilingual commercial invoicing, financial audit & WPS compliance',
      );
    }
    return this.subtitle;
  });

  readonly allDocs = computed(() => this.book().etaSubmissions);
  readonly validCount = computed(() => this.allDocs().filter((d) => d.status === 'معتمدة').length);
  readonly pendingCount = computed(() => this.allDocs().filter((d) => d.status === 'بانتظار الإرسال').length);
  readonly invalidCount = computed(() => this.allDocs().filter((d) => d.status === 'مرفوضة').length);
  readonly receiptsCount = computed(() => this.allDocs().filter((d) => d.docType === 'Receipt').length);
  readonly b2bClearedCount = computed(
    () => this.allDocs().filter((d) => d.status === 'معتمدة' && d.clearanceMode !== 'B2C_REPORTING').length,
  );
  readonly b2cReportedCount = computed(
    () => this.allDocs().filter((d) => d.status === 'معتمدة' && d.clearanceMode === 'B2C_REPORTING').length,
  );

  readonly visibleDocs = computed(() => {
    const f = this.filter();
    return this.allDocs().filter((d) => {
      if (f === 'إيصالات B2C' && d.docType !== 'Receipt') return false;
      if (f === 'B2B Clearance' && d.clearanceMode !== 'B2B_CLEARANCE') return false;
      if (f === 'B2C Reporting' && d.clearanceMode !== 'B2C_REPORTING') return false;
      if (['بانتظار الإرسال', 'معتمدة', 'مرفوضة', 'ملغاة'].includes(f) && d.status !== f) return false;
      return this.matches(d.docNumber, d.partyName, d.partyTaxId, d.uuid, d.docType);
    });
  });

  // Live VAT (Form 10 / SA 15% Return) & WHT (Form 41 for EG)
  readonly form10Vat = computed(() => {
    const dec = this.decimals();
    const rows = ledger(this.book().accounts, this.t.entries(), '2026-12-01', '2026-12-31', '', dec);
    const out = rows.find((a) => a.id === 'vat')?.balance ?? 0;
    const inp = rows.find((a) => a.id === 'input')?.balance ?? 0;
    return { output: out, input: inp, net: round(out - inp, dec) };
  });

  readonly form41Wht = computed(() => {
    const dec = this.decimals();
    const bills = this.book().invoices.filter((d) => d.kind === 'purchase' && d.date >= '2026-10-01');
    const base = sum(bills.map((d) => d.subtotal), dec);
    const wht = sum(bills.map((d, i) => round((d.subtotal * (i % 3 === 0 ? 3 : 1)) / 100, dec)), dec);
    return { count: bills.length, base, wht };
  });

  // Live Saudi Zakat Estimation (2.5%) pulling live GL equity, net profit & net fixed assets
  readonly zakatCalc = computed(() => {
    const dec = this.decimals();
    const rows = ledger(this.book().accounts, this.t.entries(), '', '2026-12-31', '', dec);
    const equity = sum(
      rows.filter((a) => a.code.startsWith('3')).map((a) => a.credit - a.debit),
      dec,
    );
    const netProfit = income(rows, dec).profit;
    const assetsCost = rows.find((a) => a.id === 'assets')?.balance ?? 0;
    const accumDep = rows.find((a) => a.id === 'accum')?.balance ?? 0;
    const netFixedAssets = round(assetsCost - accumDep, dec);
    const eosbProv = rows.find((a) => a.id === 'eosbProvision')?.balance ?? 0;
    const zakatBase = Math.max(0, round(equity + netProfit + eosbProv - netFixedAssets, dec));
    const zakatDue = round(zakatBase * 0.025, dec);
    return { equity, netProfit, eosbProv, netFixedAssets, zakatBase, zakatDue };
  });

  // Kuwait KPIs
  readonly kwSalesCount = computed(() => this.book().invoices.filter((i) => i.kind === 'sale').length);
  readonly kwSalesTotal = computed(() =>
    sum(this.book().invoices.filter((i) => i.kind === 'sale').map((i) => i.total), this.decimals()),
  );
  readonly kwPostedCount = computed(() => this.t.entries().filter((e) => e.status === 'posted').length);
  readonly kwStaffCount = computed(() => this.book().employees.filter((e) => e.active).length);

  editingDoc?: EtaSubmission;
  fixedTaxId = '';
  mappingItem?: Product;
  mappingCode = '';
  mappingTax: 'T1' | 'T4' = 'T1';
  qrDoc?: EtaSubmission;
  qrBase64 = '';

  readonly taxTypes = computed(() => [
    { id: 'T1', name: `T1 · ضريبة قيمة مضافة ${this.vatRate()}%` },
    ...(this.pack().whtEnabled ? [{ id: 'T4', name: 'T4 · خصم وتحصيل 1%/3%' }] : []),
  ]);

  isSaudiVatOk = (vatId: string) => isValidSaudiVat(vatId);

  getDocTlv(d: EtaSubmission): string {
    if (d.zatcaTlv) return d.zatcaTlv;
    const dec = this.decimals();
    const fmt = (n: number) =>
      new Intl.NumberFormat('en-US', {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
        useGrouping: false,
      }).format(n);
    return encodeZatcaTlv({
      sellerName: this.company().name,
      vatNumber: this.company().taxId,
      timestamp: `${d.date}T14:30:00Z`,
      totalWithVat: fmt(d.total),
      vatTotal: fmt(d.vat),
    });
  }

  qrCells = (payload: string) => etaQrCells(payload);
  decodedTlv = () => decodeZatcaTlv(this.qrBase64);

  openQrModal(d: EtaSubmission) {
    this.qrDoc = d;
    this.qrBase64 = this.getDocTlv(d);
    this.modal.set('qr');
  }

  copyTlv() {
    navigator.clipboard?.writeText(this.qrBase64);
    this.t.notify('تم نسخ نص TLV Base64 بنجاح');
  }

  async toggleToken() {
    await this.api.toggleEtaToken();
  }
  async toggleGccReadiness() {
    await this.api.toggleGccVatReadiness();
  }
  async submit(d: EtaSubmission) {
    if (this.isSA()) await this.api.submitToZatca(d.id);
    else await this.api.submitToEta(d.id);
  }
  async cancel(d: EtaSubmission) {
    await this.api.cancelEtaDoc(d.id);
  }
  openFix(d: EtaSubmission) {
    this.editingDoc = d;
    this.fixedTaxId = this.isSA()
      ? d.partyTaxId && isValidSaudiVat(d.partyTaxId)
        ? d.partyTaxId
        : '310123456700003'
      : d.partyTaxId || '421-608-253';
    this.modal.set('fix');
  }
  async resubmit() {
    if (!this.editingDoc) return;
    const ok = this.isSA()
      ? await this.api.submitToZatca(this.editingDoc.id, this.fixedTaxId)
      : await this.api.submitToEta(this.editingDoc.id, this.fixedTaxId);
    if (ok) this.close();
  }
  openMapping(p: Product) {
    this.mappingItem = p;
    this.mappingCode = p.etaCode || `${this.pack().countryCode}-${p.sku}`;
    this.mappingTax = p.taxType || 'T1';
    this.modal.set('map');
  }
  async saveMapping() {
    if (!this.mappingItem) return;
    if (await this.api.updateProductEtaCode(this.mappingItem.sku, this.mappingCode, this.mappingTax))
      this.close();
  }
  downloadJson(d: EtaSubmission) {
    const payload = {
      issuer: { name: this.company().name, taxId: this.company().taxId },
      receiver: { name: d.partyName, taxId: d.partyTaxId },
      documentType: d.docType,
      internalId: d.docNumber,
      uuid: d.uuid,
      dateTimeIssued: d.date,
      netAmount: d.subtotal,
      taxAmount: d.vat,
      totalAmount: d.total,
      currency: this.pack().currencyCode,
      status: d.status,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ETA-${d.docNumber}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    this.t.log('تحميل JSON الفاتورة الإلكترونية', d.docNumber);
  }
  downloadXml(d: EtaSubmission) {
    const tlv = this.getDocTlv(d);
    const xml = generateUbl21Xml(this.company(), d, tlv);
    const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ZATCA-${d.docNumber}.xml`;
    a.click();
    URL.revokeObjectURL(a.href);
    this.t.log('تحميل UBL 2.1 XML لـ ZATCA', d.docNumber);
    this.t.notify(`تم تحميل ZATCA-${d.docNumber}.xml بنجاح`);
  }
  exportZakatCsv() {
    const z = this.zakatCalc();
    this.download(
      'zakat-estimation-2026',
      ['البند', 'المبلغ (' + this.pack().currencyCode + ')'],
      [
        ['حقوق الملكية (3xxx)', z.equity],
        ['صافي الربح للعام (2026)', z.netProfit],
        ['مخصص نهاية الخدمة (2206)', z.eosbProv],
        ['يُخصم: صافي الأصول الثابتة (1401-1402)', -z.netFixedAssets],
        ['الوعاء الزكوي التقديري', z.zakatBase],
        ['الزكاة الشرعية التقديرية (2.5%)', z.zakatDue],
      ],
    );
  }
}
