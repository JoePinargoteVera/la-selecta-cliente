import { RecordField } from '../../../../shared/components/record-field/record-field';
import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { Auth } from '../../../auth/service/auth';
import { CategoryService } from '../../../categories/services/category';
import { Tax } from '../../../settings/models/setup.models';
import { SetupCatalogService } from '../../../settings/services/setup-catalog.service';
import {
  InventoryMovementPayload,
  InventoryMovementType,
  Product,
  ProductPayload,
  UnitOfMeasure,
} from '../../models/product.models';
import { ProductService } from '../../services/product.service';
import { FocusTrapDirective } from '../../../../shared/directives/focus-trap.directive';

type ProductType = 'product' | 'service' | 'raw_material';

type EditableField =
  | 'name'
  | 'description'
  | 'sku'
  | 'barcode'
  | 'type'
  | 'category_id'
  | 'tax_id'
  | 'price'
  | 'cost'
  | 'currency'
  | 'tax_included'
  | 'active'
  | 'base_unit_id'
  | 'track_inventory'
  | 'allow_fractional_quantity'
  | 'track_batches'
  | 'track_expiration'
  | 'track_serial_numbers';

interface ProductFormValue {
  name: string;
  description: string;
  sku: string;
  barcode: string;
  type: ProductType;
  category_id: string;
  tax_id: string;
  price: number;
  cost: number;
  currency: string;
  tax_included: boolean;
  active: boolean;
  base_unit_id: string;
  track_inventory: boolean;
  allow_fractional_quantity: boolean;
  track_batches: boolean;
  track_expiration: boolean;
  track_serial_numbers: boolean;
}

interface InventorySettingsValue {
  min_stock: number;
  reserved_stock: number;
}

@Component({
  selector: 'app-product-view',
  imports: [
    RecordField,
    AppIcon,
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    FocusTrapDirective,
  ],
  templateUrl: './product-view.html',
  styleUrl: './product-view.css',
})
export class ProductView {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(Auth);
  private readonly productService = inject(ProductService);
  private readonly categoryService = inject(CategoryService);
  private readonly setupCatalogService = inject(SetupCatalogService);

  private readonly initialSnapshot = signal<ProductFormValue | null>(null);
  private readonly inventoryInitialSettings = signal<InventorySettingsValue | null>(null);
  private readonly bypassPendingChanges = signal(false);
  private readonly formChangeTick = signal(0);
  private readonly inventoryFormChangeTick = signal(0);

  private discardPromise: Promise<boolean> | null = null;
  private discardResolver: ((decision: boolean) => void) | null = null;

  readonly selectedProduct = this.productService.selectedProduct;
  readonly inventorySummary = this.productService.inventorySummary;
  readonly inventoryMovements = this.productService.inventoryMovements;
  readonly categories = this.categoryService.categories;
  readonly isLoading = this.productService.isLoading;
  readonly error = this.productService.error;
  readonly taxes = signal<Tax[]>([]);
  readonly units = signal<UnitOfMeasure[]>([]);
  readonly editingFields = signal<Set<EditableField>>(new Set<EditableField>());
  readonly showUnsavedChangesDialog = signal(false);
  readonly showDeleteDialog = signal(false);
  readonly uploadingImage = signal(false);
  readonly isEditingAnyField = computed(() => this.editingFields().size > 0);
  readonly canUpdateProduct = computed(() => this.auth.hasPermission(PERMISSIONS.PRODUCTS_UPDATE));
  readonly canDeleteProduct = computed(() => this.auth.hasPermission(PERMISSIONS.PRODUCTS_DELETE));
  readonly canReadInventory = computed(() => this.auth.hasPermission(PERMISSIONS.INVENTORY_READ));
  readonly canManageInventory = computed(() =>
    this.auth.hasAnyPermission([PERMISSIONS.INVENTORY_ADJUST, PERMISSIONS.INVENTORY_MOVE]),
  );

  readonly productTypes: { label: string; value: ProductType }[] = [
    { label: 'Producto', value: 'product' },
    { label: 'Servicio', value: 'service' },
    { label: 'Materia prima', value: 'raw_material' },
  ];

  readonly movementTypes: { label: string; value: InventoryMovementType }[] = [
    { label: 'Entrada', value: 'in' },
    { label: 'Salida', value: 'out' },
    { label: 'Ajuste', value: 'adjustment' },
    { label: 'Merma', value: 'shrinkage' },
  ];

  readonly productForm = this.fb.nonNullable.group({
    name: [{ value: '', disabled: true }, [Validators.required, Validators.minLength(3)]],
    description: [{ value: '', disabled: true }],
    sku: [{ value: '', disabled: true }],
    barcode: [{ value: '', disabled: true }],
    type: [{ value: 'product' as ProductType, disabled: true }],
    category_id: [{ value: '', disabled: true }],
    tax_id: [{ value: '', disabled: true }],
    price: [{ value: 0, disabled: true }, [Validators.min(0)]],
    cost: [{ value: 0, disabled: true }, [Validators.min(0)]],
    currency: [{ value: 'USD', disabled: true }],
    tax_included: [{ value: false, disabled: true }],
    active: [{ value: true, disabled: true }],
    base_unit_id: [{ value: '', disabled: true }, [Validators.required]],
    track_inventory: [{ value: true, disabled: true }],
    allow_fractional_quantity: [{ value: false, disabled: true }],
    track_batches: [{ value: false, disabled: true }],
    track_expiration: [{ value: false, disabled: true }],
    track_serial_numbers: [{ value: false, disabled: true }],
  });

  readonly inventoryForm = this.fb.nonNullable.group({
    type: ['in' as InventoryMovementType],
    quantity: [0, [Validators.required, Validators.min(0)]],
    unit_cost: [0, [Validators.min(0)]],
    min_stock: [0, [Validators.min(0)]],
    reserved_stock: [0, [Validators.min(0)]],
    batch: [''],
    reason: [''],
  });

  private readonly productFormValue = computed(() => {
    this.formChangeTick();
    return this.productForm.getRawValue();
  });

  readonly productName = computed(() => {
    const name = this.productFormValue().name.trim();
    return name.length > 0 ? name : 'Producto sin nombre';
  });

  readonly productTypeLabel = computed(() => this.getTypeLabel(this.productFormValue().type));
  readonly statusLabel = computed(() => (this.productFormValue().active ? 'Activo' : 'Inactivo'));
  readonly isStockManaged = computed(() => {
    this.formChangeTick();
    const value = this.productForm.getRawValue();
    return value.type !== 'service' && value.track_inventory;
  });

  readonly quantityStep = computed(() => {
    this.formChangeTick();
    const value = this.productForm.getRawValue();
    if (!value.allow_fractional_quantity) return '1';
    const precision = Math.min(6, Math.max(1, this.selectedUnit()?.decimal_precision ?? 6));
    return (1 / 10 ** precision).toFixed(precision);
  });

  readonly selectedUnit = computed(() => {
    this.formChangeTick();
    const unitId = this.productForm.getRawValue().base_unit_id;
    return (
      this.units().find((unit) => unit.id === unitId) ?? this.selectedProduct()?.base_unit ?? null
    );
  });

  readonly isCapabilityEditing = computed(() => this.editingFields().has('base_unit_id'));

  readonly hasUnsavedChanges = computed(() => {
    this.formChangeTick();

    if (this.bypassPendingChanges()) {
      return false;
    }

    const initial = this.initialSnapshot();
    if (!initial) {
      return false;
    }

    return !this.areFormValuesEqual(initial, this.getNormalizedFormValue());
  });

  readonly hasInventoryDraftChanges = computed(() => {
    this.inventoryFormChangeTick();

    if (this.bypassPendingChanges() || !this.isStockManaged()) {
      return false;
    }

    const initial = this.inventoryInitialSettings();
    if (!initial) {
      return false;
    }

    const value = this.inventoryForm.getRawValue();
    const quantity = this.normalizeNumber(value.quantity);
    const minStock = this.normalizeNumber(value.min_stock);
    const reservedStock = this.normalizeNumber(value.reserved_stock);
    const batch = this.normalizeOptionalString(value.batch);
    const reason = this.normalizeOptionalString(value.reason);
    const currentStock = this.normalizeNumber(this.inventorySummary()?.stock);

    return (
      quantity > 0 ||
      (value.type === 'adjustment' && quantity !== currentStock) ||
      batch.length > 0 ||
      reason.length > 0 ||
      minStock !== initial.min_stock ||
      reservedStock !== initial.reserved_stock
    );
  });

  constructor() {
    this.productForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.formChangeTick.update((current) => current + 1);
    });

    this.inventoryForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.inventoryFormChangeTick.update((current) => current + 1);
    });

    this.loadInitialData();

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const productId = params.get('id');
      if (!productId) {
        void this.router.navigate(['/products']);
        return;
      }

      this.loadProduct(productId);
    });
  }

  @HostListener('window:beforeunload', ['$event'])
  handleBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.hasPendingChanges()) {
      return;
    }

    event.preventDefault();
    event.returnValue = '';
  }

  hasPendingChanges(): boolean {
    return this.hasUnsavedChanges() || this.hasInventoryDraftChanges();
  }

  confirmDiscardChanges(): Promise<boolean> {
    if (this.discardPromise) {
      return this.discardPromise;
    }

    this.showUnsavedChangesDialog.set(true);
    this.discardPromise = new Promise<boolean>((resolve) => {
      this.discardResolver = resolve;
    });

    return this.discardPromise;
  }

  goBack(): void {
    void this.router.navigate(['/products']);
  }

  onBackOrCancel(): void {
    if (this.isEditingAnyField()) {
      this.cancelEdition();
      return;
    }

    this.goBack();
  }

  reloadProduct(): void {
    const productId = this.route.snapshot.paramMap.get('id');
    if (!productId) {
      return;
    }

    this.loadProduct(productId);
  }

  onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const product = this.selectedProduct();
    if (!file || !product || (product.images?.length ?? 0) >= 5) return;

    this.uploadingImage.set(true);
    this.productService.uploadImage(product.id, file).subscribe({
      next: () => {
        input.value = '';
        this.uploadingImage.set(false);
      },
      error: () => this.uploadingImage.set(false),
    });
  }

  removeImage(imageId: string): void {
    const product = this.selectedProduct();
    if (!product || !this.canUpdateProduct()) return;
    this.productService.deleteImage(product.id, imageId).subscribe();
  }

  reloadInventory(): void {
    if (!this.canReadInventory()) {
      return;
    }

    const productId = this.route.snapshot.paramMap.get('id');
    if (!productId) {
      return;
    }

    this.loadInventory(productId);
  }

  isFieldEditing(field: EditableField): boolean {
    return this.editingFields().has(field);
  }

  toggleFieldEdition(field: EditableField): void {
    if (this.isLoading() || !this.canUpdateProduct()) {
      return;
    }

    const control = this.productForm.get(field);
    if (!control) {
      return;
    }

    if (control.disabled) {
      control.enable({ emitEvent: false });
      this.updateFieldEditionState(field, true);
      return;
    }

    if (control.invalid) {
      control.markAsTouched();
      return;
    }

    control.disable({ emitEvent: false });
    this.updateFieldEditionState(field, false);
  }

  toggleCapabilityEdition(): void {
    if (this.isLoading() || !this.canUpdateProduct()) return;
    const fields: EditableField[] = [
      'base_unit_id',
      'track_inventory',
      'allow_fractional_quantity',
      'track_batches',
      'track_expiration',
      'track_serial_numbers',
    ];
    const enable = !this.isCapabilityEditing();
    for (const field of fields) {
      const control = this.productForm.get(field);
      if (enable) control?.enable({ emitEvent: false });
      else control?.disable({ emitEvent: false });
      this.updateFieldEditionState(field, enable);
    }
    this.formChangeTick.update((current) => current + 1);
  }

  getFieldStateClasses(field: EditableField): string {
    if (this.isFieldEditing(field)) {
      return 'product-view-state-4';
    }

    return 'product-view-state-5';
  }

  onSaveChanges(): void {
    if (!this.canUpdateProduct()) {
      return;
    }

    if (!this.hasUnsavedChanges()) {
      return;
    }

    if (this.productForm.invalid) {
      this.markEnabledControlsAsTouched();
      return;
    }

    const product = this.selectedProduct();
    if (!product) {
      return;
    }

    // console.log(product);

    this.productService
      .edit(product.id, this.buildUpdatePayload(product))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updatedProduct) => {
          this.applyProductToForm(updatedProduct);
          this.loadInventory(updatedProduct.id);
        },
        error: () => undefined,
      });
  }

  onRegisterInventoryMovement(): void {
    if (!this.canManageInventory()) {
      return;
    }

    const product = this.selectedProduct();
    if (!product || !this.isStockManaged()) {
      return;
    }

    if (
      this.inventoryForm.invalid ||
      !this.isInventoryQuantityValid() ||
      !this.isInventoryReasonValid()
    ) {
      this.inventoryForm.markAllAsTouched();
      return;
    }

    this.productService
      .registerInventoryMovement(product.id, this.buildInventoryMovementPayload())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.resetInventoryFormFromSummary(),
        error: () => undefined,
      });
  }

  openDeleteDialog(): void {
    if (this.isLoading() || !this.canDeleteProduct()) {
      return;
    }

    this.showDeleteDialog.set(true);
  }

  closeDeleteDialog(): void {
    this.showDeleteDialog.set(false);
  }

  onDelete(): void {
    if (!this.canDeleteProduct()) {
      return;
    }

    const product = this.selectedProduct();
    if (!product) {
      return;
    }

    this.productService
      .softDelete(product.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.bypassPendingChanges.set(true);
          this.showDeleteDialog.set(false);
          void this.router.navigate(['/products']);
        },
        error: () => undefined,
      });
  }

  stayOnPage(): void {
    this.resolveDiscardDecision(false);
  }

  continueWithoutSavingChanges(): void {
    this.resolveDiscardDecision(true);
  }

  cancelEdition(): void {
    const initial = this.initialSnapshot();
    if (!initial) {
      return;
    }

    this.productForm.reset(initial, { emitEvent: false });
    this.disableAllFields();
    this.editingFields.set(new Set<EditableField>());
    this.productForm.markAsPristine();
    this.productForm.markAsUntouched();
    this.formChangeTick.update((current) => current + 1);
  }

  clearInventoryDraft(): void {
    this.resetInventoryFormFromSummary();
  }

  getTypeLabel(type: ProductType): string {
    return this.productTypes.find((item) => item.value === type)?.label ?? 'Producto';
  }

  getMovementTypeLabel(type: InventoryMovementType): string {
    const selected = this.movementTypes.find((movementType) => movementType.value === type);
    return selected?.label ?? 'Movimiento';
  }

  getCategoryLabel(categoryId: string): string {
    if (!categoryId) {
      return 'Sin categoria';
    }

    const category = this.categories().find((item) => String(item.id) === String(categoryId));
    return category?.name ?? this.selectedProduct()?.category_name ?? 'Sin categoria';
  }

  getTaxLabel(taxId: string): string {
    if (!taxId) {
      return 'Sin impuesto';
    }

    const tax = this.taxes().find((item) => String(item.id) === String(taxId));
    return tax ? `${tax.name} (${tax.percentage}%)` : 'Impuesto seleccionado';
  }

  getStockStatusLabel(): string {
    if (!this.isStockManaged()) {
      return 'Sin inventario';
    }

    const summary = this.inventorySummary();
    if (!summary || Number(summary.available_stock) <= 0) {
      return 'Sin stock';
    }

    if (
      summary.min_stock !== null &&
      summary.min_stock !== undefined &&
      Number(summary.available_stock) <= Number(summary.min_stock)
    ) {
      return 'Stock bajo';
    }

    return 'Disponible';
  }

  getStockStatusClasses(): string {
    const label = this.getStockStatusLabel();

    if (label === 'Disponible') {
      return 'product-view-state-6';
    }

    if (label === 'Stock bajo') {
      return 'product-view-state-7';
    }

    return 'product-view-state-8';
  }

  getErrorMessage(
    fieldName: 'name' | 'price' | 'cost' | 'quantity' | 'min_stock' | 'reserved_stock',
  ): string {
    const control =
      fieldName === 'quantity' || fieldName === 'min_stock' || fieldName === 'reserved_stock'
        ? this.inventoryForm.get(fieldName)
        : this.productForm.get(fieldName);

    if (!control || !control.errors || !control.touched) {
      return '';
    }

    if (control.errors['required']) {
      return 'Este campo es obligatorio';
    }

    if (control.errors['minlength']) {
      return `Minimo ${control.errors['minlength'].requiredLength} caracteres`;
    }

    if (control.errors['min']) {
      return 'El valor no puede ser negativo';
    }

    return 'Campo invalido';
  }

  getInventoryQuantityError(): string {
    const value = this.inventoryForm.getRawValue();
    const quantity = this.normalizeNumber(value.quantity);

    if (this.inventoryForm.get('quantity')?.touched && !this.isInventoryQuantityValid()) {
      return value.type === 'adjustment'
        ? 'El ajuste no puede ser negativo'
        : 'La cantidad debe ser mayor a cero';
    }

    if (quantity < 0) {
      return 'La cantidad no puede ser negativa';
    }

    return this.getErrorMessage('quantity');
  }

  getInventoryReasonError(): string {
    if (this.inventoryForm.getRawValue().type !== 'shrinkage') return '';
    return this.normalizeOptionalString(this.inventoryForm.getRawValue().reason).length > 0
      ? ''
      : 'Indica por qué se produjo la merma.';
  }

  formatMovementDate(value: string | null | undefined): string {
    if (!value) {
      return 'Sin fecha';
    }

    return new Intl.DateTimeFormat('es-EC', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));
  }

  private loadInitialData(): void {
    this.categoryService
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => undefined });

    this.setupCatalogService
      .listTaxes()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (taxes) => this.taxes.set(taxes),
        error: () => undefined,
      });

    this.productService
      .listUnitsOfMeasure()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (units) => this.units.set(units),
        error: () => undefined,
      });
  }

  private loadProduct(productId: string): void {
    this.productService
      .show(productId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (product) => {
          this.applyProductToForm(product);
        },
        error: () => undefined,
      });
  }

  private loadInventory(productId: string): void {
    if (!this.canReadInventory()) {
      this.inventorySummary.set(null);
      this.inventoryMovements.set([]);
      this.resetInventoryFormFromSummary();
      return;
    }

    this.productService
      .getInventory(productId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.resetInventoryFormFromSummary(),
        error: () => undefined,
      });
  }

  private applyProductToForm(product: Product): void {
    const formValue = this.mapProductToFormValue(product);

    this.productForm.reset(formValue, { emitEvent: false });
    this.disableAllFields();
    this.editingFields.set(new Set<EditableField>());
    this.initialSnapshot.set(formValue);
    this.bypassPendingChanges.set(false);
    this.productForm.markAsPristine();
    this.productForm.markAsUntouched();
    this.formChangeTick.update((current) => current + 1);
  }

  private mapProductToFormValue(product: Product): ProductFormValue {
    return {
      name: this.normalizeRequiredString(product.name),
      description: this.normalizeOptionalString(product.description),
      sku: this.normalizeOptionalString(product.sku),
      barcode: this.normalizeOptionalString(product.barcode),
      type: this.normalizeProductType(product.type),
      category_id: this.normalizeOptionalString(product.category_id),
      tax_id: this.normalizeOptionalString(product.tax_id),
      price: this.normalizeNumber(product.price),
      cost: this.normalizeNumber(product.cost),
      currency: this.normalizeCurrency(product.currency),
      tax_included: this.resolveBoolean(product.tax_included, false),
      active: this.resolveBoolean(product.active, true),
      base_unit_id: this.normalizeOptionalString(product.base_unit_id),
      track_inventory: this.resolveBoolean(product.track_inventory, product.type !== 'service'),
      allow_fractional_quantity: this.resolveBoolean(product.allow_fractional_quantity, false),
      track_batches: this.resolveBoolean(product.track_batches, false),
      track_expiration: this.resolveBoolean(product.track_expiration, false),
      track_serial_numbers: this.resolveBoolean(product.track_serial_numbers, false),
    };
  }

  private getNormalizedFormValue(): ProductFormValue {
    const rawValue = this.productForm.getRawValue();
    return {
      name: this.normalizeRequiredString(rawValue.name),
      description: this.normalizeOptionalString(rawValue.description),
      sku: this.normalizeOptionalString(rawValue.sku),
      barcode: this.normalizeOptionalString(rawValue.barcode),
      type: this.normalizeProductType(rawValue.type),
      category_id: this.normalizeOptionalString(rawValue.category_id),
      tax_id: this.normalizeOptionalString(rawValue.tax_id),
      price: this.normalizeNumber(rawValue.price),
      cost: this.normalizeNumber(rawValue.cost),
      currency: this.normalizeCurrency(rawValue.currency),
      tax_included: this.resolveBoolean(rawValue.tax_included, false),
      active: this.resolveBoolean(rawValue.active, true),
      base_unit_id: this.normalizeOptionalString(rawValue.base_unit_id),
      track_inventory:
        rawValue.type !== 'service' && this.resolveBoolean(rawValue.track_inventory, true),
      allow_fractional_quantity: this.resolveBoolean(rawValue.allow_fractional_quantity, false),
      track_batches:
        rawValue.type !== 'service' &&
        this.resolveBoolean(rawValue.track_inventory, true) &&
        this.resolveBoolean(rawValue.track_batches, false),
      track_expiration:
        rawValue.type !== 'service' &&
        this.resolveBoolean(rawValue.track_inventory, true) &&
        this.resolveBoolean(rawValue.track_expiration, false),
      track_serial_numbers:
        rawValue.type !== 'service' &&
        this.resolveBoolean(rawValue.track_inventory, true) &&
        this.resolveBoolean(rawValue.track_serial_numbers, false),
    };
  }

  private buildUpdatePayload(product: Product): ProductPayload {
    const value = this.getNormalizedFormValue();
    const initial = this.initialSnapshot();
    const payload: ProductPayload = {
      name: value.name,
      description: this.normalizeOptionalPayloadField(value.description),
      sku: this.normalizeOptionalPayloadField(value.sku),
      barcode: this.normalizeOptionalPayloadField(value.barcode),
      category_id: this.normalizeOptionalPayloadField(value.category_id),
      tax_id: this.normalizeOptionalPayloadField(value.tax_id),
      type: value.type,
      active: value.active,
      tax_included: value.tax_included,
      base_unit_id: value.base_unit_id,
      track_inventory: value.track_inventory,
      allow_fractional_quantity: value.allow_fractional_quantity,
      track_batches: value.track_batches,
      track_expiration: value.track_expiration,
      track_serial_numbers: value.track_serial_numbers,
    };

    const companyId = this.normalizeCompanyId(product.company_id);
    if (companyId) {
      payload.company_id = companyId;
    }

    if (!initial || value.price !== initial.price || value.currency !== initial.currency) {
      payload.price = value.price;
      payload.currency = value.currency;
      payload.price_type = 'sale';
    }

    return payload;
  }

  private buildInventoryMovementPayload(): InventoryMovementPayload {
    const value = this.inventoryForm.getRawValue();

    return {
      type: value.type,
      quantity: this.normalizeNumber(value.quantity),
      unit_cost:
        value.type === 'out' || value.type === 'shrinkage'
          ? null
          : this.normalizeNumber(value.unit_cost),
      batch: this.normalizeOptionalPayloadField(value.batch),
      reason: this.normalizeOptionalPayloadField(value.reason),
      min_stock: this.normalizeNumber(value.min_stock),
      reserved_stock: this.normalizeNumber(value.reserved_stock),
    };
  }

  private resetInventoryFormFromSummary(): void {
    const summary = this.inventorySummary();
    const settings = {
      min_stock: this.normalizeNumber(summary?.min_stock),
      reserved_stock: this.normalizeNumber(summary?.reserved_stock),
    };

    this.inventoryInitialSettings.set(settings);
    this.inventoryForm.reset(
      {
        type: 'in',
        quantity: 0,
        unit_cost: this.normalizeNumber(summary?.average_unit_cost),
        min_stock: settings.min_stock,
        reserved_stock: settings.reserved_stock,
        batch: '',
        reason: '',
      },
      { emitEvent: false },
    );
    this.inventoryForm.markAsPristine();
    this.inventoryForm.markAsUntouched();
    this.inventoryFormChangeTick.update((current) => current + 1);
  }

  private isInventoryQuantityValid(): boolean {
    const value = this.inventoryForm.getRawValue();
    const quantity = this.normalizeNumber(value.quantity);

    if (value.type === 'adjustment') {
      return quantity >= 0;
    }

    return quantity > 0;
  }

  private isInventoryReasonValid(): boolean {
    const value = this.inventoryForm.getRawValue();
    return value.type !== 'shrinkage' || this.normalizeOptionalString(value.reason).length > 0;
  }

  private disableAllFields(): void {
    const fields: EditableField[] = [
      'name',
      'description',
      'sku',
      'barcode',
      'type',
      'category_id',
      'tax_id',
      'price',
      'cost',
      'currency',
      'tax_included',
      'active',
      'base_unit_id',
      'track_inventory',
      'allow_fractional_quantity',
      'track_batches',
      'track_expiration',
      'track_serial_numbers',
    ];

    for (const field of fields) {
      const control = this.productForm.get(field);
      if (control && control.enabled) {
        control.disable({ emitEvent: false });
      }
    }
  }

  private markEnabledControlsAsTouched(): void {
    const controls = this.productForm.controls;
    for (const control of Object.values(controls)) {
      if (control.enabled) {
        control.markAsTouched();
      }
    }
  }

  private updateFieldEditionState(field: EditableField, isEditing: boolean): void {
    this.editingFields.update((current) => {
      const next = new Set(current);

      if (isEditing) {
        next.add(field);
      } else {
        next.delete(field);
      }

      return next;
    });
  }

  private resolveDiscardDecision(decision: boolean): void {
    this.showUnsavedChangesDialog.set(false);

    const resolver = this.discardResolver;
    this.discardResolver = null;
    this.discardPromise = null;

    if (!resolver) {
      return;
    }

    resolver(decision);
  }

  private normalizeRequiredString(value: unknown): string {
    if (typeof value !== 'string') {
      return '';
    }

    return value.trim();
  }

  private normalizeOptionalString(value: unknown): string {
    if (typeof value !== 'string') {
      return '';
    }

    return value.trim();
  }

  private normalizeOptionalPayloadField(value: string): string | null {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private normalizeProductType(value: unknown): ProductType {
    return value === 'service' ? 'service' : value === 'raw_material' ? 'raw_material' : 'product';
  }

  private normalizeCurrency(value: unknown): string {
    if (typeof value !== 'string') {
      return 'USD';
    }

    const trimmed = value.trim().toUpperCase();
    return trimmed.length > 0 ? trimmed : 'USD';
  }

  private normalizeNumber(value: unknown): number {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string') {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : 0;
    }

    return 0;
  }

  private normalizeCompanyId(value: unknown): string | null {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value);
    }

    if (typeof value === 'string') {
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    }

    return null;
  }

  private resolveBoolean(value: unknown, fallback: boolean): boolean {
    if (typeof value === 'boolean') {
      return value;
    }

    return fallback;
  }

  private areFormValuesEqual(current: ProductFormValue, previous: ProductFormValue): boolean {
    return (
      current.name === previous.name &&
      current.description === previous.description &&
      current.sku === previous.sku &&
      current.barcode === previous.barcode &&
      current.type === previous.type &&
      current.category_id === previous.category_id &&
      current.tax_id === previous.tax_id &&
      current.price === previous.price &&
      current.cost === previous.cost &&
      current.currency === previous.currency &&
      current.tax_included === previous.tax_included &&
      current.active === previous.active &&
      current.base_unit_id === previous.base_unit_id &&
      current.track_inventory === previous.track_inventory &&
      current.allow_fractional_quantity === previous.allow_fractional_quantity &&
      current.track_batches === previous.track_batches &&
      current.track_expiration === previous.track_expiration &&
      current.track_serial_numbers === previous.track_serial_numbers
    );
  }
}
