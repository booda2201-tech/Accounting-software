import { Component, computed, signal } from '@angular/core';
import {
  LucideChevronDown,
  LucideLandmark,
  LucideReceipt,
  LucideScale,
  LucideSearch,
  LucideShieldCheck,
  LucideTrendingUp,
} from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { Account } from '../../core/models/accounting.models';
import { history, income, ledger } from '../../core/services/ledger';
@Component({
  imports: [
    ...ui,
    LucideChevronDown,
    LucideLandmark,
    LucideReceipt,
    LucideScale,
    LucideSearch,
    LucideShieldCheck,
    LucideTrendingUp,
  ],
  templateUrl: './accounts.html',
  styles: [
    `
      .coa-head-actions {
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }
      .coa-toggle-all {
        height: 28px;
        padding: 0 10px;
        border-radius: 8px;
        font-size: 11.5px;
        font-weight: 600;
        color: var(--text-secondary);
        background: var(--bg-surface-subtle);
        border: 1px solid var(--border-subtle);
        transition:
          color 0.16s,
          border-color 0.16s,
          background-color 0.16s;
      }
      .coa-toggle-all:hover {
        color: var(--accent);
        border-color: var(--focus-ring);
        background: var(--gold-tint);
      }
      .coa-search {
        position: relative;
        display: flex;
        align-items: center;
        margin-bottom: 12px;
      }
      .coa-search svg {
        position: absolute;
        inset-inline-start: 12px;
        color: var(--text-muted);
        pointer-events: none;
      }
      .coa-search input {
        width: 100%;
        height: 40px;
        padding-inline-start: 38px;
        padding-inline-end: 12px;
        border-radius: 10px;
        background: var(--bg-surface-subtle);
      }
      .coa-groups {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .coa-group {
        border-radius: 13px;
        border: 1px solid transparent;
        padding: 0;
        transition:
          background-color 0.2s,
          border-color 0.2s,
          box-shadow 0.2s,
          padding 0.2s;
      }
      .coa-group.is-open {
        background: rgba(255, 255, 255, 0.025);
        border-color: rgba(255, 255, 255, 0.07);
        padding: 4px;
      }
      :host-context([data-theme='light']) .coa-group.is-open {
        background: rgba(248, 250, 252, 0.9);
        border-color: #e4e8f0;
        box-shadow: 0 2px 10px rgba(15, 23, 42, 0.035);
      }
      .coa-toggle {
        position: relative;
        width: 100%;
        display: flex;
        align-items: center;
        gap: 10px;
        height: 44px;
        padding: 0 10px;
        border-radius: 10px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--text-secondary);
        font-size: 13.5px;
        font-weight: 600;
        text-align: start;
        cursor: pointer;
        transition:
          background-color 0.16s,
          border-color 0.16s,
          color 0.16s;
      }
      .coa-toggle:hover,
      .coa-toggle:focus-visible {
        background: rgba(255, 255, 255, 0.045);
        color: var(--text-primary);
        outline: none;
      }
      :host-context([data-theme='light']) .coa-toggle:hover,
      :host-context([data-theme='light']) .coa-toggle:focus-visible {
        background: rgba(15, 23, 42, 0.04);
      }
      .coa-toggle.open {
        color: var(--text-primary);
      }
      .coa-toggle.open .coa-ic {
        background: var(--gold-tint);
        border-color: rgba(229, 185, 76, 0.3);
        color: var(--accent);
      }
      .coa-toggle.has-active:not(.open) {
        color: #f8e3a3;
        background: linear-gradient(90deg, rgba(229, 185, 76, 0.03), rgba(229, 185, 76, 0.14));
        border-color: rgba(229, 185, 76, 0.22);
      }
      :host-context([data-theme='light']) .coa-toggle.has-active:not(.open) {
        color: #0f172a;
        background: linear-gradient(90deg, rgba(229, 185, 76, 0.05), rgba(229, 185, 76, 0.18));
      }
      .coa-toggle.has-active:not(.open) .coa-ic {
        background: var(--gold-tint);
        border-color: rgba(229, 185, 76, 0.34);
        color: var(--accent);
      }
      .coa-toggle.has-active:not(.open)::after,
      .coa-leaf.chosen::after {
        content: '';
        position: absolute;
        inset-inline-start: 0;
        top: 50%;
        transform: translateY(-50%);
        width: 3px;
        height: 18px;
        border-radius: 99px;
        background: #e5b94c;
        box-shadow: 0 0 8px rgba(229, 185, 76, 0.5);
      }
      :host-context([data-theme='light']) .coa-toggle.has-active:not(.open)::after,
      :host-context([data-theme='light']) .coa-leaf.chosen::after {
        background: #c8962e;
      }
      .coa-ic {
        width: 28px;
        height: 28px;
        flex: none;
        border-radius: 8px;
        display: grid;
        place-items: center;
        background: rgba(255, 255, 255, 0.045);
        border: 1px solid rgba(255, 255, 255, 0.06);
        color: var(--text-muted);
        transition:
          background-color 0.16s,
          border-color 0.16s,
          color 0.16s;
      }
      :host-context([data-theme='light']) .coa-ic {
        background: #f1f5f9;
        border-color: rgba(226, 232, 240, 0.9);
        color: #475569;
      }
      .coa-title {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .coa-num {
        font-size: 11px;
        font-weight: 700;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        color: var(--text-muted);
        margin-inline-end: 6px;
      }
      .coa-count {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 22px;
        height: 20px;
        padding: 0 7px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        background: var(--bg-surface-subtle);
        border: 1px solid var(--border-subtle);
        color: var(--text-muted);
      }
      .coa-chevron {
        flex: none;
        color: var(--text-muted);
        transform: rotate(90deg);
        transition: transform 0.22s var(--ease-out);
      }
      :host-context([dir='ltr']) .coa-chevron {
        transform: rotate(-90deg);
      }
      .coa-toggle.open .coa-chevron,
      .coa-sub-toggle.open .coa-chevron {
        transform: rotate(0deg);
      }
      .coa-collapse {
        display: grid;
        grid-template-rows: 0fr;
        opacity: 0;
        transition:
          grid-template-rows 0.24s var(--ease-out),
          opacity 0.18s ease;
      }
      .coa-collapse.open {
        grid-template-rows: 1fr;
        opacity: 1;
      }
      .coa-items {
        overflow: hidden;
        min-height: 0;
      }
      .coa-items.nested {
        margin-inline-start: 22px;
        padding-inline-start: 10px;
        border-inline-start: 1.5px solid color-mix(in srgb, var(--accent) 24%, var(--border-subtle));
        margin-top: 3px;
        padding-bottom: 3px;
      }
      .coa-sub-toggle {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 7px;
        height: 34px;
        padding: 0 8px;
        margin-top: 2px;
        border-radius: 8px;
        border: 0;
        background: transparent;
        color: var(--text-secondary);
        font-size: 12.5px;
        font-weight: 600;
        text-align: start;
        cursor: pointer;
        transition:
          background-color 0.15s,
          color 0.15s;
      }
      .coa-sub-toggle:hover {
        background: rgba(255, 255, 255, 0.04);
        color: var(--text-primary);
      }
      :host-context([data-theme='light']) .coa-sub-toggle:hover {
        background: rgba(15, 23, 42, 0.04);
      }
      .coa-sub-code {
        font-size: 11px;
        font-weight: 700;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        color: var(--accent);
        background: var(--gold-tint);
        padding: 1px 6px;
        border-radius: 5px;
      }
      .coa-sub-name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .coa-sub-count {
        font-size: 11px;
        color: var(--text-muted);
        font-variant-numeric: tabular-nums;
      }
      .coa-sub-items {
        margin-inline-start: 14px;
        padding-inline-start: 8px;
        border-inline-start: 1px solid var(--border-subtle);
      }
      .coa-leaf {
        position: relative;
        width: 100%;
        display: flex;
        align-items: center;
        gap: 8px;
        height: 35px;
        padding: 0 10px;
        margin-bottom: 1px;
        border-radius: 8px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--text-secondary);
        font-size: 13px;
        text-align: start;
        cursor: pointer;
        transition:
          background-color 0.15s,
          color 0.15s,
          border-color 0.15s;
      }
      .coa-leaf:hover {
        background: rgba(255, 255, 255, 0.04);
        color: var(--text-primary);
      }
      :host-context([data-theme='light']) .coa-leaf:hover {
        background: rgba(15, 23, 42, 0.04);
      }
      .coa-leaf.chosen {
        color: #f8e3a3;
        font-weight: 600;
        background: linear-gradient(90deg, rgba(229, 185, 76, 0.03), rgba(229, 185, 76, 0.14));
        border-color: rgba(229, 185, 76, 0.18);
      }
      :host-context([data-theme='light']) .coa-leaf.chosen {
        color: #0f172a;
        background: linear-gradient(90deg, rgba(229, 185, 76, 0.05), rgba(229, 185, 76, 0.18));
        border-color: rgba(200, 150, 46, 0.24);
      }
      .coa-code {
        flex: none;
        font-size: 11px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        color: var(--text-muted);
      }
      .coa-leaf.chosen .coa-code {
        color: var(--accent);
      }
      .coa-leaf-name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .coa-bal {
        flex: none;
        font-size: 11.5px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        color: var(--text-muted);
      }
      .coa-leaf.chosen .coa-bal {
        color: var(--accent);
      }
      .detail {
        animation: enterSheet 0.25s ease-out;
        grid-column: 1;
        grid-row: 1;
      }
      .tree-layout > section:first-child {
        grid-column: 2;
        max-height: max(340px, calc(100dvh - 215px));
        overflow-y: auto;
      }
      .workspace .tree-layout {
        grid-template-columns: 1.15fr 1fr;
      }
      @media (max-width: 850px) {
        .workspace .tree-layout {
          grid-template-columns: 1fr;
        }
        .tree-layout > section:first-child {
          grid-column: 1;
          max-height: 395px;
          overflow: auto;
        }
        .detail {
          grid-row: auto;
        }
      }
    `,
  ],
})
export class Accounts extends Workspace {
  groups = ['الأصول', 'الالتزامات', 'حقوق الملكية', 'الإيرادات', 'المصروفات'];
  parentOptions = computed(() =>
    this.groups.map((g, i) => ({ id: String(i + 1), name: `${i + 1}- ${g}` })),
  );
  natureOptions = [
    { id: 'debit', name: 'مدين' },
    { id: 'credit', name: 'دائن' },
  ];
  active = signal('cash');
  expanded = signal(['1']);
  selected = computed(
    () => this.t.accounts().find((a) => a.id === this.active()) ?? this.t.accounts()[0],
  );
  movements = computed(() => history(this.t.entries(), [this.selected().id]).slice(0, 8));
  centers = computed(() =>
    this.book().centers.map((name) => ({
      name,
      ...income(ledger(this.book().accounts, this.t.entries(), '', '9999', name)),
    })),
  );
  filteredCenters = computed(() =>
    this.centers().filter((c) => this.matches(c.name)),
  );
  pagedCenters = computed(() => this.paginate(this.filteredCenters()));
  centerTotal = computed(() =>
    income(
      ledger(
        this.book().accounts,
        this.t.entries().map((e) => ({ ...e, lines: e.lines.filter((l) => l.costCenterId) })),
      ),
    ),
  );
  branches(list: Account[]) {
    const names: Record<string, string> = {
      '11': 'النقدية وما في حكمها',
      '12': 'الأرصدة المدينة',
      '13': 'المخزون',
      '14': 'الأصول طويلة الأجل',
      '21': 'الدائنون',
      '22': 'الضرائب المستحقة',
      '31': 'رأس المال',
      '41': 'إيرادات النشاط',
      '42': 'إيرادات متنوعة',
      '51': 'تكلفة المبيعات',
      '52': 'المصروفات التشغيلية',
    };
    return Array.from(new Set(list.map((a) => a.code.slice(0, 2)))).map((code) => ({
      code,
      name: names[code] ?? 'حسابات فرعية',
      children: list.filter((a) => a.code.startsWith(code)),
    }));
  }
  collapsed = signal<string[]>([]);
  fold(code: string) {
    this.collapsed.update((ids) =>
      ids.includes(code) ? ids.filter((c) => c !== code) : [...ids, code],
    );
  }
  accounts(prefix: string) {
    return this.t
      .accounts()
      .filter((a) => a.code.startsWith(prefix) && this.matches(a.name, a.code))
      .sort((a, b) => a.code.localeCompare(b.code));
  }
  parent = '1';
  code = '';
  name = '';
  nature: Account['nature'] = 'debit';
  override reset() {
    super.reset();
    this.active.set('cash');
    this.collapsed.set([]);
    this.expanded.set(['1']);
  }
  isGroupOpen = (id: string) => this.expanded().includes(id) || !!this.search().trim();
  isBranchOpen = (code: string) => !this.collapsed().includes(code) || !!this.search().trim();
  groupHasSelected = (id: string) => this.selected().code.startsWith(id);
  toggleAllGroups() {
    if (this.expanded().length >= 5) {
      this.expanded.set([]);
    } else {
      this.expanded.set(['1', '2', '3', '4', '5']);
      this.collapsed.set([]);
    }
  }
  toggle(id: string) {
    this.expanded.update((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));
  }
  open() {
    this.name = '';
    this.parent = this.selected().code[0];
    this.suggest();
    this.modal.set('new');
  }
  suggest() {
    this.code = String(
      Math.max(
        ...this.t
          .accounts()
          .filter((a) => a.code.startsWith(this.parent))
          .map((a) => Number(a.code)),
        Number(this.parent) * 1000,
      ) + 1,
    );
    this.nature = ['1', '5'].includes(this.parent) ? 'debit' : 'credit';
  }
  save() {
    const b = this.book(),
      name = this.name.trim();
    if (!name) return this.engine.reject('أدخل الاسم');
    if (this.kind === 'centers') {
      if (b.centers.includes(name)) return this.engine.reject('المركز مسجل بالفعل');
      this.t.save({ centers: [name, ...b.centers] }, 'تمت إضافة مركز تكلفة', name);
    } else {
      if (
        !/^\d{4,8}$/.test(this.code) ||
        !this.code.startsWith(this.parent) ||
        b.accounts.some((a) => a.code === this.code)
      )
        return this.engine.reject('أدخل رمزاً فريداً يبدأ برقم المجموعة');
      const account: Account = {
        id: crypto.randomUUID(),
        name,
        code: this.code,
        nature: this.nature,
        balance: 0,
        parentId: this.parent,
      };
      this.t.save({ accounts: [...b.accounts, account] }, 'تمت إضافة الحساب', name);
      this.active.set(account.id);
      this.collapsed.set([]);
      requestAnimationFrame(() =>
        document.querySelector('.coa-leaf.chosen')?.scrollIntoView({ block: 'nearest' }),
      );
      this.search.set('');
      if (!this.expanded().includes(this.parent)) this.toggle(this.parent);
    }
    this.close();
    return true;
  }
  select(a: Account) {
    this.active.set(a.id);
    this.t.log('عرض حساب', a.name);
  }
}
