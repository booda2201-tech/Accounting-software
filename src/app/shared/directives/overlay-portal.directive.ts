import { AfterViewInit, Directive, ElementRef, OnDestroy, inject } from '@angular/core';
import { getOverlayRoot } from '../../core/utils/overlay.util';

/**
 * Moves its host element directly into `#overlay-root` under `document.body`,
 * escaping ancestor `transform`, `backdrop-filter`, `filter`, and `overflow` clipping contexts.
 */
@Directive({
  selector: '[appOverlayPortal]',
  standalone: true,
})
export class OverlayPortalDirective implements AfterViewInit, OnDestroy {
  private readonly el = inject(ElementRef<HTMLElement>);

  ngAfterViewInit() {
    getOverlayRoot().appendChild(this.el.nativeElement);
  }

  ngOnDestroy() {
    this.el.nativeElement.remove();
  }
}
