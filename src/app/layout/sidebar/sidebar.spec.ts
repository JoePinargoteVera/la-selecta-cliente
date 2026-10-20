import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { User } from '../../modules/auth/models/auth.models';
import { Auth } from '../../modules/auth/service/auth';
import { NavigationShell } from '../../core/service/navigation-shell';

import { Sidebar } from './sidebar';

describe('Sidebar', () => {
  let component: Sidebar;
  let fixture: ComponentFixture<Sidebar>;

  beforeEach(async () => {
    const authMock: Partial<Auth> = {
      isAdmin: signal(true),
      currentUser: signal<User | null>({
        id: 'user-1',
        name: 'Usuario de prueba',
        email: 'user@example.test',
        is_admin: true,
      }),
      hasPermission: vi.fn(() => true),
    };

    await TestBed.configureTestingModule({
      imports: [Sidebar],
      providers: [{ provide: Auth, useValue: authMock }, provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(Sidebar);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders single-destination groups as direct links', () => {
    const directLinks = fixture.nativeElement.querySelectorAll('.nav-direct-link');

    expect(directLinks).toHaveLength(2);
    expect(directLinks[0].textContent).toContain('Panel');
    expect(directLinks[1].textContent).toContain('Reportes');
    expect(fixture.nativeElement.querySelector('.sidebar-nav').textContent).not.toContain('Perfil y seguridad');
    expect(fixture.nativeElement.querySelector('.sidebar-profile').getAttribute('href')).toBe('/profile');
  });

  it('uses a distinct icon for every collapsible parent', () => {
    const collapsibleGroups = component.navigationGroups.filter((group) => group.items.length > 1);

    collapsibleGroups.forEach((group) => {
      expect(group.items.some((item) => item.icon === group.icon)).toBe(false);
    });
  });

  it('keeps only one navigation group expanded', () => {
    const triggers = fixture.nativeElement.querySelectorAll(
      '.nav-group__trigger',
    ) as NodeListOf<HTMLButtonElement>;

    triggers[0].click();
    fixture.detectChanges();
    expect(component.expandedGroup()).toBe('sales');
    expect(fixture.nativeElement.querySelectorAll('.nav-group__items')).toHaveLength(1);
    expect(triggers[0].getAttribute('aria-expanded')).toBe('true');

    triggers[1].click();
    fixture.detectChanges();
    expect(component.expandedGroup()).toBe('operations');
    expect(fixture.nativeElement.querySelectorAll('.nav-group__items')).toHaveLength(1);
    expect(triggers[0].getAttribute('aria-expanded')).toBe('false');
    expect(triggers[1].getAttribute('aria-expanded')).toBe('true');
  });

  it('renders the navigation as a side drawer when opened on a compact viewport', () => {
    TestBed.inject(NavigationShell).openMobileSidebar();
    fixture.detectChanges();

    const drawer = fixture.nativeElement.querySelector('#mobile-sidebar');
    expect(drawer).toBeTruthy();
    expect(drawer.getAttribute('role')).toBe('dialog');
    expect(fixture.nativeElement.querySelector('.mobile-nav-grid')).toBeNull();
  });
});
