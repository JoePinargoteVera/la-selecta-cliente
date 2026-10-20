import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ProductNew } from './product-new';
import { ProductService } from '../../services/product.service';
import { of } from 'rxjs';
import { Product } from '../../models/product.models';

describe('ProductNew', () => {
  let component: ProductNew;
  let fixture: ComponentFixture<ProductNew>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProductNew],
    }).compileComponents();

    fixture = TestBed.createComponent(ProductNew);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('disables the reactive form from the control model while saving', async () => {
    const productService = TestBed.inject(ProductService);

    productService.isLoading.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.productForm.disabled).toBe(true);

    productService.isLoading.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.productForm.enabled).toBe(true);
  });

  it('captures a scanner Enter without submitting and moves focus to the product name', async () => {
    const productService = TestBed.inject(ProductService);
    vi.spyOn(productService, 'search').mockReturnValue(of([]));
    const submit = vi.spyOn(component, 'onSubmit');
    const barcode = fixture.nativeElement.querySelector(
      'input[formControlName="barcode"]',
    ) as HTMLInputElement;

    barcode.value = ' 7501234567890 ';
    barcode.dispatchEvent(new Event('input', { bubbles: true }));
    barcode.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();

    expect(submit).not.toHaveBeenCalled();
    expect(productService.search).toHaveBeenCalledWith('7501234567890', 5);
    expect(component.productForm.controls.barcode.value).toBe('7501234567890');
    expect(component.barcodeStatus()).toBe('captured');
    expect(document.activeElement).toBe(
      fixture.nativeElement.querySelector('input[formControlName="name"]'),
    );
  });

  it('keeps focus on the barcode and marks it when the scanned code already exists', async () => {
    const productService = TestBed.inject(ProductService);
    vi.spyOn(productService, 'search').mockReturnValue(
      of([{ id: 'existing', name: 'Existente', barcode: '123456' } as Product]),
    );
    const barcode = fixture.nativeElement.querySelector(
      'input[formControlName="barcode"]',
    ) as HTMLInputElement;

    barcode.value = '123456';
    barcode.dispatchEvent(new Event('input', { bubbles: true }));
    barcode.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();

    expect(component.productForm.controls.barcode.hasError('barcodeTaken')).toBe(true);
    expect(component.barcodeStatus()).toBe('duplicate');
    expect(document.activeElement).toBe(barcode);
  });
});
