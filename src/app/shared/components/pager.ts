import { Component, computed, input, output } from '@angular/core';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';

@Component({
  selector: 'app-pager',
  standalone: true,
  imports: [LucideChevronLeft, LucideChevronRight],
  template: `
    @if (total() > 0) {
      <div class="pager no-print">
        <span class="pager-info">
          عرض <b>{{ start() }}–{{ end() }}</b> من أصل <b>{{ total() }}</b> {{ label() }}
        </span>
        @if (totalPages() > 1) {
          <div class="pager-nav">
            <button
              type="button"
              class="pager-btn"
              aria-label="السابق"
              [disabled]="current() <= 1"
              (click)="pageChange.emit(current() - 1)"
            >
              <svg lucideChevronRight [size]="15" aria-hidden="true"></svg>
            </button>
            @for (n of pages(); track n) {
              <button
                type="button"
                class="pager-page"
                [class.active]="n === current()"
                (click)="pageChange.emit(n)"
              >
                {{ n }}
              </button>
            }
            <button
              type="button"
              class="pager-btn"
              aria-label="التالي"
              [disabled]="current() >= totalPages()"
              (click)="pageChange.emit(current() + 1)"
            >
              <svg lucideChevronLeft [size]="15" aria-hidden="true"></svg>
            </button>
          </div>
        }
      </div>
    }
  `,
})
export class Pager {
  total = input.required<number>();
  page = input.required<number>();
  pageSize = input(10);
  label = input('سجل');
  pageChange = output<number>();

  totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  current = computed(() => Math.max(1, Math.min(this.page(), this.totalPages())));
  start = computed(() => (this.total() ? (this.current() - 1) * this.pageSize() + 1 : 0));
  end = computed(() => Math.min(this.current() * this.pageSize(), this.total()));
  pages = computed(() => {
    const tp = this.totalPages();
    if (tp <= 7) return Array.from({ length: tp }, (_, i) => i + 1);
    const cur = this.current();
    let s = Math.max(1, cur - 3);
    const e = Math.min(tp, s + 6);
    s = Math.max(1, e - 6);
    return Array.from({ length: e - s + 1 }, (_, i) => s + i);
  });
}
