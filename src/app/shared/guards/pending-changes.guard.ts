import { CanDeactivateFn } from '@angular/router';

export interface HasPendingChanges {
  hasPendingChanges(): boolean;
  confirmDiscardChanges(): boolean | Promise<boolean>;
}

export function canDiscardPendingChanges(
  component: HasPendingChanges,
): boolean | Promise<boolean> {
  if (!component.hasPendingChanges()) {
    return true;
  }

  return component.confirmDiscardChanges();
}

export const pendingChangesGuard: CanDeactivateFn<HasPendingChanges> = (component) =>
  canDiscardPendingChanges(component);
