import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { Component, DestroyRef, HostListener, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { CategoryService } from '../../services/category';
import { CreateCategoryrequest } from '../../models/category.model';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormHelper } from '../../../../core/helpers/form.helper';
import { TextUtil } from '../../../../utils/text.util';
import { FocusTrapDirective } from '../../../../shared/directives/focus-trap.directive';
import { HasPendingChanges } from '../../../../shared/guards/pending-changes.guard';

@Component({
  selector: 'app-category-new',
  imports: [AppIcon, ReactiveFormsModule, FocusTrapDirective],
  templateUrl: './category-new.html',
  styleUrl: './category-new.css',
})
export class CategoryNew implements HasPendingChanges {
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly categoryService = inject(CategoryService);

  readonly isLoading = this.categoryService.isLoading;
  readonly error = this.categoryService.error;
  readonly succesMessage = this.categoryService.successMessage;

  readonly categoryForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    description: [''],
  })

  onSubmit():void {
    if (this.categoryForm.invalid){
      FormHelper.markFormGroupTouched(this.categoryForm);
      return;
    }

    const value = this.categoryForm.getRawValue();
    const payload: CreateCategoryrequest = {
      name: value.name.trim(),
      description: TextUtil.normalizeOptionalField(value.description)?.trim()
    }

    this.categoryService.create(payload).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.categoryForm.markAsPristine();
        this.goBack();
      },
      error: () => undefined
    })
  }

  getErrorMessage(fieldName: 'name' | 'description'): string {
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

    if (control.errors['email']) {
      return 'Ingresa un correo valido';
    }

    return 'Campo invalido';

  }

  ngOnDestroy(): void {
    this.categoryService.clearMessages();
  }

  goBack(): void {
    void this.router.navigate(['/categories']);
  }

  hasPendingChanges(): boolean {
    return this.categoryForm.dirty;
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
}
