import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { LucideCheck, LucideChevronDown, LucideChevronsUpDown } from '@lucide/angular';
import { OverlayPortalDirective } from '../shared/directives/overlay-portal.directive';
import { OverlayBox, computeOverlayPosition } from '../core/utils/overlay.util';

export interface DropdownOption {
  id: string;
  name: string;
  tag?: string;
  badge?: string;
  monogram?: string;
  color?: string;
  meta?: string;
}

@Component({
  selector: 'app-dropdown',
  imports: [OverlayPortalDirective, LucideCheck, LucideChevronDown, LucideChevronsUpDown],
  templateUrl: './dropdown.html',
  styleUrl: './dropdown.scss',
})
export class Dropdown implements OnDestroy {
  readonly label = input.required<string>();
  readonly options = input.required<DropdownOption[]>();
  readonly value = input.required<string>();
  readonly company = input(false);
  readonly collapsed = input(false);
  readonly changed = output<string>();
  readonly selected = computed(() => this.options().find((option) => option.id === this.value()));
  readonly open = signal(false);
  readonly box = signal<OverlayBox>({ left: 8, top: 8, width: 228, maxHeight: 260 });
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly popup = viewChild<ElementRef<HTMLElement>>('popup');
  private readonly items = viewChildren<ElementRef<HTMLButtonElement>>('item');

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

  position() {
    const triggerEl = this.trigger().nativeElement;
    const rect = triggerEl.getBoundingClientRect();
    if (this.open() && (rect.bottom < 0 || rect.top > window.innerHeight || rect.width === 0)) {
      this.close();
      return;
    }
    const minWidth = this.company() ? 236 : Math.max(rect.width, 176);
    const measuredHeight = this.popup()?.nativeElement.offsetHeight ?? 260;
    this.box.set(computeOverlayPosition(triggerEl, minWidth, measuredHeight));
  }

  toggle() {
    if (this.open()) this.close(true);
    else this.show();
  }

  show() {
    if (this.open()) return;
    this.position();
    this.open.set(true);
    window.addEventListener('scroll', this.onScroll, true);
    window.addEventListener('resize', this.reposition);
    document.addEventListener('pointerdown', this.onPointerDown, true);
    window.addEventListener('keydown', this.onGlobalKeyDown, true);
    this.changeDetector.detectChanges();
    this.position();
  }

  close(restoreFocus = false) {
    if (!this.open()) return;
    this.open.set(false);
    this.detach();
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

  select(id: string) {
    if (id !== this.value()) this.changed.emit(id);
    this.close(true);
  }

  navigate(event: KeyboardEvent) {
    if (event.key === 'Escape' && this.open()) {
      event.preventDefault();
      event.stopPropagation();
      this.close(true);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (!this.open()) this.show();
    const items = this.items();
    if (!items.length) return;
    const current = items.findIndex((item) => item.nativeElement === event.target);
    const start = Math.max(
      0,
      this.options().findIndex((option) => option.id === this.value()),
    );
    let index = current < 0 ? start : current + (event.key === 'ArrowDown' ? 1 : -1);
    if (event.key === 'Home') index = 0;
    if (event.key === 'End') index = items.length - 1;
    items[(index + items.length) % items.length].nativeElement.focus();
  }
}
