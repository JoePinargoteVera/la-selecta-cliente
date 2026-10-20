import { Directive, HostListener, OnDestroy, output } from '@angular/core';

/** Opt-in only for query filters, never for forms that modify business data. */
@Directive({ selector: '[appAutoFilter]' })
export class AutoFilterDirective implements OnDestroy {
  readonly appAutoFilter = output<void>();
  private timer?: ReturnType<typeof setTimeout>;
  private destroyed = false;
  private readonly values = new WeakMap<EventTarget, string>();

  @HostListener('input', ['$event'])
  @HostListener('change', ['$event'])
  changed(event: Event): void {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    if (!target || !['INPUT', 'SELECT'].includes(target.tagName)) return;
    if (this.values.get(target) === target.value) return;
    this.values.set(target, target.value);
    clearTimeout(this.timer);
    const delay = target.tagName === 'INPUT' && ['text', 'search', 'number'].includes(target.type) ? 300 : 0;
    this.timer = setTimeout(() => {
      if (!this.destroyed) this.appAutoFilter.emit();
    }, delay);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    clearTimeout(this.timer);
  }
}
