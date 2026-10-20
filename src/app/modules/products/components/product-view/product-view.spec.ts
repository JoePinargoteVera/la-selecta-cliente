import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { ProductView } from './product-view';

describe('ProductView summaries', () => {
  it('keeps the displayed name, type and status synchronized with form changes', async () => {
    await TestBed.configureTestingModule({
      imports: [ProductView],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({}) },
          },
        },
      ],
    }).compileComponents();
    const component = TestBed.createComponent(ProductView).componentInstance;
    expect(component.productName()).toBe('Producto sin nombre');
    expect(component.productTypeLabel()).toBe('Producto');
    expect(component.statusLabel()).toBe('Activo');

    component.productForm.patchValue({ name: 'Carne de res', type: 'raw_material', active: false });
    expect(component.productName()).toBe('Carne de res');
    expect(component.productTypeLabel()).toBe('Materia prima');
    expect(component.statusLabel()).toBe('Inactivo');

    component.productForm.patchValue({ name: 'Pechuga de pollo', type: 'product', active: true });
    expect(component.productName()).toBe('Pechuga de pollo');
    expect(component.productTypeLabel()).toBe('Producto');
    expect(component.statusLabel()).toBe('Activo');
  });
});
