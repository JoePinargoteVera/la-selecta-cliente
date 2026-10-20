import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProcurementTotals } from './procurement-totals';

describe('ProcurementTotals', () => {
  let fixture: ComponentFixture<ProcurementTotals>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ProcurementTotals] }).compileComponents();
    fixture = TestBed.createComponent(ProcurementTotals);
    fixture.componentRef.setInput('value', { subtotal: 10, discount: 1, tax: 1.35, total: 10.35 });
    fixture.detectChanges();
  });

  it('renders the independently testable purchase totals', () => {
    expect(fixture.nativeElement.textContent).toContain('Total');
    expect(fixture.nativeElement.textContent).toContain('$10.35');
  });
});
