import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { InventoryService } from '../../services/inventory';
import { InventoryPage } from './inventory';

describe('InventoryPage', () => {
  let fixture: ComponentFixture<InventoryPage>;
  const service = {
    rows: signal([
      {
        id: 'inventory-1',
        product_id: 'product-1',
        product_name: 'Producto operativo',
        sku: 'SKU-1',
        barcode: null,
        base_unit: {
          id: 'unit-1',
          code: 'unit',
          name: 'Unidad',
          symbol: 'und',
          dimension: 'count',
          decimal_precision: 0,
        },
        warehouse_id: 'warehouse-1',
        warehouse_name: 'Bodega principal',
        stock: 7,
        reserved_stock: 2,
        available_stock: 5,
        min_stock: 6,
        average_unit_cost: 4.5,
        inventory_value: 31.5,
        cost_is_estimated: false,
        cost_calculated_at: null,
        status: 'low' as const,
      },
    ]),
    summary: signal({
      stock: 7,
      reserved_stock: 2,
      available_stock: 5,
      inventory_value: 31.5,
      low_stock_count: 1,
      out_of_stock_count: 0,
      quantity_groups: [
        {
          unit_code: 'unit',
          unit_name: 'Unidad',
          unit_symbol: 'und',
          unit_dimension: 'count',
          unit_precision: 0,
          stock: 7,
          reserved_stock: 2,
          available_stock: 5,
        },
      ],
    }),
    warehouses: signal([{ id: 'warehouse-1', name: 'Bodega principal' }]),
    pagination: signal({ current_page: 1, last_page: 1, per_page: 25, total: 1 }),
    isLoading: signal(false),
    error: signal<string | null>(null),
    load: vi.fn(() => of({ rows: [], summary: null, warehouses: [], pagination: null })),
  };

  beforeEach(async () => {
    service.load.mockClear();
    await TestBed.configureTestingModule({
      imports: [InventoryPage],
      providers: [provideRouter([]), { provide: InventoryService, useValue: service }],
    }).compileComponents();

    fixture = TestBed.createComponent(InventoryPage);
    fixture.detectChanges();
  });

  it('loads and renders the persisted stock ledger', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(service.load).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }));
    expect(text).toContain('Producto operativo');
    expect(text).toContain('Stock bajo');
    expect(text).toContain('Bodega principal');
  });

  it('shows row actions outside the table clipping region and closes on an outside click', () => {
    const root = fixture.nativeElement as HTMLElement;
    const trigger = root.querySelector<HTMLButtonElement>('.desktop-table .row-action');
    expect(trigger).not.toBeNull();

    trigger!.click();
    fixture.detectChanges();
    const menu = root.querySelector<HTMLElement>('.row-menu__surface');
    expect(menu).not.toBeNull();
    expect(getComputedStyle(menu!).position).toBe('fixed');
    expect(trigger!.getAttribute('aria-expanded')).toBe('true');

    document.body.click();
    fixture.detectChanges();
    expect(root.querySelector('.row-menu__surface')).toBeNull();
    expect(trigger!.getAttribute('aria-expanded')).toBe('false');
  });
});
