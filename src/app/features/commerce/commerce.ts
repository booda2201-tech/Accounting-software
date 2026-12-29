import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { LucideEye, LucideFileText, LucideMessageCircle, LucidePrinter, LucideRotateCcw } from '@lucide/angular';
import { WhatsappModal } from '../../shared/components/whatsapp-modal';
import { Workspace, ui } from '../../shared/workspace';
import { Invoice, Party, LineItem, CurrencyCode } from '../../core/models/accounting.models';
import { amounts, status } from '../../core/services/ledger';
import {
  amountInArabicWords,
  amountInEnglishWords,
  commercialRegister,
  etaQrCells,
  etaUuid,
  zatcaUuid,
} from '../../core/utils/invoice-print.util';
import { encodeZatcaTlv } from '../../core/utils/zatca-tlv.util';

@Component({
  imports: [...ui, WhatsappModal, LucideEye, LucideFileText, LucideMessageCircle, LucidePrinter, LucideRotateCcw],
  templateUrl: './commerce.html',
  styles: [
    `
      .item {
        display: grid;
        grid-template-columns: minmax(0, 2fr) minmax(0, 0.9fr) minmax(0, 0.65fr) minmax(0, 0.95fr) 36px;
        align-items: end;
        gap: 8px;
      }
      .uom-hint {
        grid-column: 1 / -1;
        font-size: 11.5px;
        color: #38bdf8;
        margin-top: -4px;
      }
      .item .close {
        height: 42px;
      }
      .invoice-head {
        padding-block: 20px;
        border-block: 1px solid var(--border-strong);
      }
      .bi-toggle {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 12.5px;
        font-weight: 600;
        color: var(--text-secondary);
      }
      @media (max-width: 520px) {
        .item {
          grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 36px;
        }
        .item label:first-child {
          grid-column: 1/-1;
        }
      }
    `,
  ],
})
export class Commerce extends Workspace {
  private readonly router = inject(Router);
  vendor = ['purchase', 'vendors'].includes(this.kind);
  directory = ['customers', 'vendors'].includes(this.kind);
  quote = this.kind === 'quote';
  action = this.directory
    ? this.vendor
      ? 'إضافة مورد'
      : 'إضافة عميل'
    : this.quote
      ? 'عرض سعر جديد'
      : this.vendor
        ? 'فاتورة مشتريات جديدة'
        : 'فاتورة مبيعات جديدة';

  parties = computed(() => this.book().parties.filter((p) => p.vendor === this.vendor));
  docs = computed(() =>
    this.book().invoices.filter(
      (d) => d.kind === (this.directory ? (this.vendor ? 'purchase' : 'sale') : this.kind),
    ),
  );
  gross = computed(() => this.sum(this.docs().map((d) => d.total)));
  paid = computed(() => this.sum(this.docs().map((d) => d.paid)));
  due = computed(() =>
    this.sum(
      this.docs()
        .filter((d) => !d.converted)
        .map((d) => d.total - d.paid),
    ),
  );
  visible = computed(() =>
    this.docs().filter(
      (d) =>
        (this.filter() === 'الكل' || status(d) === this.filter()) &&
        this.matches(d.number, this.party(d.partyId).name, ...d.items.map((i) => i.name)),
    ),
  );
  filters = this.quote
    ? ['الكل', 'ساري', 'تم التحويل']
    : ['الكل', 'مرحلة', 'مدفوعة', 'سداد جزئي', 'متأخرة'];

  bilingualInvoice = signal(false);

  party = (id: string) => this.book().parties.find((p) => p.id === id)!;
  status = status;
  items: LineItem[] = [];
  partyId = '';
  center = '';
  warehouseId = 'wh-main';
  currency: CurrencyCode = 'EGP';
  sellableWarehouseOptions = computed(() =>
    (this.book().warehouses ?? [])
      .filter((w) => w.isSellable)
      .map((w) => ({ id: w.id, code: w.code, name: w.name })),
  );
  currencyOptions = computed(() =>
    this.book().currencies.map((c) => ({
      id: c.code,
      code: c.code,
      name: c.name,
      hint: c.isBase ? 'العملة الأساسية' : `1 ${c.code} = ${c.rate} ${this.symbol()}`,
    })),
  );
  activeRate = () => this.book().currencies.find((c) => c.code === this.currency)?.rate ?? 1;
  account = 'bank';
  settleOptions = computed(() => [
    ...this.bankAccountOptions().map((a) => ({ id: a.id, name: a.name })),
    { id: 'cash', name: 'الصندوق الرئيسي' },
  ]);
  partyOptions = computed(() =>
    this.parties().map((p) => ({ id: p.id, name: p.name, hint: p.phone })),
  );
  productOptions = computed(() =>
    this.book().products.map((p) => ({ id: p.name, code: p.sku, name: p.name, hint: this.money(p.price) })),
  );
  waOpen = signal(false);
  waPhone = signal('');
  waHeading = signal('إرسال تذكير عبر واتساب');
  waMessage = signal('');

  constructor() {
    super();
    effect(() => {
      const p = this.pack();
      untracked(() => {
        this.currency = p.currencyCode;
        this.bilingualInvoice.set(p.bilingualInvoiceDefault);
      });
    });
  }

  openInvoiceWa(d: Invoice) {
    const p = this.party(d.partyId);
    const rem = this.round(d.total - d.paid);
    this.waHeading.set('تذكير سداد واتساب · ' + d.number);
    this.waPhone.set(p.phone);
    this.waMessage.set(
      `السلام عليكم أ/ ${p.name}،\nتحية طيبة من ${this.company().name}.\nنود تذكيركم بأن الفاتورة رقم ${d.number} بتاريخ استحقاق ${d.dueDate} متبقٍ عليها مبلغ ${this.moneyFull(rem)}.\nشاكرين حسن تعاونكم معنا.`,
    );
    this.waOpen.set(true);
  }
  openStatementWa(p: Party) {
    this.waHeading.set('إرسال كشف حساب واتساب · ' + p.name);
    this.waPhone.set(p.phone);
    this.waMessage.set(
      `السلام عليكم أ/ ${p.name}،\nتحية طيبة من ${this.company().name}.\nمرفق ملخص كشف حسابكم حتى تاريخ ${this.t.date()}، الرصيد المستحق الحالي: ${this.moneyFull(this.balance(p))}.\nلأي استفسار يسعدنا تواصلكم.`,
    );
    this.waOpen.set(true);
  }
  openReturn(d: Invoice) {
    this.router.navigate([this.vendor ? '/purchases/debit-notes' : '/sales/credit-notes'], {
      queryParams: { invoiceId: d.id },
    });
  }
  printDoc(d: Invoice) {
    this.preview(d);
    setTimeout(() => this.print(d.number), 300);
  }
  commercialReg = () => commercialRegister(this.company().id);
  docUuid = (d: Invoice) =>
    this.pack().eInvoicingProvider === 'ZATCA'
      ? zatcaUuid(this.company().id, d.number)
      : etaUuid(this.company().id, d.number);
  docZatcaTlv = (d: Invoice) => {
    const dec = this.decimals();
    const raw = (n: number) =>
      new Intl.NumberFormat('en-US', {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
        useGrouping: false,
      }).format(n);
    return encodeZatcaTlv({
      sellerName: this.company().name,
      vatNumber: this.company().taxId,
      timestamp: `${d.date}T14:30:00Z`,
      totalWithVat: raw(d.total),
      vatTotal: raw(d.vat),
    });
  };
  docQr = (d: Invoice) =>
    etaQrCells(
      this.pack().eInvoicingProvider === 'ZATCA'
        ? this.docZatcaTlv(d)
        : [this.company().name, this.company().taxId, d.number, d.date, d.total, d.vat].join('|'),
    );
  words = (amount: number) => amountInArabicWords(amount, this.pack().currencyCode);
  wordsEn = (amount: number) => amountInEnglishWords(amount, this.pack().currencyCode);
  lineVat = (i: LineItem) =>
    this.vatRate() > 0 ? this.round(i.qty * i.price * (this.vatRate() / 100)) : 0;
  lineTotal = (i: LineItem) => this.round(i.qty * i.price + this.lineVat(i));
  paymentTerms = (d: Invoice) => {
    const diff = Math.round((Date.parse(d.dueDate) - Date.parse(d.date)) / 86400000);
    return diff > 0 ? 'آجل ' + diff + ' يوماً' : 'نقدي عند الاستلام';
  };
  docHeadingAr = () => {
    if (this.quote) return 'عرض سعر';
    if (this.vendor) return 'فاتورة مشتريات';
    return this.vatRate() === 0 ? 'فاتورة تجارية' : 'فاتورة ضريبية';
  };
  docHeadingEn = () => {
    if (this.quote) return 'QUOTATION';
    if (this.vendor) return 'PURCHASE BILL';
    return this.vatRate() === 0 ? 'COMMERCIAL INVOICE' : 'TAX INVOICE';
  };
  invoiceNote = () => {
    if (this.pack().countryCode === 'SA') {
      return `الأسعار تشمل ضريبة القيمة المضافة ${this.vatRate()}% وفق لوائح هيئة الزكاة والضريبة والجمارك (ZATCA) بالمملكة العربية السعودية. / Prices include ${this.vatRate()}% VAT per ZATCA regulations.`;
    }
    if (this.pack().countryCode === 'KW') {
      return 'فاتورة تجارية خالية من ضريبة القيمة المضافة (0%) وفق النظام المالي لدولة الكويت. / Commercial invoice exempt from VAT (0%) under Kuwait regulations.';
    }
    return `الأسعار شاملة ضريبة القيمة المضافة ${this.vatRate()}% وفقاً لأحكام قانون الضريبة المصري. يُرجى مراجعة البنود عند الاستلام.`;
  };

  amount = 0;
  selected?: Invoice;
  client?: Party;
  person!: Party;

  total() {
    return amounts(this.items, this.vatRate(), this.decimals());
  }
  balance(p: Party) {
    return this.sum(
      this.docs()
        .filter((d) => d.partyId === p.id)
        .map((d) => d.total - d.paid),
    );
  }
  statement(p: Party) {
    const rows = this.docs()
      .filter((d) => d.partyId === p.id)
      .flatMap((d) => [
        { date: d.date, ref: d.number, amount: d.total },
        ...this.book()
          .vouchers.filter((v) => v.invoiceId === d.id)
          .map((v) => ({ date: v.date, ref: v.number, amount: -v.amount })),
      ])
      .sort((a, b) => a.date.localeCompare(b.date));
    let balance = 0;
    return rows.map((r) => ({ ...r, balance: (balance = this.round(balance + r.amount)) }));
  }
  override reset() {
    super.reset();
    this.client = undefined;
    this.selected = undefined;
  }
  open() {
    this.person = {
      id: crypto.randomUUID(),
      name: '',
      phone: '',
      taxId: '',
      limit: this.pack().countryCode === 'KW' ? 10000 : 100000,
      vendor: this.vendor,
    };
    this.partyId = this.parties()[0].id;
    this.center = this.book().centers[0];
    this.warehouseId = this.sellableWarehouseOptions()[0]?.id ?? 'wh-main';
    this.currency = this.pack().currencyCode;
    this.items = [];
    this.addLine();
    this.modal.set('add');
  }
  addLine() {
    this.items.push({ name: '', price: 0, qty: 1, uomFactor: 1 });
  }
  productByName(name: string) {
    return this.book().products.find((p) => p.name === name);
  }
  price(item: LineItem) {
    const p = this.productByName(item.name);
    if (p) {
      item.sku = p.sku;
      item.uom = p.baseUom || 'قطعة';
      item.uomFactor = 1;
      item.warehouseId = this.warehouseId;
      const basePrice = this.vendor ? p.price : (p.salePrice ?? this.round(p.price * 1.32));
      item.price = this.round(basePrice);
    } else {
      item.sku = undefined;
      item.uom = undefined;
      item.uomFactor = 1;
    }
  }
  onLineUomChange(item: LineItem, uomLabel: string) {
    const p = this.productByName(item.name);
    if (!p) return;
    const isSec = !!p.secondaryUom && uomLabel === p.secondaryUom;
    const factor = isSec ? (p.uomFactor ?? 1) : 1;
    item.uom = isSec ? p.secondaryUom : (p.baseUom || 'قطعة');
    item.uomFactor = factor;
    const basePrice = this.vendor ? p.price : (p.salePrice ?? this.round(p.price * 1.32));
    item.price = this.round(basePrice * factor);
  }
  save() {
    if (this.directory) {
      const p = this.person;
      if (!p.name.trim() || !p.phone.trim() || !p.taxId.trim() || !(p.limit >= 0))
        return this.engine.reject('أكمل بيانات جهة التعامل');
      if (this.parties().some((other) => other.taxId === p.taxId))
        return this.engine.reject('الرقم الضريبي مسجل بالفعل');
      this.t.save(
        { parties: [p, ...this.book().parties] },
        this.action,
        p.name,
        'تم حفظ بيانات ' + p.name,
      );
    } else if (
      !this.engine.issue(
        this.kind as Invoice['kind'],
        this.partyId,
        this.items,
        this.center,
        undefined,
        this.currency,
        this.activeRate(),
        this.warehouseId,
      )
    )
      return false;
    this.reset();
    return true;
  }
  convert(doc: Invoice) {
    if (this.engine.issue('sale', doc.partyId, doc.items, doc.center, doc)) this.reset();
  }
  preview(d: Invoice) {
    this.selected = d;
    this.amount = this.round(d.total - d.paid);
    this.account = 'bank';
    this.bilingualInvoice.set(this.pack().bilingualInvoiceDefault);
    this.modal.set('preview');
    this.t.log('معاينة مستند', d.number);
  }
  show(p: Party) {
    this.client = p;
    this.modal.set('statement');
    this.t.log('كشف حساب', p.name);
  }
  collect() {
    if (this.engine.pay(this.selected!.id, this.amount, this.account)) this.reset();
  }
  csv() {
    if (this.directory)
      this.download(
        this.title,
        ['الاسم', 'الهاتف', this.pack().taxIdLabelAr, 'الحد', 'الرصيد'],
        this.parties()
          .filter((p) => this.matches(p.name, p.phone, p.taxId))
          .map((p) => [p.name, p.phone, p.taxId, p.limit, this.balance(p)]),
      );
    else
      this.download(
        this.title,
        ['الرقم', 'الاسم', 'التاريخ', 'الإجمالي', 'الضريبة', 'المدفوع', 'الحالة'],
        this.visible().map((d) => [
          d.number,
          this.party(d.partyId).name,
          d.date,
          d.total,
          d.vat,
          d.paid,
          status(d),
        ]),
      );
  }
}
