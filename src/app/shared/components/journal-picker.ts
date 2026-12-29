import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnDestroy,
  booleanAttribute,
  computed,
  forwardRef,
  inject,
  input,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { LucideCheck, LucideChevronDown, LucideLayers, LucideSearch } from '@lucide/angular';
import { OverlayPortalDirective } from '../directives/overlay-portal.directive';
import { OverlayBox, computeOverlayPosition } from '../../core/utils/overlay.util';
import { normalize } from '../../core/utils/text.util';

export interface ComboOption {
  id: string | number;
  name: string;
  code?: string;
  hint?: string;
}

type ComboValue = string | number | null;

/**
 * Searchable combobox. Search by code or (Arabic) name, keyboard navigation,
 * portaled directly into `#overlay-root` under `document.body` so it never clips
 * or renders behind cards, tables, or modals.
 */
@Component({
  selector: 'app-journal-picker, app-combobox',
  imports: [OverlayPortalDirective, LucideCheck, LucideChevronDown, LucideLayers, LucideSearch],
  templateUrl: './journal-picker.html',
  styleUrl: './journal-picker.scss',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => JournalPicker), multi: true },
  ],
})
export class JournalPicker implements ControlValueAccessor, OnDestroy {
  private static seq = 0;
  private readonly uid = 'combo-' + ++JournalPicker.seq;
  readonly fieldId = input('');
  readonly label = input('');
  readonly placeholder = input('اختر');
  readonly searchPlaceholder = input('');
  readonly compact = input(false, { transform: booleanAttribute });
  readonly allowCustom = input(false, { transform: booleanAttribute });
  readonly options = input.required<ComboOption[]>();
  readonly idBase = computed(() => this.fieldId() || this.uid);
  readonly value = signal<ComboValue>('');
  readonly disabled = signal(false);
  readonly selected = computed<ComboOption | undefined>(() => {
    const found = this.options().find((o) => o.id === this.value());
    if (found || !this.allowCustom() || !this.value()) return found;
    return { id: this.value()!, name: String(this.value()) };
  });
  readonly open = signal(false);
  readonly box = signal<OverlayBox>({ left: 8, top: 8, width: 280, maxHeight: 260 });
  readonly query = signal('');
  readonly active = signal(0);
  readonly results = computed(() => {
    const terms = normalize(this.query()).trim().split(/\s+/).filter(Boolean);
    const found = this.options().filter((o) => {
      const text = normalize((o.code ?? '') + ' ' + o.name + ' ' + (o.hint ?? ''));
      return terms.every((term) => text.includes(term));
    });
    const raw = this.query().trim();
    if (this.allowCustom() && raw && !found.some((o) => normalize(o.name) === normalize(raw)))
      found.push({ id: raw, name: 'إضافة «' + raw + '» كبند حر' });
    return found;
  });

  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly popup = viewChild<ElementRef<HTMLElement>>('popup');
  private readonly search = viewChild<ElementRef<HTMLInputElement>>('search');
  private readonly rows = viewChildren<ElementRef<HTMLElement>>('row');
  private readonly changeDetector = inject(ChangeDetectorRef);
  private change: (value: string | number) => void = () => {};
  private touch = () => {};

  private readonly reposition = () => this.position();
  private readonly onScroll = (event: Event) => {
    const popupEl = this.popup()?.nativeElement;
    if (popupEl && event.target instanceof Node && popupEl.contains(event.target)) return;
    this.position();
  };
  private readonly onPointerDown = (event: PointerEvent) => {
    const path = event.composedPath();
    if (
      path.includes(this.trigger().nativeElement) ||
      (this.popup()?.nativeElement && path.includes(this.popup()!.nativeElement))
    )
      return;
    this.close();
  };
  private readonly onGlobalKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close(true);
    }
  };

  writeValue(value: ComboValue) {
    this.value.set(value);
  }
  registerOnChange(fn: (value: string | number) => void) {
    this.change = fn;
  }
  registerOnTouched(fn: () => void) {
    this.touch = fn;
  }
  setDisabledState(disabled: boolean) {
    this.disabled.set(disabled);
  }

  position() {
    const triggerEl = this.trigger().nativeElement;
    const rect = triggerEl.getBoundingClientRect();
    if (this.open() && (rect.bottom < 0 || rect.top > window.innerHeight || rect.width === 0)) {
      this.close();
      return;
    }
    const minWidth = this.compact() ? Math.max(rect.width, 190) : Math.max(rect.width, 300);
    const measuredHeight = this.popup()?.nativeElement.offsetHeight ?? 260;
    this.box.set(computeOverlayPosition(triggerEl, minWidth, measuredHeight));
  }

  show() {
    if (this.open() || this.disabled()) return;
    this.query.set('');
    this.active.set(
      Math.max(
        0,
        this.options().findIndex((o) => o.id === this.value()),
      ),
    );
    this.position();
    this.open.set(true);
    window.addEventListener('scroll', this.onScroll, true);
    window.addEventListener('resize', this.reposition);
    document.addEventListener('pointerdown', this.onPointerDown, true);
    window.addEventListener('keydown', this.onGlobalKeyDown, true);
    this.changeDetector.detectChanges();
    this.position();
    this.search()?.nativeElement.focus({ preventScroll: true });
    this.reveal();
  }

  close(restoreFocus = false) {
    if (!this.open()) return;
    this.open.set(false);
    this.detach();
    this.touch();
    if (restoreFocus) this.trigger().nativeElement.focus({ preventScroll: true });
  }

  private detach() {
    window.removeEventListener('scroll', this.onScroll, true);
    window.removeEventListener('resize', this.reposition);
    document.removeEventListener('pointerdown', this.onPointerDown, true);
    window.removeEventListener('keydown', this.onGlobalKeyDown, true);
  }

  ngOnDestroy() {
    this.detach();
  }

  choose(option: ComboOption) {
    if (option.id !== this.value()) {
      this.value.set(option.id);
      this.change(option.id);
    }
    this.close(true);
  }

  filter(text: string) {
    this.query.set(text);
    this.active.set(0);
    this.changeDetector.detectChanges();
    this.position();
    this.reveal();
  }

  private reveal() {
    this.rows()[this.active()]?.nativeElement.scrollIntoView({ block: 'nearest' });
  }

  navigate(event: KeyboardEvent) {
    if (event.isComposing) return;
    if (event.key === 'Tab') {
      this.close();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const items = this.results();
    if (event.key === 'Escape') this.close(true);
    else if (event.key === 'Enter') {
      const current = items[this.active()];
      if (current) this.choose(current);
    } else if (items.length) {
      if (event.key === 'Home') this.active.set(0);
      else if (event.key === 'End') this.active.set(items.length - 1);
      else {
        const step = event.key === 'ArrowDown' ? 1 : -1;
        this.active.update((index) => (index + step + items.length) % items.length);
      }
      this.reveal();
    }
  }
}
