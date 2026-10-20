import { ComponentFixture, TestBed } from '@angular/core/testing';
import { InvoiceTotalsSummary } from './invoice-totals-summary';

describe('InvoiceTotalsSummary', () => {
  let fixture: ComponentFixture<InvoiceTotalsSummary>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [InvoiceTotalsSummary] }).compileComponents();
    fixture = TestBed.createComponent(InvoiceTotalsSummary);
    fixture.componentRef.setInput('totals', {
      grossSubtotal: 100,
      discountTotal: 5,
      subtotal: 95,
      taxTotal: 14.25,
      total: 109.25,
    });
    fixture.detectChanges();
  });

  it('renders an accessible server-backed summary', () => {
    const region = fixture.nativeElement.querySelector('[aria-labelledby="invoice-summary-title"]');
    expect(region).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('$109.25');
  });

  it('offers recovery when preview fails', () => {
    const retrySpy = vi.fn();
    fixture.componentRef.setInput('error', 'No se pudo calcular.');
    fixture.componentInstance.retry.subscribe(retrySpy);
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('[role="alert"]');
    const button = alert.querySelector('button') as HTMLButtonElement;
    button.click();

    expect(alert.textContent).toContain('No se pudo calcular.');
    expect(retrySpy).toHaveBeenCalledOnce();
  });
});
