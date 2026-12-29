import { entry } from '../../core/services/ledger';
import { exportCsv } from '../../core/utils/export.util';
import { normalize } from '../../core/utils/text.util';
import {
  LucideChevronLeft,
  LucideChevronRight,
  LucideEye,
  LucidePencil,
  LucideSearch,
  LucideUndo2,
} from '@lucide/angular';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';

import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { TenantService } from '../../core/services/tenant.service';
import { AccountingEngineService } from '../../core/services/accounting-engine.service';
import { JournalEntry } from '../../core/models/accounting.models';
import { JournalPicker } from '../../shared/components/journal-picker';
import { JournalDetails } from './journal-details';
import { MizanMoneyPipe } from '../../shared/pipes/mizan-money.pipe';
import { stepForDecimals } from '../../core/utils/money.util';

@Component({
  standalone: true,
  selector: 'app-journal',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    JournalPicker,
    JournalDetails,
    MizanMoneyPipe,
    LucideChevronLeft,
    LucideChevronRight,
    LucideEye,
    LucidePencil,
    LucideSearch,
    LucideUndo2,
  ],
  templateUrl: './journal.html',
  styleUrl: './journal.scss',
})
export class Journal {
  tenants = inject(TenantService);
  engine = inject(AccountingEngineService);
  fb = inject(FormBuilder).nonNullable;
  readonly moneyStep = computed(() => stepForDecimals(this.tenants.decimals()));
  editing = signal<JournalEntry | null>(null);
  detail = signal<JournalEntry | null>(null);
  readonly pageSize = 10;
  readonly query = signal('');
  readonly statusFilter = signal<'all' | 'posted' | 'draft' | 'reversed'>('all');
  readonly statusTabs = [
    { id: 'all' as const, label: 'الكل' },
    { id: 'posted' as const, label: 'مُرحّل' },
    { id: 'draft' as const, label: 'مسودة' },
    { id: 'reversed' as const, label: 'معكوس' },
  ];
  readonly page = signal(1);
  readonly filteredEntries = computed(() => {
    const status = this.statusFilter();
    const terms = normalize(this.query()).trim().split(/\s+/).filter(Boolean);
    return this.tenants.entries().filter((e) => {
      if (status !== 'all' && e.status !== status) return false;
      if (!terms.length) return true;
      const hay = normalize([e.number, e.reference, e.description, e.date].join(' '));
      return terms.every((t) => hay.includes(t));
    });
  });
  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredEntries().length / this.pageSize)),
  );
  readonly currentPage = computed(() => Math.min(this.page(), this.totalPages()));
  readonly pagedEntries = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.filteredEntries().slice(start, start + this.pageSize);
  });
  readonly rangeStart = computed(() =>
    this.filteredEntries().length ? (this.currentPage() - 1) * this.pageSize + 1 : 0,
  );
  readonly rangeEnd = computed(() =>
    Math.min(this.currentPage() * this.pageSize, this.filteredEntries().length),
  );
  readonly pages = computed(() => Array.from({ length: this.totalPages() }, (_, i) => i + 1));
  setQuery(value: string) {
    this.query.set(value);
    this.page.set(1);
  }
  setStatus(status: 'all' | 'posted' | 'draft' | 'reversed') {
    this.statusFilter.set(status);
    this.page.set(1);
  }
  goToPage(n: number) {
    this.page.set(Math.max(1, Math.min(n, this.totalPages())));
  }
  readonly accountOptions = computed(() =>
    this.tenants
      .accounts()
      .slice()
      .sort((a, b) => a.code.localeCompare(b.code)),
  );
  readonly centerOptions = computed(() => [
    { id: '', name: 'بدون تخصيص' },
    ...this.tenants.book().centers.map((name) => ({ id: name, name })),
  ]);
  journal = this.fb.group({
    date: ['2026-12-29', Validators.required],
    center: [''],
    reference: [''],
    description: [''],
    lines: this.fb.array([
      this.fb.group({
        accountId: ['ar'],
        description: ['أصل أو طرف مدين'],
        debit: [10000],
        credit: [0],
      }),
      this.fb.group({
        accountId: ['sales'],
        description: ['إيراد الطرف الدائن'],
        debit: [0],
        credit: [10000],
      }),
    ]),
  });
  constructor() {
    effect(() => {
      const date = this.tenants.date();
      this.tenants.selectedTenantId();
      untracked(() => {
        this.journal.reset();
        while (this.lines.length > 2) this.lines.removeAt(this.lines.length - 1);
        this.journal.controls.date.setValue(date);
        this.detail.set(null);
        this.editing.set(null);
        this.query.set('');
        this.statusFilter.set('all');
        this.page.set(1);
      });
    });
  }
  readonly lines = this.journal.controls.lines;
  private readonly lineValues = toSignal(
    this.lines.valueChanges.pipe(map(() => this.lines.getRawValue())),
    { initialValue: this.lines.getRawValue() },
  );
  readonly totals = computed(() => this.engine.summarize(this.lineValues()));
  addLine() {
    this.lines.push(
      this.fb.group({ accountId: ['ar'], description: [''], debit: [0], credit: [0] }),
    );
  }
  removeLine(i: number) {
    if (this.lines.length > 2) this.lines.removeAt(i);
  }

  editDraft(draft: JournalEntry) {
    this.editing.set(draft);
    while (this.lines.length < draft.lines.length) this.addLine();
    while (this.lines.length > draft.lines.length) this.lines.removeAt(this.lines.length - 1);
    this.journal.patchValue({ ...draft, center: draft.lines[0]?.costCenterId || '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  newEntry() {
    this.editing.set(null);
    this.journal.reset({ date: this.tenants.date() });
    while (this.lines.length > 2) this.lines.removeAt(this.lines.length - 1);
    this.lines.controls.forEach((l) => l.patchValue({ debit: 0, credit: 0, description: '' }));
    this.tenants.notify('القيد الجديد جاهز للإدخال');
  }
  build(): JournalEntry {
    const raw = this.journal.getRawValue();
    const previous = this.editing();
    return {
      ...entry(
        this.tenants.entries().length,
        raw.date,
        raw.reference,
        raw.description || 'قيد يومية',
        raw.lines.map((l) => ({
          ...l,
          debit: l.debit || 0,
          credit: l.credit || 0,
          costCenterId: raw.center,
        })),
      ),
      manual: true,
      ...(previous ? { id: previous.id, number: previous.number } : {}),
    };
  }
  postDraft() {
    if (this.engine.post(this.build())) this.newEntrySilently();
  }
  newEntrySilently() {
    this.editing.set(null);
    this.lines.controls.forEach((l) => l.patchValue({ debit: 0, credit: 0 }));
    this.journal.patchValue({ reference: '', description: '' });
  }
  saveDraft() {
    const draft = this.build();
    draft.status = 'draft';
    this.tenants.save(
      { entries: [draft, ...this.tenants.entries().filter((e) => e.id !== draft.id)] },
      'تم حفظ القيد كمسودة',
      draft.number,
    );
    this.newEntrySilently();
  }
  exportCsv() {
    exportCsv(
      'journal',
      ['رقم', 'مرجع', 'تاريخ', 'البيان', 'الحالة', 'مدين', 'دائن'],
      this.tenants
        .entries()
        .map((e) => [
          e.number,
          e.reference,
          e.date,
          e.description,
          e.status,
          this.engine.summarize(e.lines).totalDebit,
          this.engine.summarize(e.lines).totalCredit,
        ]),
    );
    this.tenants.log('تصدير CSV', 'القيود اليومية');
  }
}
