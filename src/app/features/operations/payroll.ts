import { Component, computed, inject, signal } from '@angular/core';
import { LucideCheckCircle2, LucideDownload, LucideFileText, LucidePlus, LucidePrinter } from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { OperationsApiService } from '../../core/services/operations-api.service';
import { Employee, PayrollLine, PayrollRun } from '../../core/models/accounting.models';
import { amountInArabicWords } from '../../core/utils/invoice-print.util';

@Component({
  standalone: true,
  imports: [...ui, LucideCheckCircle2, LucideDownload, LucideFileText, LucidePlus, LucidePrinter],
  templateUrl: './payroll.html',
})
export class Payroll extends Workspace {
  private readonly api = inject(OperationsApiService);

  readonly tab = signal<'directory' | 'run'>('directory');
  readonly selectedMonth = signal('2026-12');
  paymentAccount: 'bank' | 'bank2' | 'cash' = 'bank';

  readonly isEG = computed(() => this.pack().payrollPack === 'EG_TAX_INSURANCE');
  readonly isSA = computed(() => this.pack().payrollPack === 'SA_GOSI_EOSB');
  readonly isKW = computed(() => this.pack().payrollPack === 'KW_PIFSS_EOSB');
  readonly isGCC = computed(() => !this.isEG());

  readonly insuranceLabel = computed(() =>
    this.isSA() ? 'التأمينات (GOSI)' : this.isKW() ? 'التأمينات (PIFSS)' : 'التأمينات الاجتماعية',
  );
  readonly wpsButtonLabel = computed(() =>
    this.isSA()
      ? 'تصدير ملف حماية الأجور (WPS / مدد)'
      : this.isKW()
        ? 'تصدير ملف الرواتب للبنك (WPS)'
        : 'تصدير CSV',
  );
  readonly nationalityOptions = computed(() => [
    { id: 'local', name: this.isSA() ? 'سعودي (خاضع لـ GOSI 9.75%)' : 'كويتي (خاضع لـ PIFSS 10.5%)' },
    { id: 'expat', name: this.isSA() ? 'مقيم غير سعودي (0% استقطاع موظف)' : 'وافد غير كويتي (0% استقطاع موظف)' },
  ]);

  readonly monthOptions = this.t.periods.map((p) => ({ id: p.id, name: p.name }));
  readonly accountOptions = computed(() => [
    ...this.bankAccountOptions().map((a) => ({ id: a.id, name: a.name })),
    { id: 'cash', name: 'الصندوق الرئيسي (خزينة)' },
  ]);

  readonly activeEmployees = computed(() => this.book().employees.filter((e) => e.active));
  readonly employeeOptions = computed(() =>
    this.activeEmployees().map((e) => ({ id: e.id, code: e.code, name: e.name, hint: e.title })),
  );
  readonly visibleEmployees = computed(() =>
    this.activeEmployees().filter(
      (e) =>
        (this.filter() === 'الكل' || e.center === this.filter()) &&
        this.matches(e.name, e.code, e.title, e.center),
    ),
  );
  readonly totalGrossMonthly = computed(() =>
    this.sum(this.activeEmployees().map((e) => e.basicSalary + e.allowances)),
  );
  readonly totalAdvances = computed(() => this.sum(this.activeEmployees().map((e) => e.activeAdvance)));

  readonly currentRun = computed<PayrollRun | undefined>(() =>
    this.book().payrollRuns.find((r) => r.month === this.selectedMonth()),
  );
  readonly eosbPosted = computed(
    () => this.book().eosbPostedMonths?.includes(this.selectedMonth()) ?? false,
  );
  readonly previewLines = computed<PayrollLine[]>(() => {
    const existing = this.currentRun();
    if (existing) return existing.lines;
    return this.engine.previewPayrollLines();
  });
  readonly runTotals = computed(() => {
    const lines = this.previewLines();
    return {
      gross: this.sum(lines.map((l) => l.gross)),
      insurance: this.sum(lines.map((l) => l.socialInsurance)),
      tax: this.sum(lines.map((l) => l.incomeTax)),
      advances: this.sum(lines.map((l) => l.advanceDeduction)),
      eosb: this.sum(lines.map((l) => l.eosbAccrual ?? 0)),
      net: this.sum(lines.map((l) => l.netSalary)),
    };
  });

  // ---- Modals state ----
  empForm = {
    name: '',
    title: '',
    center: '',
    basicSalary: 10000,
    allowances: 2000,
    socialInsurance: 950,
    incomeTax: 480,
    monthlyDeduction: 0,
    nationality: 'local' as 'local' | 'expat',
    serviceYears: 2,
  };
  advForm = {
    employeeId: '',
    amount: 3000,
    monthlyDeduction: 1000,
    source: 'bank' as 'cash' | 'bank',
    notes: '',
  };
  selectedEmp?: Employee;
  payslip?: PayrollLine;
  payslipMonth = '';

  selectedMonthLabel = computed(
    () => this.t.periods.find((p) => p.id === this.selectedMonth())?.name ?? this.selectedMonth(),
  );
  words = (amount: number) => amountInArabicWords(amount, this.pack().currencyCode);

  natLabel = (n?: 'local' | 'expat') =>
    this.isSA()
      ? n === 'expat'
        ? 'مقيم'
        : 'سعودي'
      : this.isKW()
        ? n === 'expat'
          ? 'وافد'
          : 'كويتي'
        : '';

  netPreview = (e: Employee) => {
    const ded = e.activeAdvance > 0 ? Math.min(e.activeAdvance, e.monthlyDeduction || e.activeAdvance) : 0;
    const tax = this.isEG() ? e.incomeTax : 0;
    return this.round(e.basicSalary + e.allowances - e.socialInsurance - tax - ded);
  };

  formStats() {
    if (this.isEG()) {
      return {
        socialInsurance: this.empForm.socialInsurance || 0,
        incomeTax: this.empForm.incomeTax || 0,
        eosbAccrual: 0,
      };
    }
    return this.engine.computeEmployeePayrollStats(
      this.empForm.basicSalary,
      this.empForm.allowances,
      this.empForm.nationality,
      this.empForm.serviceYears,
      this.pack(),
    );
  }

  openAddEmployee() {
    const defBasic = this.isKW() ? 850 : 10000;
    const defAllow = this.isKW() ? 200 : 2000;
    this.empForm = {
      name: '',
      title: '',
      center: this.book().centers[0] ?? '',
      basicSalary: defBasic,
      allowances: defAllow,
      socialInsurance: this.isEG() ? 950 : 0,
      incomeTax: this.isEG() ? 480 : 0,
      monthlyDeduction: 0,
      nationality: 'local',
      serviceYears: 2,
    };
    this.modal.set('employee');
  }
  async saveEmployee() {
    const stats = this.formStats();
    if (
      await this.api.addEmployee({
        name: this.empForm.name,
        title: this.empForm.title,
        center: this.empForm.center,
        basicSalary: this.empForm.basicSalary,
        allowances: this.empForm.allowances,
        socialInsurance: stats.socialInsurance,
        incomeTax: stats.incomeTax,
        monthlyDeduction: this.empForm.monthlyDeduction,
        nationality: this.empForm.nationality,
        serviceYears: this.empForm.serviceYears,
        eosbAccrual: stats.eosbAccrual,
      })
    )
      this.close();
  }
  openAdvance(emp?: Employee) {
    const target = emp ?? this.activeEmployees()[0];
    this.selectedEmp = target;
    this.advForm = {
      employeeId: target?.id ?? '',
      amount: this.isKW() ? 300 : 3000,
      monthlyDeduction: this.isKW() ? 100 : 1000,
      source: 'bank',
      notes: '',
    };
    this.modal.set('advance');
  }
  async saveAdvance() {
    if (await this.api.issueAdvance(this.advForm)) this.close();
  }
  async postRun() {
    await this.api.postPayrollRun({
      month: this.selectedMonth(),
      monthLabel: this.selectedMonthLabel(),
      paymentAccount: this.paymentAccount,
    });
  }
  async postEosb() {
    await this.api.postEosbAccrual({
      month: this.selectedMonth(),
      monthLabel: this.selectedMonthLabel(),
    });
  }
  openPayslip(line: PayrollLine, monthLabel?: string) {
    this.payslip = line;
    this.payslipMonth = monthLabel ?? this.selectedMonthLabel();
    this.modal.set('payslip');
  }
  openEmpPayslip(e: Employee) {
    const gross = this.round(e.basicSalary + e.allowances);
    const ded = e.activeAdvance > 0 ? Math.min(e.activeAdvance, e.monthlyDeduction || e.activeAdvance) : 0;
    const tax = this.isEG() ? e.incomeTax : 0;
    this.openPayslip(
      {
        employeeId: e.id,
        code: e.code,
        name: e.name,
        title: e.title,
        center: e.center,
        basicSalary: e.basicSalary,
        allowances: e.allowances,
        gross,
        socialInsurance: e.socialInsurance,
        incomeTax: tax,
        advanceDeduction: ded,
        netSalary: this.round(gross - e.socialInsurance - tax - ded),
        nationality: e.nationality,
        eosbAccrual: e.eosbAccrual,
      },
      this.t.selectedPeriod().name,
    );
  }
  csv() {
    const isGcc = this.isGCC();
    const header = isGcc
      ? [
          'Employee Code',
          'Employee Name',
          'Nationality',
          'IBAN/Bank',
          'Basic Salary',
          'Allowances',
          'Deductions (Insurance+Advances)',
          'Net Salary (' + this.pack().currencyCode + ')',
          'Monthly EOSB Accrual',
        ]
      : ['الكود', 'الموظف', 'المسمى', 'الأساسي', 'البدلات', 'الإجمالي', 'التأمينات', 'الضريبة', 'السلفة', 'الصافي'];
    const rows = this.previewLines().map((l) =>
      isGcc
        ? [
            l.code,
            l.name,
            this.natLabel(l.nationality),
            this.primaryBankName(),
            l.basicSalary,
            l.allowances,
            this.round(l.socialInsurance + l.advanceDeduction),
            l.netSalary,
            l.eosbAccrual ?? 0,
          ]
        : [
            l.code,
            l.name,
            l.title,
            l.basicSalary,
            l.allowances,
            l.gross,
            l.socialInsurance,
            l.incomeTax,
            l.advanceDeduction,
            l.netSalary,
          ],
    );
    this.download((isGcc ? 'wps-payroll-' : 'payroll-') + this.selectedMonth(), header, rows);
  }
}
