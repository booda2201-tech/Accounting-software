import { Directive, ElementRef, inject, output } from '@angular/core';

@Directive({
  selector: '[appClickOutside]',
  host: { '(document:pointerdown)': 'onPointerDown($event)' },
})
export class ClickOutsideDirective {
  private readonly element = inject(ElementRef<HTMLElement>);
  readonly appClickOutside = output<void>();

  onPointerDown(event: PointerEvent) {
    if (!event.composedPath().includes(this.element.nativeElement)) this.appClickOutside.emit();
  }
}
