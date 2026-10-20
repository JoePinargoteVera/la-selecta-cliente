import { ComponentFixture, TestBed } from '@angular/core/testing';
import { InvoiceProductResult } from './invoice-product-result';

describe('InvoiceProductResult', () => {
  let fixture: ComponentFixture<InvoiceProductResult>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [InvoiceProductResult] }).compileComponents();
    fixture = TestBed.createComponent(InvoiceProductResult);
    fixture.componentRef.setInput('product', {
      id: 'p1',
      company_id: 'c1',
      name: 'Café',
      type: 'product',
      active: true,
      base_unit: {
        id: 'u1',
        code: 'kg',
        name: 'Kilogramo',
        symbol: 'kg',
        dimension: 'mass',
        decimal_precision: 3,
      },
    });
    fixture.componentRef.setInput('optionIndex', 0);
    fixture.componentRef.setInput('stockLabel', 'Disponible: 2.5 kg');
    fixture.detectChanges();
  });

  it('renders unit-aware search information independently', () => {
    expect(fixture.nativeElement.textContent).toContain('kg');
    expect(fixture.nativeElement.textContent).toContain('Disponible: 2.5 kg');
  });
});
