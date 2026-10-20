import { ComponentFixture, TestBed } from '@angular/core/testing';
import { KpiCard } from './kpi-card';

describe('KpiCard', () => {
  let fixture: ComponentFixture<KpiCard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [KpiCard] }).compileComponents();
    fixture = TestBed.createComponent(KpiCard);
    fixture.componentRef.setInput('title', 'Saldo pendiente');
  });

  it('formats a monetary value and renders its real comparison', () => {
    fixture.componentRef.setInput('value', 1250.5);
    fixture.componentRef.setInput('currency', 'USD');
    fixture.componentRef.setInput('comparison', '3 obligaciones abiertas');
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Saldo pendiente');
    expect(text).toContain('1.250,50');
    expect(text).toContain('3 obligaciones abiertas');
  });

  it('announces an explicit empty state', () => {
    fixture.componentRef.setInput('empty', true);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Sin datos disponibles');
  });
});
