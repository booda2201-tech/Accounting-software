import { Component, computed, inject, signal } from '@angular/core';
import { LucideCheckCircle2, LucideLock, LucideShieldAlert } from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { OperationsApiService } from '../../core/services/operations-api.service';

@Component({
  standalone: true,
  imports: [...ui, LucideCheckCircle2, LucideLock, LucideShieldAlert],
  templateUrl: './year-end-closing.html',
})
export class YearEndClosing extends Workspace {
  private readonly api = inject(OperationsApiService);

  readonly step = signal(1);
  readonly year = 2026;
  readonly preview = computed(() => this.engine.previewYearEndClose(this.year));
  readonly closedRecord = computed(() =>
    this.book().closedYears.find((y) => y.year === this.year),
  );

  accountName = (id: string) => {
    const a = this.book().accounts.find((x) => x.id === id);
    return a ? `${a.code} · ${a.name}` : id;
  };
  next() {
    this.step.update((s) => Math.min(4, s + 1));
  }
  back() {
    this.step.update((s) => Math.max(1, s - 1));
  }
  async execute() {
    await this.api.executeYearEndClose(this.year);
  }
}
