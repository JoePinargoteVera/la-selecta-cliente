import { AppIcon } from '../../shared/components/app-icon/app-icon';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { Auth } from '../../modules/auth/service/auth';
import { FocusTrapDirective } from '../../shared/directives/focus-trap.directive';
import { NavigationItem, NavigationRegistry } from '../../core/service/navigation-registry';
import { NavigationShell } from '../../core/service/navigation-shell';

@Component({
  selector: 'app-sidebar',
  imports: [AppIcon, RouterLink, RouterLinkActive, FocusTrapDirective],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
})
export class Sidebar {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly navigationShell = inject(NavigationShell);

  readonly isAdmin = this.auth.isAdmin;
  readonly currentUser = this.auth.currentUser;
  readonly userName = computed(() => this.currentUser()?.name ?? 'Usuario');
  readonly userRole = computed(() => this.resolvePrimaryRoleLabel());
  readonly expandedGroup = signal<string | null>(null);
  private readonly registry = inject(NavigationRegistry);
  readonly navigationGroups = this.registry.groups;
  readonly visibleGroups = this.registry.visibleGroups;
  constructor() {
    this.expandGroupForRoute(this.router.url);
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => {
        this.expandGroupForRoute(event.urlAfterRedirects);
        this.navigationShell.closeMobileSidebar();
      });
  }

  toggleGroup(groupId: string): void {
    this.expandedGroup.update((current) => (current === groupId ? null : groupId));
  }

  isGroupExpanded(groupId: string): boolean {
    return this.expandedGroup() === groupId;
  }

  canAccess(item: NavigationItem): boolean {
    return this.registry.canAccess(item);
  }

  private expandGroupForRoute(url: string): void {
    const activeGroup = this.visibleGroups().find(
      (group) =>
        group.items.length > 1 &&
        group.items.some((item) =>
          item.exact ? url === item.path : url === item.path || url.startsWith(`${item.path}/`),
        ),
    );

    if (activeGroup) {
      this.expandedGroup.set(activeGroup.id);
    }
  }

  private resolvePrimaryRoleLabel(): string {
    const user = this.currentUser();
    if (!user) {
      return 'Invitado';
    }

    if (user.is_admin) {
      return 'Administrador';
    }

    if (Array.isArray(user.role_names) && user.role_names.length > 0) {
      return user.role_names[0];
    }

    const primaryRole = user.roles?.[0];
    if (!primaryRole) {
      return 'Usuario';
    }

    return typeof primaryRole === 'string' ? primaryRole : primaryRole.name;
  }
}
