import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { Auth } from '../../../auth/service/auth';
import { Category, UpdateCategoryRequest } from '../../models/category.model';
import { CategoryService } from '../../services/category';
import { FocusTrapDirective } from '../../../../shared/directives/focus-trap.directive';

type EditableField = 'name' | 'description' | 'active';

interface CategoryFormValue {
  name: string;
  description: string;
  active: boolean;
}

@Component({
  selector: 'app-category-view',
  imports: [AppIcon, CommonModule, ReactiveFormsModule, FocusTrapDirective],
  templateUrl: './category-view.html',
  styleUrl: './category-view.css',
})
export class CategoryView {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(Auth);
  private readonly categoryService = inject(CategoryService);

  private readonly initialSnapshot = signal<CategoryFormValue | null>(null);
  private readonly bypassPendingChanges = signal(false);
  private readonly formChangeTick = signal(0);

  private discardPromise: Promise<boolean> | null = null;
  private discardResolver: ((decision: boolean) => void) | null = null;

  readonly isLoading = this.categoryService.isLoading;
  readonly error = this.categoryService.error;
  readonly selectedCategory = this.categoryService.selectedCategory;
  readonly editingFields = signal<Set<EditableField>>(new Set<EditableField>());
  readonly showUnsavedChangesDialog = signal(false);
  readonly showDeleteDialog = signal(false);
  readonly isEditingAnyField = computed(() => this.editingFields().size > 0);
  readonly canUpdateCategory = computed(() => this.auth.hasPermission(PERMISSIONS.CATEGORIES_UPDATE));
  readonly canDeleteCategory = computed(() => this.auth.hasPermission(PERMISSIONS.CATEGORIES_DELETE));

  readonly categoryForm = this.fb.nonNullable.group({
    name: [{ value: '', disabled: true }, [Validators.required, Validators.minLength(3)]],
    description: [{ value: '', disabled: true }],
    active: [{ value: true, disabled: true }],
  });

  readonly categoryName = computed(() => {
    const name = this.categoryForm.getRawValue().name.trim();
    return name.length > 0 ? name : 'Categoria sin nombre';
  });

  readonly statusLabel = computed(() =>
    this.categoryForm.getRawValue().active ? 'Activa' : 'Inactiva',
  );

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

  constructor() {
    this.categoryForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.formChangeTick.update((current) => current + 1);
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = params.get('id');
      if (!id) {
        void this.router.navigate(['/categories']);
        return;
      }

      this.loadCategory(id);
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
    return this.hasUnsavedChanges();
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

  reloadCategory(): void {
    const categoryId = this.route.snapshot.paramMap.get('id');
    if (!categoryId) {
      return;
    }

    this.loadCategory(categoryId);
  }

  goBack(): void {
    void this.router.navigate(['/categories']);
  }

  onBackOrCancel(): void {
    if (this.isEditingAnyField()) {
      this.cancelEdition();
      return;
    }

    this.goBack();
  }

  isFieldEditing(field: EditableField): boolean {
    return this.editingFields().has(field);
  }

  toggleFieldEdition(field: EditableField): void {
    if (this.isLoading() || !this.canUpdateCategory()) {
      return;
    }

    const control = this.categoryForm.get(field);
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

  getFieldStateClasses(field: EditableField): string {
    if (this.isFieldEditing(field)) {
      return 'category-view-state-3';
    }

    return 'category-view-state-4';
  }

  onSaveChanges(): void {
    if (!this.canUpdateCategory()) {
      return;
    }

    if (!this.hasUnsavedChanges()) {
      return;
    }

    if (this.categoryForm.invalid) {
      this.markEnabledControlsAsTouched();
      return;
    }

    const category = this.selectedCategory();
    if (!category) {
      return;
    }

    this.categoryService
      .edit(category.id, this.buildUpdatePayload(category))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updatedCategory) => this.applyCategoryToForm(updatedCategory),
        error: () => undefined,
      });
  }

  openDeleteDialog(): void {
    if (this.isLoading() || !this.canDeleteCategory()) {
      return;
    }

    this.showDeleteDialog.set(true);
  }

  closeDeleteDialog(): void {
    this.showDeleteDialog.set(false);
  }

  onDelete(): void {
    if (!this.canDeleteCategory()) {
      return;
    }

    const category = this.selectedCategory();
    if (!category) {
      return;
    }

    this.categoryService
      .softDelete(category.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.bypassPendingChanges.set(true);
          this.showDeleteDialog.set(false);
          void this.router.navigate(['/categories']);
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

    this.categoryForm.reset(initial, { emitEvent: false });
    this.disableAllFields();
    this.editingFields.set(new Set<EditableField>());
    this.categoryForm.markAsPristine();
    this.categoryForm.markAsUntouched();
    this.formChangeTick.update((current) => current + 1);
  }

  getErrorMessage(fieldName: 'name'): string {
    const control = this.categoryForm.get(fieldName);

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

  private loadCategory(id: string): void {
    this.categoryService
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (category) => this.applyCategoryToForm(category),
        error: () => undefined,
      });
  }

  private applyCategoryToForm(category: Category): void {
    const formValue = this.mapCategoryToFormValue(category);

    this.categoryForm.reset(formValue, { emitEvent: false });
    this.disableAllFields();
    this.editingFields.set(new Set<EditableField>());
    this.initialSnapshot.set(formValue);
    this.bypassPendingChanges.set(false);
    this.categoryForm.markAsPristine();
    this.categoryForm.markAsUntouched();
    this.formChangeTick.update((current) => current + 1);
  }

  private mapCategoryToFormValue(category: Category): CategoryFormValue {
    return {
      name: this.normalizeRequiredString(category.name),
      description: this.normalizeOptionalString(category.description),
      active: this.resolveBoolean(category.active, true),
    };
  }

  private getNormalizedFormValue(): CategoryFormValue {
    const rawValue = this.categoryForm.getRawValue();
    return {
      name: this.normalizeRequiredString(rawValue.name),
      description: this.normalizeOptionalString(rawValue.description),
      active: this.resolveBoolean(rawValue.active, true),
    };
  }

  private buildUpdatePayload(category: Category): UpdateCategoryRequest {
    const value = this.getNormalizedFormValue();
    const payload: UpdateCategoryRequest = {
      name: value.name,
      description: this.normalizeOptionalPayloadField(value.description),
      active: value.active,
    };

    const companyId = this.normalizeCompanyId(category.company_id);
    if (companyId) {
      payload.company_id = companyId;
    }

    return payload;
  }

  private disableAllFields(): void {
    const fields: EditableField[] = ['name', 'description', 'active'];

    for (const field of fields) {
      const control = this.categoryForm.get(field);
      if (control && control.enabled) {
        control.disable({ emitEvent: false });
      }
    }
  }

  private markEnabledControlsAsTouched(): void {
    const controls = this.categoryForm.controls;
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

  private areFormValuesEqual(current: CategoryFormValue, previous: CategoryFormValue): boolean {
    return (
      current.name === previous.name &&
      current.description === previous.description &&
      current.active === previous.active
    );
  }
}
