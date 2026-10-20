import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Topbar } from './topbar';
import { Theme } from '../../core/service/theme';

describe('Topbar', () => {
  let component: Topbar;
  let fixture: ComponentFixture<Topbar>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Topbar],
    }).compileComponents();

    fixture = TestBed.createComponent(Topbar);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('changes between light and dark with one click in either direction', async () => {
    const theme = TestBed.inject(Theme);
    theme.setMode('light');
    await fixture.whenStable();
    const button = () => fixture.nativeElement.querySelector('button[aria-label^="Cambiar tema:"]') as HTMLButtonElement;
    button().click();
    await fixture.whenStable();
    expect(theme.mode()).toBe('dark');
    expect(button().getAttribute('aria-label')).toContain('oscuro');
    button().click();
    await fixture.whenStable();
    expect(theme.mode()).toBe('light');
    expect(button().getAttribute('aria-label')).toContain('claro');
  });

  it('closes notifications after clicking outside the panel', () => {
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('.topbar-notification-button')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.topbar-notifications')).not.toBeNull();

    document.body.click();
    fixture.detectChanges();
    expect(root.querySelector('.topbar-notifications')).toBeNull();
  });
});
