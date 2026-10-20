import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class NavigationShell {
  readonly mobileSidebarOpen = signal(false);

  openMobileSidebar(): void {
    this.mobileSidebarOpen.set(true);
  }

  closeMobileSidebar(): void {
    this.mobileSidebarOpen.set(false);
  }

  toggleMobileSidebar(): void {
    this.mobileSidebarOpen.update((isOpen) => !isOpen);
  }
}
