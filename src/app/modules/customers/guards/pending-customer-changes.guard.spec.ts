import { TestBed } from '@angular/core/testing';
import { pendingCustomerChangesGuard } from './pending-customer-changes.guard';

describe('pendingCustomerChangesGuard', () => {
  it('allows navigation when the surface is clean', () => {
    const result = TestBed.runInInjectionContext(() =>
      pendingCustomerChangesGuard(
        { hasPendingChanges: () => false, confirmDiscardChanges: () => false },
        {} as never,
        {} as never,
        {} as never,
      ),
    );
    expect(result).toBe(true);
  });

  it('delegates the discard decision when there are changes', () => {
    const confirmDiscardChanges = vi.fn(() => true);
    const result = TestBed.runInInjectionContext(() =>
      pendingCustomerChangesGuard(
        { hasPendingChanges: () => true, confirmDiscardChanges },
        {} as never,
        {} as never,
        {} as never,
      ),
    );
    expect(result).toBe(true);
    expect(confirmDiscardChanges).toHaveBeenCalledOnce();
  });
});
