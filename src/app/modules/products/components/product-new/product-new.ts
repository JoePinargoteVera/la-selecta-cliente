import { RecordField } from '../../../../shared/components/record-field/record-field';
import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  HostListener,
  inject,
  signal,
  ViewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { CategoryService } from '../../../categories/services/category';
import { ProductPayload, UnitOfMeasure } from '../../models/product.models';
import { ProductService } from '../../services/product.service';
import { SetupCatalogService } from '../../../settings/services/setup-catalog.service';
import { Tax } from '../../../settings/models/setup.models';
import { FocusTrapDirective } from '../../../../shared/directives/focus-trap.directive';
import { HasPendingChanges } from '../../../../shared/guards/pending-changes.guard';
import { Auth } from '../../../auth/service/auth';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';

@Component({
  selector: 'app-product-new',
  imports: [RecordField, AppIcon, CommonModule, ReactiveFormsModule, FocusTrapDirective],
  templateUrl: './product-new.html',
  styleUrl: './product-new.css',
})
export class ProductNew implements AfterViewInit, HasPendingChanges {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productService = inject(ProductService);
  private readonly categoryService = inject(CategoryService);
  private readonly setupCatalogService = inject(SetupCatalogService);
  private readonly auth = inject(Auth);
  readonly canCreateCategory = this.auth.hasPermission(PERMISSIONS.CATEGORIES_CREATE);

  readonly categories = this.categoryService.categories;
  readonly isLoading = this.productService.isLoading;
  readonly apiError = this.productService.error;
  readonly taxes = signal<Tax[]>([]);
  readonly units = signal<UnitOfMeasure[]>([]);
  readonly barcodeStatus = signal<'idle' | 'checking' | 'captured' | 'duplicate' | 'error'>('idle');
  readonly barcodeMessage = signal('Escanea el código y presiona Enter.');

  @ViewChild('barcodeInput') private barcodeInput?: ElementRef<HTMLInputElement>;
  @ViewChild('nameInput') private nameInput?: ElementRef<HTMLInputElement>;

  private barcodeCheckId = 0;
  readonly creatingCategory = signal(false);
  readonly categoryName = signal('');
  readonly categorySaving = signal(false);
  readonly categoryError = signal('');

  readonly productForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    description: [''],
    sku: [''],
    barcode: [''],
    type: ['product' as 'product' | 'service' | 'raw_material'],
    base_unit_id: ['', Validators.required],
    track_inventory: [true],
    minimum_stock: [null as number | null, [Validators.required, Validators.min(0)]],
    allow_fractional_quantity: [false],
    track_batches: [false],
    track_expiration: [false],
    track_serial_numbers: [false],
    category_id: [''],
    tax_id: [''],
    price: [0],
    tax_included: [false],
  });

  constructor() {
    effect(() => {
      if (this.isLoading()) {
        this.productForm.disable({ emitEvent: false });
      } else {
        this.productForm.enable({ emitEvent: false });
      }
    });

    this.loadInitialData();
    this.productForm.controls.type.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((type) => this.applyTypeDefaults(type));
    this.productForm.controls.track_inventory.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((tracked) => {
        if (!tracked) this.productForm.controls.minimum_stock.setValue(0);
      });
    this.productForm.controls.barcode.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.resetBarcodeFeedback());
  }

  ngAfterViewInit(): void {
    queueMicrotask(() => this.barcodeInput?.nativeElement.focus());
  }

  captureBarcode(event: Event): void {
    event.preventDefault();
    event.stopPropagation();

    const control = this.productForm.controls.barcode;
    const barcode = control.value.trim();
    control.setValue(barcode, { emitEvent: false });
    control.markAsDirty();

    if (!barcode) {
      this.barcodeStatus.set('error');
      this.barcodeMessage.set('El lector no capturó ningún código.');
      return;
    }

    const checkId = ++this.barcodeCheckId;
    this.barcodeStatus.set('checking');
    this.barcodeMessage.set('Comprobando el código…');
    this.productService
      .search(barcode, 5)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (products) => {
          if (checkId !== this.barcodeCheckId || control.value !== barcode) return;
          const duplicate = products.some((product) => product.barcode?.trim() === barcode);
          if (duplicate) {
            control.setErrors({ ...(control.errors ?? {}), barcodeTaken: true });
            control.markAsTouched();
            this.barcodeStatus.set('duplicate');
            this.barcodeMessage.set('Este código ya pertenece a otro producto.');
            this.barcodeInput?.nativeElement.focus();
            return;
          }

          this.removeBarcodeTakenError();
          this.barcodeStatus.set('captured');
          this.barcodeMessage.set(`Código ${barcode} capturado. Completa los datos del producto.`);
          this.nameInput?.nativeElement.focus();
        },
        error: () => {
          if (checkId !== this.barcodeCheckId) return;
          this.barcodeStatus.set('error');
          this.barcodeMessage.set(
            'No se pudo comprobar el código. Puedes continuar; se validará al guardar.',
          );
          this.nameInput?.nativeElement.focus();
        },
      });
  }

  onSubmit(): void {
    if (this.productForm.invalid) {
      this.productForm.markAllAsTouched();
      return;
    }

    const value = this.productForm.getRawValue();
    const payload: ProductPayload = {
      name: value.name.trim(),
      description: this.normalizeOptionalString(value.description),
      sku: this.normalizeOptionalString(value.sku),
      barcode: this.normalizeOptionalString(value.barcode),
      type: value.type,
      base_unit_id: value.base_unit_id,
      track_inventory: value.type === 'service' ? false : value.track_inventory,
      minimum_stock:
        value.type === 'service' || !value.track_inventory ? 0 : Number(value.minimum_stock),
      allow_fractional_quantity: value.allow_fractional_quantity,
      track_batches: value.track_batches,
      track_expiration: value.track_expiration,
      track_serial_numbers: value.track_serial_numbers,
      category_id: this.normalizeOptionalString(value.category_id),
      tax_id: this.normalizeOptionalString(value.tax_id),
      tax_included: value.tax_included,
      price: Number(value.price) > 0 ? Number(value.price) : null,
    };

    this.productService
      .create(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.productForm.markAsPristine();
          this.goBack();
        },
      });
  }

  goBack(): void {
    void this.router.navigate(['/products']);
  }

  onCategoryChange(): void {
    if (this.productForm.controls.category_id.value !== '__create__') return;
    this.productForm.controls.category_id.setValue('');
    this.categoryError.set('');
    this.creatingCategory.set(true);
  }

  saveCategory(): void {
    const name = this.categoryName().trim();
    if (!name) {
      this.categoryError.set('Ingresa el nombre de la categoría.');
      return;
    }
    this.categorySaving.set(true);
    this.categoryError.set('');
    this.categoryService
      .create({ name, active: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (category) => {
          this.productForm.controls.category_id.setValue(category.id);
          this.productForm.controls.category_id.markAsDirty();
          this.categoryName.set('');
          this.creatingCategory.set(false);
          this.categorySaving.set(false);
        },
        error: () => {
          this.categoryError.set(this.categoryService.error() ?? 'No se pudo crear la categoría.');
          this.categorySaving.set(false);
        },
      });
  }

  hasPendingChanges(): boolean {
    return this.productForm.dirty;
  }

  confirmDiscardChanges(): boolean {
    return window.confirm('Tienes cambios sin guardar. ¿Deseas descartarlos y salir?');
  }

  @HostListener('window:beforeunload', ['$event'])
  protectPendingChanges(event: BeforeUnloadEvent): void {
    if (!this.hasPendingChanges()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  getError(fieldName: 'name'): string {
    const control = this.productForm.get(fieldName);
    if (!control || !control.errors || !control.touched) {
      return '';
    }

    if (control.errors['required']) {
      return 'Este campo es obligatorio';
    }

    if (control.errors['minlength']) {
      return `Minimo ${control.errors['minlength'].requiredLength} caracteres`;
    }

    return 'Campo invalido';
  }

  private loadInitialData(): void {
    this.categoryService.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();

    this.setupCatalogService
      .listTaxes()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((taxes) => this.taxes.set(taxes));

    this.productService
      .listUnitsOfMeasure()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((units) => {
        this.units.set(units);
        this.applyTypeDefaults(this.productForm.controls.type.value);
      });
  }

  private applyTypeDefaults(type: 'product' | 'service' | 'raw_material'): void {
    const unit = this.units().find(
      (item) => item.code === (type === 'service' ? 'service' : 'unit'),
    );
    const patch: Partial<typeof this.productForm.value> = {};
    if (!this.productForm.controls.base_unit_id.dirty && unit) patch.base_unit_id = unit.id;
    if (type === 'service') {
      patch.track_inventory = false;
      patch.minimum_stock = 0;
      patch.track_batches = false;
      patch.track_expiration = false;
      patch.track_serial_numbers = false;
    } else if (!this.productForm.controls.track_inventory.dirty) {
      patch.track_inventory = true;
    }
    this.productForm.patchValue(patch, { emitEvent: false });
  }

  private normalizeOptionalString(value: string): string | null {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private resetBarcodeFeedback(): void {
    this.barcodeCheckId++;
    this.removeBarcodeTakenError();
    this.barcodeStatus.set('idle');
    this.barcodeMessage.set('Escanea el código y presiona Enter.');
  }

  private removeBarcodeTakenError(): void {
    const control = this.productForm.controls.barcode;
    if (!control.hasError('barcodeTaken')) return;
    const { barcodeTaken: _barcodeTaken, ...remaining } = control.errors ?? {};
    control.setErrors(Object.keys(remaining).length > 0 ? remaining : null);
  }
}
