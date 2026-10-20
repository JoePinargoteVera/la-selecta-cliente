import { RecordField } from '../../../../shared/components/record-field/record-field';
import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { Auth } from '../../../auth/service/auth';
import { Partner, UpdatePartnerRequest } from '../../models/customer.models';
import { CustomerService } from '../../services/customer';
import { FocusTrapDirective } from '../../../../shared/directives/focus-trap.directive';

export type PartnerType = 'customer' | 'supplier';
export type IdentificationType = 'ci' | 'ruc' | 'passport';

type EditableField =
  'name' | 'identification' | 'email' | 'phone' | 'address' | 'identification_type';

interface PartnerFormValue {
  name: string;
  identification: string;
  email: string;
  phone: string;
  address: string;
  roles: PartnerType[];
  identification_type: IdentificationType;
}

@Component({
  selector: 'app-customer-view',
  imports: [RecordField, AppIcon, CommonModule, ReactiveFormsModule, FocusTrapDirective],
  templateUrl: './customer-view.html',
  styleUrl: './customer-view.css',
})
export class CustomerView {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(Auth);
  private readonly customerService = inject(CustomerService);
  readonly partnerRole: PartnerType =
    this.route.snapshot.data['partnerRole'] === 'supplier' ? 'supplier' : 'customer';
  readonly partnerLabel = this.partnerRole === 'supplier' ? 'proveedor' : 'cliente';
  readonly partnerPlural = this.partnerRole === 'supplier' ? 'proveedores' : 'clientes';
  private readonly listRoute = this.partnerRole === 'supplier' ? '/suppliers' : '/customers';

  private readonly initialSnapshot = signal<PartnerFormValue | null>(null);
  private readonly bypassPendingChanges = signal(false);
  private readonly formChangeTick = signal(0);

  private discardPromise: Promise<boolean> | null = null;
  private discardResolver: ((decision: boolean) => void) | null = null;

  readonly identificationTypes: { label: string; value: IdentificationType }[] = [
    {
      label: 'Cedula',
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

  readonly selectedPartner = this.customerService.selectedPartner;
  readonly isLoading = this.customerService.isLoading;
  readonly apiError = this.customerService.error;
  readonly editingFields = signal<Set<EditableField>>(new Set<EditableField>());
  readonly showUnsavedChangesDialog = signal(false);
  readonly showDeleteDialog = signal(false);
  readonly isEditingAnyField = computed(() => this.editingFields().size > 0);
  readonly canUpdateCustomer = computed(() => this.auth.hasPermission(PERMISSIONS.PARTNERS_UPDATE));
  readonly canDeleteCustomer = computed(() => this.auth.hasPermission(PERMISSIONS.PARTNERS_DELETE));

  readonly customerForm = this.fb.nonNullable.group({
    name: [{ value: '', disabled: true }, [Validators.required, Validators.minLength(3)]],
    identification: [
      { value: '', disabled: true },
      [Validators.required, Validators.minLength(10)],
    ],
    email: [{ value: '', disabled: true }, [Validators.email]],
    phone: [{ value: '', disabled: true }],
    address: [{ value: '', disabled: true }],
    roles: [{ value: ['customer'] as PartnerType[], disabled: true }],
    identification_type: [{ value: 'ci' as IdentificationType, disabled: true }],
  });

  readonly customerName = computed(() => {
    this.formChangeTick();
    const name = this.customerForm.getRawValue().name.trim();
    return name.length > 0
      ? name
      : `${this.partnerRole === 'supplier' ? 'Proveedor' : 'Cliente'} sin nombre`;
  });

  readonly hasUnsavedChanges = computed(() => {
    this.formChangeTick();

    if (this.bypassPendingChanges()) {
      return false;
    }

    const initial = this.initialSnapshot();
    if (!initial) {
      return false;
    }

    const current = this.getNormalizedFormValue();
    return !this.areFormValuesEqual(initial, current);
  });

  constructor() {
    this.customerForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.formChangeTick.update((current) => current + 1);
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((paramMap) => {
      const partnerId = paramMap.get('id');
      if (!partnerId) {
        void this.router.navigate([this.listRoute]);
        return;
      }

      this.loadPartner(partnerId);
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

  reloadPartner(): void {
    const partnerId = this.route.snapshot.paramMap.get('id');
    if (!partnerId) {
      return;
    }

    this.loadPartner(partnerId);
  }

  goBack(): void {
    void this.router.navigate([this.listRoute]);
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
    if (this.isLoading() || !this.canUpdateCustomer()) {
      return;
    }

    const control = this.customerForm.get(field);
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
      return 'customer-view-state-3';
    }

    return 'customer-view-state-4';
  }

  onSaveChanges(): void {
    if (!this.canUpdateCustomer()) {
      return;
    }

    if (!this.hasUnsavedChanges()) {
      return;
    }

    if (this.customerForm.invalid) {
      this.markEnabledControlsAsTouched();
      return;
    }

    const partner = this.selectedPartner();
    if (!partner) {
      return;
    }

    const payload = this.buildUpdatePayload(partner);

    this.customerService
      .edit(partner.id, payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updatedPartner) => this.applyPartnerToForm(updatedPartner),
        error: () => undefined,
      });
  }

  openDeleteDialog(): void {
    if (this.isLoading() || !this.canDeleteCustomer()) {
      return;
    }

    this.showDeleteDialog.set(true);
  }

  closeDeleteDialog(): void {
    this.showDeleteDialog.set(false);
  }

  onDelete(): void {
    if (!this.canDeleteCustomer()) {
      return;
    }

    const partner = this.selectedPartner();
    if (!partner) {
      return;
    }

    this.customerService
      .softDelete(partner.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.bypassPendingChanges.set(true);
          this.showDeleteDialog.set(false);
          void this.router.navigate([this.listRoute]);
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

    this.customerForm.reset(initial, { emitEvent: false });
    this.disableAllFields();
    this.editingFields.set(new Set<EditableField>());
    this.customerForm.markAsPristine();
    this.customerForm.markAsUntouched();
    this.formChangeTick.update((current) => current + 1);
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

  getIdentificationTypeLabel(value: IdentificationType): string {
    const selected = this.identificationTypes.find((type) => type.value === value);
    return selected?.label ?? 'No definido';
  }

  private loadPartner(partnerId: string): void {
    this.customerService
      .show(partnerId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (partner) => this.applyPartnerToForm(partner),
        error: () => undefined,
      });
  }

  private applyPartnerToForm(partner: Partner): void {
    const formValue = this.mapPartnerToFormValue(partner);

    this.customerForm.reset(formValue, { emitEvent: false });
    this.disableAllFields();
    this.editingFields.set(new Set<EditableField>());
    this.initialSnapshot.set(formValue);
    this.bypassPendingChanges.set(false);
    this.customerForm.markAsPristine();
    this.customerForm.markAsUntouched();
    this.formChangeTick.update((current) => current + 1);
  }

  private mapPartnerToFormValue(partner: Partner): PartnerFormValue {
    return {
      name: this.normalizeRequiredString(partner.name),
      identification: this.normalizeRequiredString(partner.identification),
      email: this.normalizeOptionalString(partner.email),
      phone: this.normalizeOptionalString(partner.phone),
      address: this.normalizeOptionalString(partner.address),
      roles: this.normalizePartnerRoles(partner.roles, partner.type),
      identification_type: this.normalizeIdentificationType(partner.identification_type),
    };
  }

  private getNormalizedFormValue(): PartnerFormValue {
    const rawValue = this.customerForm.getRawValue();
    return {
      name: this.normalizeRequiredString(rawValue.name),
      identification: this.normalizeRequiredString(rawValue.identification),
      email: this.normalizeOptionalString(rawValue.email),
      phone: this.normalizeOptionalString(rawValue.phone),
      address: this.normalizeOptionalString(rawValue.address),
      roles: this.normalizePartnerRoles(rawValue.roles),
      identification_type: this.normalizeIdentificationType(rawValue.identification_type),
    };
  }

  private buildUpdatePayload(partner: Partner): UpdatePartnerRequest {
    const value = this.getNormalizedFormValue();
    const payload: UpdatePartnerRequest = {
      name: value.name,
      identification: value.identification,
      type: value.roles.includes('customer') ? 'customer' : 'supplier',
      roles: value.roles,
      identification_type: value.identification_type,
      email: this.normalizeOptionalPayloadField(value.email),
      phone: this.normalizeOptionalPayloadField(value.phone),
      address: this.normalizeOptionalPayloadField(value.address),
      active: this.resolveBoolean(partner.active, true),
    };

    const companyId = this.normalizeCompanyId(partner.company_id);
    if (companyId) {
      payload.company_id = companyId;
    }

    return payload;
  }

  private disableAllFields(): void {
    const fields: EditableField[] = [
      'name',
      'identification',
      'email',
      'phone',
      'address',
      'identification_type',
    ];

    for (const field of fields) {
      const control = this.customerForm.get(field);
      if (control && control.enabled) {
        control.disable({ emitEvent: false });
      }
    }
  }

  private markEnabledControlsAsTouched(): void {
    const controls = this.customerForm.controls;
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

  private normalizePartnerType(value: unknown): PartnerType {
    return value === 'supplier' ? 'supplier' : 'customer';
  }

  private normalizeIdentificationType(value: unknown): IdentificationType {
    if (value === 'ci' || value === 'ruc' || value === 'passport') {
      return value;
    }

    return 'ci';
  }

  private normalizePartnerRoles(value: unknown, fallback?: unknown): PartnerType[] {
    if (Array.isArray(value)) {
      const roles = value.filter(
        (role): role is PartnerType => role === 'customer' || role === 'supplier',
      );
      if (roles.length > 0) return Array.from(new Set(roles));
    }
    return [this.normalizePartnerType(fallback)];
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

  private areFormValuesEqual(current: PartnerFormValue, previous: PartnerFormValue): boolean {
    return (
      current.name === previous.name &&
      current.identification === previous.identification &&
      current.email === previous.email &&
      current.phone === previous.phone &&
      current.address === previous.address &&
      current.roles.join('|') === previous.roles.join('|') &&
      current.identification_type === previous.identification_type
    );
  }
}
