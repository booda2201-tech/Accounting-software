import { Component, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LucideCheckCircle2, LucideEye, LucidePlus, LucidePrinter } from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { OperationsApiService } from '../../core/services/operations-api.service';
import { Invoice, LineItem, PurchaseOrder, ReturnNote } from '../../core/models/accounting.models';
import { amounts } from '../../core/services/ledger';
import {
  amountInArabicWords,
  commercialRegister,
  etaQrCells,
  etaUuid,
} from '../../core/utils/invoice-print.util';

@Component({
  standalone: true,
  imports: [...ui, LucideCheckCircle2, LucideEye, LucidePlus, LucidePrinter],
  templateUrl: './orders-returns.html',
})
export class OrdersReturns extends Workspace {
  private readonly api = inject(OperationsApiService);

  readonly isPo = this.kind === 'po';
  readonly isCredit = this.kind === 'credit';
  readonly noteKind: 'credit' | 'debit' = this.isCredit ? 'credit' : 'debit';
  readonly action = this.isPo
    ? 'أمر شراء جديد'
    : this.isCredit
      ? 'إشعار دائن جديد'
      : 'إشعار مدين جديد';

  readonly poFilters = ['الكل', 'مسودة', 'بانتظار الاعتماد', 'معتمد', 'تم التحويل'];

  // ---- Options ----
  readonly vendorOptions = computed(() =>
    this.book()
      .parties.filter((p) => p.vendor)
      .map((p) => ({ id: p.id, name: p.name, hint: p.phone })),
  );
  readonly productOptions = computed(() =>
    this.book().products.map((p) => ({
      id: p.name,
      code: p.sku,
      name: p.name,
      hint: this.money(p.price),
    })),
  );
  readonly sourceInvoices = computed(() =>
    this.book().invoices.filter((d) => d.kind === (this.isCredit ? 'sale' : 'purchase')),
  );
  readonly sourceInvoiceOptions = computed(() =>
    this.sourceInvoices().map((d) => ({
      id: d.id,
      code: d.number,
      name: this.partyName(d.partyId),
      hint: this.moneyFull(d.total),
    })),
  );

  // ---- PO Lists & KPIs ----
  readonly visiblePos = computed(() =>
    this.book().purchaseOrders.filter(
      (p) =>
        (this.filter() === 'الكل' || p.status === this.filter()) &&
        this.matches(p.number, this.partyName(p.partyId), p.center),
    ),
  );
  readonly pagedPos = computed(() => this.paginate(this.visiblePos()));
  readonly poTotal = computed(() => this.sum(this.book().purchaseOrders.map((p) => p.total)));
  readonly poPending = computed(
    () => this.book().purchaseOrders.filter((p) => p.status === 'بانتظار الاعتماد').length,
  );
  readonly poApproved = computed(
    () => this.book().purchaseOrders.filter((p) => p.status === 'معتمد').length,
  );
  readonly poConverted = computed(
    () => this.book().purchaseOrders.filter((p) => p.status === 'تم التحويل').length,
  );

  // ---- Return Notes Lists & KPIs ----
  readonly notes = computed(() =>
    this.book().returnNotes.filter((n) => n.kind === this.noteKind),
  );
  readonly visibleNotes = computed(() =>
    this.notes().filter((n) =>
      this.matches(n.number, n.invoiceNumber, this.partyName(n.partyId), n.reason),
    ),
  );
  readonly pagedNotes = computed(() => this.paginate(this.visibleNotes()));
  readonly notesTotal = computed(() => this.sum(this.notes().map((n) => n.total)));
  readonly notesVat = computed(() => this.sum(this.notes().map((n) => n.vat)));

  // ---- Forms ----
  poForm = {
    partyId: '',
    center: '',
    expectedDate: '',
    notes: '',
    items: [] as LineItem[],
  };
  retForm = {
    invoiceId: '',
    reason: '',
    items: [] as LineItem[],
  };
  selectedPo?: PurchaseOrder;
  selectedNote?: ReturnNote;

  constructor() {
    super();
    if (!this.isPo) {
      this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
        const invoiceId = params.get('invoiceId');
        if (invoiceId && this.sourceInvoices().some((i) => i.id === invoiceId)) {
          this.openReturn(invoiceId);
        }
      });
    }
  }

  partyName = (id: string) => this.book().parties.find((p) => p.id === id)?.name ?? '—';
  partyObj = (id: string) => this.book().parties.find((p) => p.id === id);
  calcAmounts = (items: LineItem[]) => amounts(items, this.vatRate(), this.decimals());
  lineVat = (i: LineItem) =>
    this.vatRate() > 0 ? this.round(i.qty * i.price * (this.vatRate() / 100)) : 0;
  lineTotal = (i: LineItem) => this.round(i.qty * i.price + this.lineVat(i));
  words = (amount: number) => amountInArabicWords(amount, this.pack().currencyCode);
  commercialReg = () => commercialRegister(this.company().id);
  noteUuid = (n: ReturnNote) => etaUuid(this.company().id, n.number);
  noteQr = (n: ReturnNote) =>
    etaQrCells([this.company().name, this.company().taxId, n.number, n.date, n.total, n.vat].join('|'));

  open() {
    if (this.isPo) {
      this.poForm = {
        partyId: this.vendorOptions()[0]?.id ?? '',
        center: this.book().centers[0] ?? '',
        expectedDate: this.t.date(),
        notes: '',
        items: [{ name: '', qty: 1, price: 0 }],
      };
      this.modal.set('po');
    } else {
      this.openReturn(this.sourceInvoices()[0]?.id ?? '');
    }
  }
  openReturn(invoiceId: string) {
    this.retForm = { invoiceId, reason: '', items: [] };
    this.loadInvoiceItems(invoiceId);
    this.modal.set('return');
  }
  loadInvoiceItems(invoiceId: string) {
    const inv: Invoice | undefined = this.sourceInvoices().find((d) => d.id === invoiceId);
    this.retForm.invoiceId = invoiceId;
    this.retForm.items = inv ? inv.items.map((i) => ({ ...i })) : [];
  }
  fillProductPrice(item: LineItem) {
    const p = this.book().products.find((x) => x.name === item.name);
    if (p) item.price = p.price;
  }
  addPoLine() {
    this.poForm.items.push({ name: '', qty: 1, price: 0 });
  }
  async savePo() {
    if (await this.api.createPurchaseOrder(this.poForm)) this.close();
  }
  async approvePo(po: PurchaseOrder) {
    await this.api.approvePurchaseOrder(po.id);
  }
  async convertPo(po: PurchaseOrder) {
    await this.api.convertPurchaseOrder(po.id);
  }
  previewPo(po: PurchaseOrder) {
    this.selectedPo = po;
    this.modal.set('po-preview');
  }
  async saveReturn() {
    if (
      await this.api.issueReturnNote(this.noteKind, {
        invoiceId: this.retForm.invoiceId,
        items: this.retForm.items,
        reason: this.retForm.reason,
      })
    ) {
      this.close();
    }
  }
  previewNote(n: ReturnNote) {
    this.selectedNote = n;
    this.modal.set('note-preview');
  }
  printNote(n: ReturnNote) {
    this.previewNote(n);
    setTimeout(() => this.print(n.number), 300);
  }
  csv() {
    if (this.isPo) {
      this.download(
        'purchase-orders',
        ['الرقم', 'المورد', 'التاريخ', 'الاستلام المتوقع', 'الإجمالي', 'الحالة'],
        this.visiblePos().map((p) => [
          p.number,
          this.partyName(p.partyId),
          p.date,
          p.expectedDate,
          p.total,
          p.status,
        ]),
      );
      return;
    }
    this.download(
      this.isCredit ? 'credit-notes' : 'debit-notes',
      ['الرقم', 'الفاتورة الأصلية', 'الجهة', 'التاريخ', 'السبب', 'الضريبة', 'الإجمالي'],
      this.visibleNotes().map((n) => [
        n.number,
        n.invoiceNumber,
        this.partyName(n.partyId),
        n.date,
        n.reason,
        n.vat,
        n.total,
      ]),
    );
  }
}
