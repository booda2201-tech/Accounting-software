import { Component, computed, signal } from '@angular/core';
import { Workspace, ui } from '../../shared/workspace';
import { ledger, history, income, sum, round } from '../../core/services/ledger';
import { linkedSignal } from '@angular/core';
type Report = { columns: string[]; rows: (string | number)[][]; footer: (string | number)[] };
@Component({
  imports: [...ui],
  templateUrl: './reports.html',
  styles: [
    `
      .totals {
        background: var(--gold-tint);
        color: var(--accent);
        font-weight: 700;
      }
      .button-row label {
        max-width: 100%;
      }
    `,
  ],
})
export class Reports extends Workspace {
  tabs = computed(() => [
    'ميزان المراجعة',
    'قائمة الدخل',
    'الميزانية العمومية',
    'كشف حساب',
    this.vatRate() > 0 ? `إقرار ضريبة القيمة المضافة (${this.vatRate()}%)` : 'ملخص الضريبة (0%)',
    'قائمة التدفقات النقدية',
    'أعمار الديون التفصيلي',
    this.pack().whtEnabled
      ? 'نموذج 41 (الخصم والتحصيل)'
      : this.pack().zakatEnabled
        ? 'تقدير الزكاة الشرعية (2.5%)'
        : 'ملخص الامتثال التجاري (KW)',
    'كارت الصنف وتقييم المخزون',
  ]);
  tab = signal(0);
  account = signal('cash');
  agingSide = signal<'sale' | 'purchase'>('sale');
  whtQuarter = signal('Q4');
  sku = signal('ALL');
  readonly agingOptions = [
    { id: 'sale', name: 'العملاء (AR)' },
    { id: 'purchase', name: 'الموردون (AP)' },
  ];
  readonly quarterOptions = [
    { id: 'Q1', name: 'الربع الأول (يناير - مارس)' },
    { id: 'Q2', name: 'الربع الثاني (أبريل - يونيو)' },
    { id: 'Q3', name: 'الربع الثالث (يوليو - سبتمبر)' },
    { id: 'Q4', name: 'الربع الرابع (أكتوبر - ديسمبر)' },
  ];
  readonly skuChoices = computed(() => [
    { id: 'ALL', code: 'ALL', name: 'جميع الأصناف (تقييم المخزون)' },
    ...this.book().products.map((p) => ({
      id: p.sku,
      code: p.sku,
      name: p.name,
      hint: p.qty + ' وحدة',
    })),
  ]);
  accountChoices = computed(() =>
    this.t.accounts().map((a) => ({ id: a.id, code: a.code, name: a.name })),
  );
  from = linkedSignal(() => this.t.periodId() + '-01');
  to = linkedSignal(
    () =>
      this.t.periodId() + '-' + new Date(2026, Number(this.t.periodId().slice(-2)), 0).getDate(),
  );
  rows = computed(() => ledger(this.book().accounts, this.t.entries(), this.from(), this.to(), '', this.decimals()));
  end = computed(() => ledger(this.book().accounts, this.t.entries(), '', this.to(), '', this.decimals()));
  profit = computed(() => income(this.rows(), this.decimals()));
  vat = computed(() => this.round(this.balance('vat') - this.balance('input')));
  balance(id: string) {
    return this.rows().find((r) => r.id === id)?.balance ?? 0;
  }
  override reset() {
    super.reset();
    this.account.set('cash');
    this.sku.set('ALL');
  }
  choose(i: number) {
    this.tab.set(i);
    this.search.set('');
    this.filter.set('الكل');
    this.page.set(1);
    this.t.log('عرض تقرير', this.tabs()[i]);
  }
  reportFilters = computed<string[]>(() => {
    switch (this.tab()) {
      case 0:
        return ['الكل', 'حسابات بأرصدة', 'الأصول', 'الالتزامات', 'حقوق الملكية', 'الإيرادات', 'المصروفات'];
      case 1:
        return ['الكل', 'إيرادات', 'مصروفات'];
      case 2:
        return ['الكل', 'الأصول', 'الالتزامات', 'حقوق الملكية'];
      case 6:
        return ['الكل', 'عليهم رصيد', 'متأخرون'];
      case 8:
        return this.sku() === 'ALL' ? ['الكل', 'رصيد نشط', 'مخزون منخفض'] : [];
      default:
        return [];
    }
  });
  filteredRows = computed(() => {
    const r = this.report();
    const f = this.filter();
    const tab = this.tab();
    const prefixMap: Record<string, string> = {
      الأصول: '1',
      الالتزامات: '2',
      'حقوق الملكية': '3',
      الإيرادات: '4',
      المصروفات: '5',
    };
    return r.rows.filter((row) => {
      if (f !== 'الكل') {
        if (tab === 0) {
          if (f === 'حسابات بأرصدة') {
            if (!(Number(row[2]) > 0 || Number(row[3]) > 0 || Number(row[4]) > 0 || Number(row[5]) > 0))
              return false;
          } else if (prefixMap[f] && !String(row[0]).startsWith(prefixMap[f])) {
            return false;
          }
        } else if (tab === 1) {
          if (row[0] !== f) return false;
        } else if (tab === 2) {
          if (!String(row[0]).includes(f)) return false;
        } else if (tab === 6) {
          if (f === 'عليهم رصيد' && !(Number(row[6]) > 0)) return false;
          if (
            f === 'متأخرون' &&
            !(Number(row[2]) + Number(row[3]) + Number(row[4]) + Number(row[5]) > 0)
          )
            return false;
        } else if (tab === 8 && this.sku() === 'ALL') {
          if (f === 'رصيد نشط' && !(Number(row[3]) > 0)) return false;
          if (f === 'مخزون منخفض') {
            const p = this.book().products.find((item) => item.sku === row[0]);
            if (!p || p.qty > p.minimum) return false;
          }
        }
      }
      return this.matches(...row);
    });
  });
  inPage(index: number): boolean {
    const total = this.filteredRows().length;
    const max = Math.max(1, Math.ceil(total / this.pageSize));
    const cur = Math.max(1, Math.min(this.page(), max));
    const start = (cur - 1) * this.pageSize;
    return index >= start && index < start + this.pageSize;
  }
  report = computed<Report>(() => {
    const rows = this.rows(),
      end = this.end();
    switch (this.tab()) {
      case 1: {
        const p = this.profit();
        return {
          columns: ['المجموعة', 'الحساب', 'القيمة'],
          rows: rows
            .filter((a) => /^[45]/.test(a.code))
            .map((a) => [
              a.code[0] === '4' ? 'إيرادات' : 'مصروفات',
              a.code + ' · ' + a.name,
              a.code[0] === '4' ? this.round(a.credit - a.debit) : this.round(a.debit - a.credit),
            ]),
          footer: ['صافي الربح', 'هامش ' + p.margin + '%', p.profit],
        };
      }
      case 2: {
        const groups = ['الأصول', 'الالتزامات', 'حقوق الملكية'];
        const total = (n: string) =>
          this.sum(
            end
              .filter((a) => a.code.startsWith(n))
              .map((a) => (n === '1' ? a.debit - a.credit : a.credit - a.debit)),
          );
        const result = income(end, this.decimals()).profit;
        return {
          columns: ['التصنيف', 'الحساب', 'الرصيد'],
          rows: [
            ...end
              .filter((a) => /^[123]/.test(a.code))
              .map((a) => [
                groups[+a.code[0] - 1],
                a.name,
                this.round(a.code[0] === '1' ? a.debit - a.credit : a.credit - a.debit),
              ]),
            ['حقوق الملكية', 'نتيجة الأعمال التراكمية', result],
            ['إجمالي الأصول', '', total('1')],
            ['الالتزامات وحقوق الملكية', '', this.sum([total('2'), total('3'), result])],
          ],
          footer: ['فرق الميزانية', '', this.round(total('1') - total('2') - total('3') - result)],
        };
      }
      case 3: {
        const a = end.find((r) => r.id === this.account()) ?? end[0],
          sign = a.nature === 'debit' ? 1 : -1;
        const movements = history(this.t.entries(), [a.id], this.from(), this.to())
          .reverse()
          .sort((a, b) => a.date.localeCompare(b.date));
        let running = this.round(a.balance - this.balance(a.id));
        const opening = running;
        return {
          columns: ['التاريخ', 'المستند', 'البيان', 'مدين', 'دائن', 'الرصيد'],
          rows: [
            [this.from(), a.code, 'رصيد افتتاحي', 0, 0, opening],
            ...movements.map((m) => [
              m.date,
              m.ref || m.number,
              m.description,
              m.debit,
              m.credit,
              (running = this.round(running + sign * (m.debit - m.credit))),
            ]),
          ],
          footer: ['رصيد ختامي', '', a.name, '', '', a.balance],
        };
      }
      case 4: {
        return {
          columns: ['البند', 'وعاء الضريبة', 'الضريبة'],
          rows: [
            ['ضريبة المخرجات · المبيعات', this.balance('sales'), this.balance('vat')],
            [
              'ضريبة المدخلات · المشتريات',
              this.sum(
                this.book()
                  .invoices.filter(
                    (d) => d.kind === 'purchase' && d.date >= this.from() && d.date <= this.to(),
                  )
                  .map((d) => d.subtotal),
              ),
              this.balance('input'),
            ],
          ],
          footer: ['صافي ضريبة القيمة المضافة', this.vat() < 0 ? 'رصيد دائن' : 'مستحق', this.vat()],
        };
      }
      case 5: {
        // Cash Flow Statement (Indirect Method)
        const netProfit = income(rows, this.decimals()).profit;
        const dep = rows.find((a) => a.id === 'dep')?.debit ?? 0;
        const arChange = this.round(-((rows.find((a) => a.id === 'ar')?.debit ?? 0) - (rows.find((a) => a.id === 'ar')?.credit ?? 0)));
        const invChange = this.round(-((rows.find((a) => a.id === 'inventory')?.debit ?? 0) - (rows.find((a) => a.id === 'inventory')?.credit ?? 0)));
        const apChange = this.round((rows.find((a) => a.id === 'ap')?.credit ?? 0) - (rows.find((a) => a.id === 'ap')?.debit ?? 0));
        const operating = this.sum([netProfit, dep, arChange, invChange, apChange]);
        const assetsDelta = this.round(-((rows.find((a) => a.id === 'assets')?.debit ?? 0) - (rows.find((a) => a.id === 'assets')?.credit ?? 0)));
        const investing = assetsDelta;
        const capitalDelta = this.round((rows.find((a) => a.id === 'capital')?.credit ?? 0) - (rows.find((a) => a.id === 'capital')?.debit ?? 0));
        const financing = capitalDelta;
        const netChange = this.sum([operating, investing, financing]);
        const endCash = this.sum(
          end.filter((a) => a.id === 'cash' || a.id === 'bank' || a.id === 'bank2').map((a) => a.balance),
        );
        return {
          columns: ['النشاط', 'البند', `المبلغ (${this.symbol()})`],
          rows: [
            ['أنشطة تشغيلية', 'صافي الربح للفترة', netProfit],
            ['أنشطة تشغيلية', 'تسوية غير نقدية · إهلاك الأصول', dep],
            ['أنشطة تشغيلية', 'التغير في العملاء (المدينون)', arChange],
            ['أنشطة تشغيلية', 'التغير في المخزون السلعي', invChange],
            ['أنشطة تشغيلية', 'التغير في الموردين (الدائنون)', apChange],
            ['أنشطة تشغيلية', 'صافي التدفق من الأنشطة التشغيلية', operating],
            ['أنشطة استثمارية', 'شراء / استبعاد أصول ثابتة', investing],
            ['أنشطة تمويلية', 'التغير في رأس المال وحقوق الملكية', financing],
            ['ملخص النقدية', 'صافي التغير في النقدية خلال الفترة', netChange],
          ],
          footer: ['الرصيد الختامي للنقدية والبنوك', 'الصندوق + ' + this.primaryBankName(), endCash],
        };
      }
      case 6: {
        // Detailed AR / AP Aging across 5 buckets
        const side = this.agingSide();
        const isVendor = side === 'purchase';
        const parties = this.book().parties.filter((p) => p.vendor === isVendor);
        const refDate = Date.parse(this.to() || '2026-12-29');
        const rowsData = parties.map((p) => {
          const buckets = [0, 0, 0, 0, 0];
          for (const d of this.book().invoices) {
            if (d.kind !== side || d.partyId !== p.id) continue;
            const rem = this.round(d.total - d.paid);
            if (rem <= 0) continue;
            const days = Math.floor((refDate - Date.parse(d.dueDate)) / 86400000);
            const idx = days <= 0 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : days <= 90 ? 3 : 4;
            buckets[idx] = this.round(buckets[idx] + rem);
          }
          return [p.name, buckets[0], buckets[1], buckets[2], buckets[3], buckets[4], this.sum(buckets)];
        });
        const colSum = (ci: number) => this.sum(rowsData.map((r) => r[ci] as number));
        return {
          columns: [isVendor ? 'المورد' : 'العميل', 'حالي', '1-30 يوم', '31-60 يوم', '61-90 يوم', '+90 يوم', 'الإجمالي'],
          rows: rowsData,
          footer: ['الإجمالي', colSum(1), colSum(2), colSum(3), colSum(4), colSum(5), colSum(6)],
        };
      }
      case 7: {
        const d = this.decimals();
        if (this.pack().zakatEnabled) {
          const equity = sum(
            end.filter((a) => a.code.startsWith('3')).map((a) => a.credit - a.debit),
            d,
          );
          const netProfit = income(end, d).profit;
          const eosb = end.find((a) => a.id === 'eosbProvision')?.balance ?? 0;
          const netAssets = round(
            (end.find((a) => a.id === 'assets')?.balance ?? 0) -
              (end.find((a) => a.id === 'accum')?.balance ?? 0),
            d,
          );
          const zakatBase = Math.max(0, round(equity + netProfit + eosb - netAssets, d));
          const zakat = round(zakatBase * 0.025, d);
          return {
            columns: ['البند الزكوي', 'التصنيف', `المبلغ (${this.symbol()})`],
            rows: [
              ['حقوق الملكية (3xxx)', 'مصادر أموال', equity],
              ['صافي الربح التراكمي', 'مصادر أموال', netProfit],
              ['مخصص مكافأة نهاية الخدمة (2206)', 'التزامات طويلة الأجل', eosb],
              ['صافي الأصول الثابتة (1401-1402)', 'حسميات', -netAssets],
              ['الوعاء الزكوي التقديري', 'صافي الوعاء', zakatBase],
            ],
            footer: ['الزكاة الشرعية التقديرية (2.5%)', 'ZATCA', zakat],
          };
        }
        if (!this.pack().whtEnabled) {
          const sales = this.book().invoices.filter((x) => x.kind === 'sale');
          return {
            columns: ['البند', 'العدد / النسبة', `المبلغ (${this.symbol()})`],
            rows: [
              ['إجمالي الفواتير التجارية ثنائية اللغة', `${sales.length} فاتورة`, sum(sales.map((x) => x.total), d)],
              ['ضريبة القيمة المضافة الحالية', '0%', 0],
              ['مخصص نهاية الخدمة (2206)', 'EOSB', end.find((a) => a.id === 'eosbProvision')?.balance ?? 0],
            ],
            footer: ['حالة الامتثال', 'جاهز للضريبة الخليجية', 0],
          };
        }
        // Egyptian WHT Form 41 (نموذج 41)
        const qRanges: Record<string, [string, string]> = {
          Q1: ['2026-01-01', '2026-03-31'],
          Q2: ['2026-04-01', '2026-06-30'],
          Q3: ['2026-07-01', '2026-09-30'],
          Q4: ['2026-10-01', '2026-12-31'],
        };
        const [qFrom, qTo] = qRanges[this.whtQuarter()] ?? qRanges['Q4'];
        const partyMap = new Map(this.book().parties.map((p) => [p.id, p]));
        const bills = this.book().invoices.filter(
          (x) => x.kind === 'purchase' && x.date >= qFrom && x.date <= qTo,
        );
        const rowsData = bills.map((x, i) => {
          const vendor = partyMap.get(x.partyId);
          const rate = i % 3 === 0 ? 3 : 1;
          const tax = round((x.subtotal * rate) / 100, d);
          return [
            x.number,
            vendor?.name ?? '—',
            vendor?.taxId ?? '—',
            rate === 1 ? 'توريدات (1%)' : 'خدمات (3%)',
            x.subtotal,
            tax,
          ];
        });
        return {
          columns: ['رقم الفاتورة', 'المورد', this.pack().taxIdLabelAr, 'نوع التعامل / النسبة', 'الوعاء الخاضع', 'قيمة الخصم'],
          rows: rowsData,
          footer: [
            'الإجمالي · نموذج 41',
            this.whtQuarter() + ' 2026',
            '',
            '',
            sum(rowsData.map((r) => r[4] as number), d),
            sum(rowsData.map((r) => r[5] as number), d),
          ],
        };
      }
      case 8: {
        // Stock Card & Weighted Average Inventory Valuation
        const chosenSku = this.sku();
        if (chosenSku === 'ALL') {
          const rowsData = this.book().products.map((p) => [
            p.sku,
            p.name,
            p.warehouse,
            p.qty,
            p.price,
            this.round(p.qty * p.price),
          ]);
          return {
            columns: ['الكود', 'الصنف', 'المخزن', 'الرصيد', 'متوسط التكلفة', 'قيمة المخزون'],
            rows: rowsData,
            footer: [
              'إجمالي تقييم المخزون',
              this.book().products.length + ' صنف',
              '',
              this.sum(rowsData.map((r) => r[3] as number)),
              '',
              this.sum(rowsData.map((r) => r[5] as number)),
            ],
          };
        }
        const prod = this.book().products.find((p) => p.sku === chosenSku) ?? this.book().products[0];
        const moves: { date: string; ref: string; type: string; inQty: number; outQty: number; cost: number }[] = [];
        for (const d of this.book().invoices) {
          if (d.kind === 'quote') continue;
          for (const it of d.items) {
            if (it.name === prod.name) {
              moves.push({
                date: d.date,
                ref: d.number,
                type: d.kind === 'purchase' ? 'وارد (مشتريات)' : 'منصرف (مبيعات)',
                inQty: d.kind === 'purchase' ? it.qty : 0,
                outQty: d.kind === 'sale' ? it.qty : 0,
                cost: d.kind === 'purchase' ? it.price : prod.price,
              });
            }
          }
        }
        for (const n of this.book().returnNotes) {
          for (const it of n.items) {
            if (it.name === prod.name) {
              moves.push({
                date: n.date,
                ref: n.number,
                type: n.kind === 'credit' ? 'وارد (مرتجع بيع)' : 'منصرف (مرتجع شراء)',
                inQty: n.kind === 'credit' ? it.qty : 0,
                outQty: n.kind === 'debit' ? it.qty : 0,
                cost: prod.price,
              });
            }
          }
        }
        moves.sort((a, b) => a.date.localeCompare(b.date));
        const netMoves = this.sum(moves.map((m) => m.inQty - m.outQty));
        let running = Math.max(0, prod.qty - netMoves);
        const rowsData: (string | number)[][] = [
          ['2026-01-01', 'OPEN', 'رصيد افتتاحي', running, 0, prod.price, running],
          ...moves.map((m) => {
            running = Math.max(0, running + m.inQty - m.outQty);
            return [m.date, m.ref, m.type, m.inQty, m.outQty, m.cost, running];
          }),
        ];
        return {
          columns: ['التاريخ', 'المستند', 'نوع الحركة', 'وارد', 'منصرف', 'متوسط التكلفة', 'الرصيد'],
          rows: rowsData,
          footer: ['التقييم الحالي', prod.sku, prod.name, '', '', prod.price, this.round(prod.qty * prod.price)],
        };
      }
      default: {
        const side = (d: number) => Math.max(this.round(d), 0);
        return {
          columns: ['الرمز', 'الحساب', 'حركة مدين', 'حركة دائن', 'رصيد مدين', 'رصيد دائن'],
          rows: rows.map((a, i) => [
            a.code,
            a.name,
            a.debit,
            a.credit,
            side(end[i].debit - end[i].credit),
            side(end[i].credit - end[i].debit),
          ]),
          footer: [
            'الإجمالي',
            '',
            this.sum(rows.map((a) => a.debit)),
            this.sum(rows.map((a) => a.credit)),
            this.sum(end.map((a) => side(a.debit - a.credit))),
            this.sum(end.map((a) => side(a.credit - a.debit))),
          ],
        };
      }
    }
  });
  formatCell(v: number | string) {
    return typeof v === 'number' ? this.money(v) : v;
  }
  export() {
    const r = this.report();
    this.download(this.tabs()[this.tab()] + '-' + this.from() + '-' + this.to(), r.columns, [
      ...this.filteredRows(),
      r.footer,
    ]);
  }
}
