import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { CurrencyPipe } from '@angular/common';
import { Subscription } from 'rxjs';
import {
  Component,
  computed,
  DestroyRef,
  HostListener,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { Auth } from '../../../auth/service/auth';
import {
  InventoryLotTrace,
  InventoryMovementFormType,
  InventoryMovementType,
  Product,
} from '../../../products/models/product.models';
import { ProductService } from '../../../products/services/product.service';
import { InventoryStatus } from '../../models/inventory.models';
import { InventoryService } from '../../services/inventory';
import { FocusTrapDirective } from '../../../../shared/directives/focus-trap.directive';

import { AutoFilterDirective } from '../../../../shared/directives/auto-filter.directive';

@Component({
  selector: 'app-inventory-page',
  imports: [
    AppIcon,
    PaginateTableDirective,
    AutoFilterDirective,
    CurrencyPipe,
    ReactiveFormsModule,
    RouterLink,
    FocusTrapDirective,
  ],
  templateUrl: './inventory.html',
  styleUrl: './inventory.css',
})
export class InventoryPage implements OnInit {
  private readonly service = inject(InventoryService);
  private readonly productService = inject(ProductService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(Auth);
  private requestedProductId: string | null = null;
  private queryRequest?: Subscription;

  readonly rows = this.service.rows;
  readonly summary = this.service.summary;
  readonly warehouses = this.service.warehouses;
  readonly pagination = this.service.pagination;
  readonly isLoading = this.service.isLoading;
  readonly error = this.service.error;
  readonly selectedRow = signal<import('../../models/inventory.models').InventoryRow | null>(null);
  readonly openMenuRowId = signal<string | null>(null);
  readonly rowMenuPosition = signal({ top: 0, right: 0 });
  readonly movementOpen = signal(false);
  readonly inventorySummary = this.productService.inventorySummary;
  readonly inventoryMovements = this.productService.inventoryMovements;
  readonly inventoryLots = this.productService.inventoryLots;
  readonly selectedLotTrace = signal<InventoryLotTrace | null>(null);
  readonly traceLoading = signal(false);
  readonly inventoryLoading = this.productService.isLoading;
  readonly actionError = this.productService.error;
  readonly movementFrom = signal('');
  readonly movementTo = signal('');
  readonly movementTypeFilter = signal('all');
  readonly transformationOrder = signal<{ id: string; available_quantity: number } | null>(null);
  readonly transformationSource = signal<
    import('../../models/inventory.models').InventoryRow | null
  >(null);
  readonly transformationQuantity = signal(0);
  readonly transformationOutputs = signal<
    Array<{ product_id: string; quantity: number; batch_code: string; expires_on: string }>
  >([]);
  readonly catalogProducts = this.productService.products;
  readonly transformationMerma = computed(() => {
    const source = this.transformationQuantity();
    return (
      source -
      this.transformationOutputs().reduce((sum, line) => sum + Number(line.quantity || 0), 0)
    );
  });
  readonly missingTransformationLot = computed(() =>
    this.transformationOutputs().some((line) => {
      const product = this.transformationProduct(line.product_id);
      return (
        (product?.track_batches && !line.batch_code.trim()) ||
        (product?.track_expiration && !line.expires_on)
      );
    }),
  );
  readonly filteredMovements = computed(() =>
    this.inventoryMovements().filter((movement) => {
      const date = (movement.movement_date || movement.created_at || '').slice(0, 10);
      const from = this.movementFrom();
      const to = this.movementTo();
      return (
        (!from || date >= from) &&
        (!to || date <= to) &&
        (this.movementTypeFilter() === 'all' || movement.type === this.movementTypeFilter())
      );
    }),
  );

  readonly movementTypes: Array<{ value: InventoryMovementFormType; label: string }> = [
    { value: 'in', label: 'Entrada' },
    { value: 'out', label: 'Salida' },
    { value: 'adjustment', label: 'Ajuste' },
    { value: 'shrinkage', label: 'Merma' },
    { value: 'transfer', label: 'Traspaso' },
  ];

  readonly filters = this.fb.nonNullable.group({
    search: '',
    warehouse_id: '',
    status: 'all' as InventoryStatus,
    per_page: 25,
  });

  readonly movementForm = this.fb.nonNullable.group({
    type: 'in' as InventoryMovementFormType,
    quantity: 0,
    unit_cost: 0,
    batch: '',
    expires_on: '',
    reason: '',
    source_warehouse_id: '',
    destination_warehouse_id: '',
  });

  ngOnInit(): void {
    this.requestedProductId = this.route.snapshot.queryParamMap.get('product');
    this.load(1);
  }

  @HostListener('document:keydown.escape')
  closeManagementWithKeyboard(): void {
    if (this.movementOpen()) this.closeMovement();
    else if (this.selectedRow()) this.closeManagement();
    else this.closeRowMenu();
  }

  @HostListener('document:click', ['$event'])
  closeRowMenuOnOutsideClick(event: MouseEvent): void {
    if (!this.openMenuRowId()) return;
    const target = event.target;
    if (target instanceof Element && target.closest('.row-menu, .mobile-card-actions')) return;
    this.closeRowMenu();
  }

  @HostListener('window:resize')
  @HostListener('window:scroll')
  closeRowMenuOnViewportChange(): void {
    this.closeRowMenu();
  }

  applyFilters(): void {
    this.load(1);
  }

  clearFilters(): void {
    this.filters.reset({ search: '', warehouse_id: '', status: 'all', per_page: 25 });
    this.load(1);
  }

  previousPage(): void {
    const current = this.pagination()?.current_page ?? 1;
    if (current > 1) this.load(current - 1);
  }

  nextPage(): void {
    const pagination = this.pagination();
    if (pagination && pagination.current_page < pagination.last_page)
      this.load(pagination.current_page + 1);
  }

  statusLabel(status: 'available' | 'low' | 'out'): string {
    return status === 'available' ? 'Disponible' : status === 'low' ? 'Stock bajo' : 'Sin stock';
  }

  manage(row: import('../../models/inventory.models').InventoryRow): void {
    this.openMenuRowId.set(null);
    this.selectedRow.set(row);
    this.selectedLotTrace.set(null);
    this.loadProductInventory(row.product_id);
  }

  showLotTrace(lotId: string, page = 1): void {
    const productId = this.selectedRow()?.product_id;
    if (!productId) return;
    this.traceLoading.set(true);
    this.productService
      .getLotTrace(productId, lotId, page)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (trace) => {
          this.selectedLotTrace.set(trace);
          this.traceLoading.set(false);
        },
        error: () => {
          this.error.set('No se pudo cargar la trazabilidad del lote.');
          this.traceLoading.set(false);
        },
      });
  }

  toggleRowMenu(
    row: import('../../models/inventory.models').InventoryRow,
    event?: MouseEvent,
  ): void {
    if (this.openMenuRowId() === row.id) {
      this.closeRowMenu();
      return;
    }

    if (event) {
      const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
      const itemCount =
        Number(this.canReadInventory()) +
        Number(this.canManageMovement() && row.product_type !== 'service') +
        Number(this.canTransform(row) && this.canManageMovement());
      const menuHeight = itemCount * 44 + 12;
      const below = rect.bottom + 4;
      const above = rect.top - menuHeight - 4;
      const preferredTop = window.innerHeight - below >= menuHeight || above < 8 ? below : above;
      this.rowMenuPosition.set({
        top: Math.max(8, Math.min(preferredTop, window.innerHeight - menuHeight - 8)),
        right: Math.max(8, window.innerWidth - rect.right),
      });
    }
    this.openMenuRowId.set(row.id);
  }

  closeRowMenu(): void {
    this.openMenuRowId.set(null);
  }

  canReadInventory(): boolean {
    return this.auth.hasPermission(PERMISSIONS.INVENTORY_READ);
  }

  canManageMovement(): boolean {
    return this.auth.hasAnyPermission([PERMISSIONS.INVENTORY_ADJUST, PERMISSIONS.INVENTORY_MOVE]);
  }

  canTransfer(): boolean {
    return this.auth.hasAnyPermission([PERMISSIONS.INVENTORY_MOVE, PERMISSIONS.INVENTORY_ADJUST]);
  }

  openMovement(
    row: import('../../models/inventory.models').InventoryRow,
    type: InventoryMovementFormType = 'in',
  ): void {
    this.openMenuRowId.set(null);
    this.selectedRow.set(row);
    this.movementForm.reset({
      type,
      quantity: Number(row.available_stock),
      unit_cost: 0,
      batch: '',
      expires_on: '',
      reason: '',
      source_warehouse_id: type === 'transfer' ? (row.warehouse_id ?? '') : '',
      destination_warehouse_id: '',
    });
    this.movementOpen.set(true);
  }

  closeMovement(): void {
    this.movementOpen.set(false);
    this.selectedRow.set(null);
    this.resetMovementForm();
  }

  canTransform(row: import('../../models/inventory.models').InventoryRow): boolean {
    return row.product_type === 'raw_material' && Number(row.available_stock) > 0;
  }

  startTransformation(row: import('../../models/inventory.models').InventoryRow): void {
    this.transformationSource.set(row);
    this.transformationQuantity.set(Number(row.available_stock));
    this.productService
      .list({})
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () =>
          this.productService
            .createProductionOrder(row.product_id, {
              available_quantity: row.available_stock,
              warehouse_id: row.warehouse_id,
            })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: (order) =>
                this.transformationOrder.set({
                  id: order.id,
                  available_quantity: Number(row.available_stock),
                }),
            }),
      });
  }

  closeTransformation(): void {
    this.transformationOrder.set(null);
    this.transformationSource.set(null);
    this.transformationQuantity.set(0);
    this.transformationOutputs.set([]);
  }

  destinationProducts(): Product[] {
    const source = this.transformationSource();
    return this.catalogProducts().filter(
      (product) => product.type === 'product' && product.category_id === source?.category_id,
    );
  }

  addTransformationOutput(productId: string): void {
    if (!productId || this.transformationOutputs().some((line) => line.product_id === productId))
      return;
    this.transformationOutputs.update((lines) => [
      ...lines,
      { product_id: productId, quantity: 0, batch_code: '', expires_on: '' },
    ]);
  }

  updateTransformationOutput(index: number, quantity: string): void {
    this.transformationOutputs.update((lines) =>
      lines.map((line, i) => (i === index ? { ...line, quantity: Number(quantity) || 0 } : line)),
    );
  }

  updateTransformationLot(index: number, field: 'batch_code' | 'expires_on', value: string): void {
    this.transformationOutputs.update((lines) =>
      lines.map((line, i) => (i === index ? { ...line, [field]: value } : line)),
    );
  }

  transformationProduct(productId: string): Product | undefined {
    return this.catalogProducts().find((product) => product.id === productId);
  }

  removeTransformationOutput(index: number): void {
    this.transformationOutputs.update((lines) => lines.filter((_, i) => i !== index));
  }

  transformationProductName(productId: string): string {
    return this.catalogProducts().find((product) => product.id === productId)?.name ?? 'Producto';
  }

  completeTransformation(): void {
    const order = this.transformationOrder();
    const source = this.transformationSource();
    if (
      !order ||
      !source ||
      this.transformationQuantity() <= 0 ||
      this.transformationQuantity() > Number(source.available_stock) ||
      this.transformationOutputs().length === 0 ||
      this.transformationMerma() < 0
    )
      return;
    this.productService
      .completeProductionOrder(order.id, {
        warehouse_id: source.warehouse_id,
        quantity: this.transformationQuantity(),
        outputs: this.transformationOutputs(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.closeTransformation();
          this.load(1);
        },
      });
  }

  closeManagement(): void {
    this.selectedRow.set(null);
    this.selectedLotTrace.set(null);
    this.openMenuRowId.set(null);
    this.productService.inventorySummary.set(null);
    this.productService.inventoryMovements.set([]);
    this.clearMovementFilters();
    this.movementOpen.set(false);
  }

  clearMovementFilters(): void {
    this.movementFrom.set('');
    this.movementTo.set('');
    this.movementTypeFilter.set('all');
  }

  registerMovement(): void {
    const row = this.selectedRow();
    const value = this.movementForm.getRawValue();
    const isTransfer = value.type === 'transfer';
    if (
      !row ||
      !Number.isFinite(Number(value.quantity)) ||
      Number(value.quantity) < 0 ||
      (value.type !== 'adjustment' && Number(value.quantity) === 0) ||
      (isTransfer &&
        (!value.source_warehouse_id ||
          !value.destination_warehouse_id ||
          value.source_warehouse_id === value.destination_warehouse_id))
    ) {
      this.movementForm.markAllAsTouched();
      return;
    }

    this.productService
      .registerInventoryMovement(row.product_id, {
        ...value,
        warehouse_id: isTransfer ? null : row.warehouse_id,
        unit_cost:
          isTransfer || value.type === 'out' || value.type === 'shrinkage' ? null : value.unit_cost,
        batch: value.batch.trim() || null,
        expires_on: value.expires_on || null,
        reason: value.reason.trim() || null,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.closeMovement();
          this.load(this.pagination()?.current_page ?? 1);
        },
        error: () => undefined,
      });
  }

  movementLabel(type: InventoryMovementType | InventoryMovementFormType): string {
    return this.movementTypes.find((item) => item.value === type)?.label ?? 'Movimiento';
  }

  formatDate(value: string | null | undefined): string {
    if (!value) return 'Sin fecha';
    return new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(value),
    );
  }

  quantity(value: number | string | null, precision = 6): string {
    if (value === null) return '—';
    return new Intl.NumberFormat('es-EC', { maximumFractionDigits: precision }).format(
      Number(value),
    );
  }

  private load(page: number): void {
    this.queryRequest?.unsubscribe();
    const value = this.filters.getRawValue();
    this.queryRequest = this.service
      .load({ ...value, page })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (!this.requestedProductId || this.selectedRow()) return;
          const row = this.rows().find(
            (item) => String(item.product_id) === this.requestedProductId,
          );
          if (row) this.manage(row);
        },
        error: () => undefined,
      });
  }

  private loadProductInventory(productId: string): void {
    this.productService
      .getInventory(productId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => undefined,
        error: () => undefined,
      });
  }

  private resetMovementForm(): void {
    this.movementForm.reset({
      type: 'in',
      quantity: 0,
      unit_cost: 0,
      batch: '',
      expires_on: '',
      reason: '',
      source_warehouse_id: '',
      destination_warehouse_id: '',
    });
  }
}
