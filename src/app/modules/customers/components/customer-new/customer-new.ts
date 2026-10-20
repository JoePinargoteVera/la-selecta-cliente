import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { Component, DestroyRef, effect, HostListener, inject, OnDestroy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertService } from '../../../../shared/services/alert.service';
import { FocusTrapDirective } from '../../../../shared/directives/focus-trap.directive';
import { HasPendingChanges } from '../../../../shared/guards/pending-changes.guard';
import { CreatePartnerRequest } from '../../models/customer.models';
import { CustomerService } from '../../services/customer';

export type PartnerType = 'customer' | 'supplier';

export type IdentificationType = 'ci' | 'ruc' | 'passport';

@Component({
  selector: 'app-customer-new',
  imports: [AppIcon, ReactiveFormsModule, FocusTrapDirective],
  templateUrl: './customer-new.html',
  styleUrl: './customer-new.css',
})
export class CustomerNew implements OnDestroy, HasPendingChanges {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly customerService = inject(CustomerService);
  private readonly alertService = inject(AlertService);
  readonly partnerRole: PartnerType =
    this.route.snapshot.data['partnerRole'] === 'supplier' ? 'supplier' : 'customer';
  readonly partnerLabel = this.partnerRole === 'supplier' ? 'proveedor' : 'cliente';

  readonly identificationTypes: {
    label: string;
    value: IdentificationType;
  }[] = [
    {
      label: 'Cédula',
      value: 'ci',
    },
    {
      label: 'RUC',
      value: 'ruc',
    },
    {
      label: 'Pasaporte',
      value: 'passport',
    },
  ];

  readonly isLoading = this.customerService.isLoading;
  readonly apiError = this.customerService.error;
  readonly successMessage = this.customerService.successMessage;

  readonly customerForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    identification: ['', [Validators.required, Validators.minLength(10)]],
    email: ['', [Validators.email]],
    phone: [''],
    address: [''],
    identification_type: ['ci' as IdentificationType],
  });

  get identificationPlaceholder(): string {
    switch (this.customerForm.controls.identification_type.value) {
      case 'ci':
        return 'Cédula de 10 dígitos';
      case 'ruc':
        return 'RUC de 13 dígitos';
      case 'passport':
        return 'Número de pasaporte';
    }
  }

  constructor() {
    effect(() => {
      if (this.isLoading()) {
        this.customerForm.disable({ emitEvent: false });
      } else {
        this.customerForm.enable({ emitEvent: false });
      }
    });
  }

  onSubmit(): void {
    if (this.customerForm.invalid) {
      this.markFormGroupTouched();
      return;
    }

    const value = this.customerForm.getRawValue();
    const payload: CreatePartnerRequest = {
      name: value.name.trim(),
      identification: value.identification.trim(),
      email: this.normalizeOptionalField(value.email),
      phone: this.normalizeOptionalField(value.phone),
      address: this.normalizeOptionalField(value.address),
      type: this.partnerRole,
      roles: [this.partnerRole],
      identification_type: value.identification_type,
    };

    this.customerService
      .create(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.customerForm.markAsPristine();
          this.goBack();
        },
        error: () => undefined,
      });
  }

  goBack(): void {
    void this.router.navigate([this.partnerRole === 'supplier' ? '/suppliers' : '/customers']);
  }

  hasPendingChanges(): boolean {
    return this.customerForm.dirty;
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

  getErrorMessage(fieldName: 'name' | 'identification' | 'email'): string {
    const control = this.customerForm.get(fieldName);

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
    this.customerService.clearMessages();
  }

  private markFormGroupTouched(): void {
    Object.values(this.customerForm.controls).forEach((control) => {
      control.markAsTouched();
    });
  }

  private normalizeOptionalField(value: string): string | null {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
}
