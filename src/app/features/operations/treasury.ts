import { Component, computed, inject, signal } from '@angular/core';
import { LucideAlertTriangle, LucideArrowLeftRight, LucideCheckCircle2, LucidePlus } from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { OperationsApiService } from '../../core/services/operations-api.service';
import { Cheque, CurrencyCode, Voucher } from '../../core/models/accounting.models';
import { normalize } from '../../core/utils/text.util';
@Component({
  imports: [...ui, LucideAlertTriangle, LucideArrowLeftRight, LucideCheckCircle2, LucidePlus],
  templateUrl: './treasury.html',
  styles: [
    `
      .account {
        width: 100%;
        text-align: start;
      }
      .stats .chosen {
        border-color: var(--accent);
      }
      .link {
        font-size: 13px;
      }
    `,
  ],
})
export class Treasury extends Workspace {
  private readonly api = inject(OperationsApiService);
  tab = signal('الحركات');
  chequeDir = signal<'incoming' | 'outgoing'>('incoming');
  chequeSearch = signal('');
  source = signal('الكل');
  types: Voucher['type'][] = ['قبض', 'صرف', 'تحويل'];
  account = 'cash';
  chequeStatus = this.opts(['تحت التحصيل', 'مُحصّل', 'مرتد']);
  chequeFilters = computed(() =>
    this.chequeDir() === 'incoming'
      ? ['الكل', 'في الحافظة', 'تحت التحصيل', 'مُحصّل', 'مُظهّر', 'مرتد']
      : ['الكل', 'صادر', 'مصروف من البنك'],
  );
  balanceOptions = computed(() =>
    this.balances().map((a) => ({ id: a.id, name: a.name, hint: this.money(a.balance) })),
  );
  customerOptions = computed(() =>
    this.book().parties.filter((p) => !p.vendor).map((p) => ({ id: p.id, name: p.name })),
  );
  vendorOptions = computed(() =>
    this.book().parties.filter((p) => p.vendor).map((p) => ({ id: p.id, name: p.name })),
  );
  filteredCheques = computed(() => {
    const q = normalize(this.chequeSearch().trim());
    return this.book().cheques.filter((c) => {
      if (c.direction !== this.chequeDir()) return false;
      if (this.filter() !== 'الكل' && c.status !== this.filter()) return false;
      if (!q) return true;
      return normalize([c.number, c.party, c.bankName, c.endorsedTo ?? ''].join(' ')).includes(q);
    });
  });
  pagedCheques = computed(() => this.paginate(this.filteredCheques()));
  dueSoonCheques = computed(() => {
    const now = Date.parse('2026-12-29');
    return this.book().cheques.filter((c) => {
      if (['مُحصّل', 'مُظهّر', 'مصروف من البنك', 'مرتد'].includes(c.status)) return false;
      const diff = (Date.parse(c.due) - now) / 86400000;
      return diff >= -1 && diff <= 7;
    });
  });
  chequeForm = { number: '', bankName: '', partyId: '', due: '2027-01-10', amount: 0 };
  selectedCheque?: Cheque;
  endorseVendorId = '';
  amount = 0;
  description = '';
  type: Voucher['type'] = 'قبض';
  currency: CurrencyCode = 'EGP';
  currencyOptions = computed(() =>
    this.book().currencies.map((c) => ({
      id: c.code,
      code: c.code,
      name: c.name,
      hint: c.isBase ? 'أساسية' : `1 = ${c.rate} ${this.symbol()}`,
    })),
  );
  activeRate = () => this.book().currencies.find((c) => c.code === this.currency)?.rate ?? 1;
  convertedAmount = () => this.round((this.amount || 0) * this.activeRate());
  balances = computed(() =>
    this.t.accounts().filter((a) => a.id === 'cash' || a.id === 'bank' || a.id === 'bank2'),
  );
  total = computed(() => this.sum(this.balances().map((a) => a.balance)));
  visible = computed(() =>
    this.book().vouchers.filter(
      (v) =>
        (this.source() === 'الكل' || v.type === 'تحويل' || v.account === this.source()) &&
        (this.filter() === 'الكل' || v.type === this.filter()) &&
        this.matches(v.number, v.description),
    ),
  );
  pagedVouchers = computed(() => this.paginate(this.visible()));
  override reset() {
    super.reset();
    this.source.set('الكل');
    this.tab.set('الحركات');
    this.chequeSearch.set('');
  }
  open(type: Voucher['type']) {
    this.type = type;
    this.account = this.source() === 'الكل' ? 'cash' : this.source();
    this.amount = 0;
    this.currency = this.pack().currencyCode;
    this.description = type === 'تحويل' ? 'تحويل بين البنك والصندوق' : '';
    this.modal.set('voucher');
  }
  save() {
    if (
      this.engine.voucher(
        this.type,
        this.account,
        this.amount,
        this.description,
        undefined,
        this.currency,
        this.activeRate(),
      )
    )
      this.reset();
  }
  change(number: string, status: string) {
    this.t.save(
      { cheques: this.book().cheques.map((c) => (c.number === number ? { ...c, status: status as Cheque['status'] } : c)) },
      'تحديث حالة الشيك · ' + status,
      number,
    );
  }
  openCheque(dir: 'incoming' | 'outgoing') {
    const list = dir === 'incoming' ? this.customerOptions() : this.vendorOptions();
    this.chequeForm = {
      number: (dir === 'incoming' ? 'CH-IN-' : 'CH-OUT-') + (910 + this.book().cheques.length),
      bankName: this.pack().primaryBankNameAr,
      partyId: list[0]?.id ?? '',
      due: '2027-01-10',
      amount: 0,
    };
    this.modal.set(dir === 'incoming' ? 'receive-cheque' : 'issue-cheque');
  }
  async saveCheque(dir: 'incoming' | 'outgoing') {
    const ok =
      dir === 'incoming'
        ? await this.api.receiveCheque(this.chequeForm)
        : await this.api.issueOutgoingCheque(this.chequeForm);
    if (ok) this.close();
  }
  async deposit(c: Cheque) {
    await this.api.depositCheque(c.id, 'bank');
  }
  openEndorse(c: Cheque) {
    this.selectedCheque = c;
    this.endorseVendorId = this.vendorOptions()[0]?.id ?? '';
    this.modal.set('endorse');
  }
  async confirmEndorse() {
    if (!this.selectedCheque) return;
    if (await this.api.endorseCheque(this.selectedCheque.id, this.endorseVendorId)) this.close();
  }
  async collect(c: Cheque) {
    await this.api.collectCheque(c.id);
  }
  async bounce(c: Cheque) {
    await this.api.bounceCheque(c.id);
  }
  async clearOut(c: Cheque) {
    await this.api.clearOutgoingCheque(c.id);
  }
}
