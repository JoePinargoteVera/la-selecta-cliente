import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AccessDenied } from './access-denied';

describe('AccessDenied', () => {
  let fixture: ComponentFixture<AccessDenied>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AccessDenied],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(AccessDenied);
    await fixture.whenStable();
  });

  it('explains that the current role has no access', () => {
    expect(fixture.nativeElement.textContent).toContain('No tienes acceso');
    expect(fixture.nativeElement.textContent).toContain('rol asignado');
  });
});
