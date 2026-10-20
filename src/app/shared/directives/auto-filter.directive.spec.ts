import { TestBed } from '@angular/core/testing';
import { AutoFilterDirective } from './auto-filter.directive';

describe('AutoFilterDirective', () => {
  afterEach(() => vi.useRealTimers());

  it('debounces typing, avoids duplicate change events and cancels on destruction', () => {
    vi.useFakeTimers();
    const directive = TestBed.runInInjectionContext(() => new AutoFilterDirective());
    const emit = vi.fn();
    directive.appAutoFilter.subscribe(emit);
    const input = document.createElement('input');
    const event = new Event('input');
    Object.defineProperty(event, 'target', { value: input });
    input.value = 'a'; directive.changed(event);
    vi.advanceTimersByTime(200);
    input.value = 'ab'; directive.changed(event);
    vi.advanceTimersByTime(299);
    expect(emit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(emit).toHaveBeenCalledOnce();
    directive.changed(event);
    vi.advanceTimersByTime(300);
    expect(emit).toHaveBeenCalledOnce();
    input.value = 'abc'; directive.changed(event);
    directive.ngOnDestroy();
    vi.advanceTimersByTime(300);
    expect(emit).toHaveBeenCalledOnce();
  });

  it('applies date changes without a typing delay', () => {
    vi.useFakeTimers();
    const directive = TestBed.runInInjectionContext(() => new AutoFilterDirective());
    const emit = vi.fn(); directive.appAutoFilter.subscribe(emit);
    const input = document.createElement('input'); input.type = 'date'; input.value = '2026-09-09';
    const event = new Event('change'); Object.defineProperty(event, 'target', { value: input });
    directive.changed(event); vi.advanceTimersByTime(0);
    expect(emit).toHaveBeenCalledOnce(); directive.ngOnDestroy();
  });
});
