import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  HostListener,
  Input,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { extractValidationMessage } from '../../../../core/http/http-error.util';
import { AlertService } from '../../../../shared/services/alert.service';
import { FocusTrapDirective } from '../../../../shared/directives/focus-trap.directive';
import {
  CreateInvitationRequest,
  CreateRoleRequest,
  Role,
  UserManagement,
} from '../../models/setup.models';
import { AccessControlService } from '../../services/access-control.service';

@Component({
  selector: 'app-access-control',
  imports: [AppIcon,
    PaginateTableDirective,
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    FocusTrapDirective,
  ],
  templateUrl: './access-control.html',
  styleUrl: './access-control.css',
})
export class AccessControl implements OnInit {
  @Input() embedded = false;

  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly alerts = inject(AlertService);
  private readonly service = inject(AccessControlService);

  readonly roles = this.service.roles;
  readonly permissions = this.service.permissions;
  readonly users = this.service.users;
  readonly invitations = this.service.invitations;
  readonly invitationPagination = this.service.invitationPagination;
  readonly isLoading = this.service.isLoading;
  readonly error = this.service.error;
  readonly lastInvitationUrl = signal<string | null>(null);
  readonly creationDialog = signal<'role' | 'invitation' | null>(null);
  readonly roleAssignmentDialog = signal<{
    kind: 'user' | 'invitation';
    id: string;
    label: string;
  } | null>(null);
  readonly roleAssignmentRoleId = signal('');
  readonly openActions = signal<{ kind: 'user' | 'invitation'; id: string } | null>(null);
  readonly actionMenuPosition = signal({ top: 0, right: 0 });
  readonly busyIds = signal<Set<string>>(new Set());
  readonly invitationSubmitting = signal(false);

  readonly selectedRoleId = signal<string | null>(null);
  readonly selectedEntity = signal<string | null>(null);
  readonly selectedPermissionIds = signal<Set<string>>(new Set());
  readonly userRolesDraft = signal<Record<string, string>>({});
  readonly invitationRolesDraft = signal<Record<string, string>>({});

  readonly selectedRole = computed(() => {
    const roleId = this.selectedRoleId();
    if (!roleId) {
      return null;
    }

    return this.roles().find((role) => role.id === roleId) ?? null;
  });

  readonly permissionEntities = computed(() => {
    const groups = new Map<
      string,
      { key: string; label: string; total: number; selected: number }
    >();
    for (const permission of this.permissions()) {
      const entity = this.permissionEntity(permission.name);
      const group = groups.get(entity) ?? {
        key: entity,
        label: this.entityLabel(entity),
        total: 0,
        selected: 0,
      };
      group.total += 1;
      if (this.selectedPermissionIds().has(permission.id)) group.selected += 1;
      groups.set(entity, group);
    }
    return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, 'es'));
  });

  readonly visiblePermissions = computed(() => {
    const entity = this.selectedEntity();
    return entity
      ? this.permissions().filter((permission) => this.permissionEntity(permission.name) === entity)
      : [];
  });
  readonly canEditSelectedRole = computed(() => this.selectedRole()?.is_system !== true);

  readonly roleForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    description: [''],
    active: [true],
  });

  readonly userForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    role_id: ['', [Validators.required]],
  });

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.service
      .loadAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ roles, permissions, users, invitations }) => {
          this.initializeRoleSelection(roles);
          this.initializeEntitySelection(permissions);
          this.initializeUserDraft(users);
          this.invitationRolesDraft.set(
            Object.fromEntries(
              invitations.map((invitation) => [invitation.id, invitation.role.id]),
            ),
          );
        },
        error: () => undefined,
      });
  }

  createRole(): void {
    if (this.roleForm.invalid) {
      this.roleForm.markAllAsTouched();
      return;
    }

    const value = this.roleForm.getRawValue();
    const payload: CreateRoleRequest = {
      name: value.name.trim(),
      description: this.normalizeOptionalString(value.description),
      active: value.active,
    };

    this.service
      .createRole(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (createdRole) => {
          this.selectRole(createdRole);
          this.roleForm.reset({
            name: '',
            description: '',
            active: true,
          });
          this.closeCreationDialog();
        },
        error: () => undefined,
      });
  }

  createInvitation(): void {
    if (this.userForm.invalid) {
      this.userForm.markAllAsTouched();
      return;
    }

    const value = this.userForm.getRawValue();
    const payload: CreateInvitationRequest = {
      email: value.email.trim(),
      role_id: value.role_id,
    };

    this.invitationSubmitting.set(true);
    this.service
      .createInvitation(payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.invitationSubmitting.set(false)),
      )
      .subscribe({
        next: (created) => {
          this.lastInvitationUrl.set(
            created.data.invitation_url ??
              `${window.location.origin}/invite/${created.invitation_token}`,
          );
          this.userForm.reset({
            email: '',
            role_id: '',
          });
        },
        error: () => undefined,
      });
  }

  toggleActions(kind: 'user' | 'invitation', id: string, event: MouseEvent): void {
    event.stopPropagation();
    const current = this.openActions();
    if (current?.kind === kind && current.id === id) {
      this.openActions.set(null);
      return;
    }

    const trigger = event.currentTarget as HTMLElement;
    const rect = trigger.getBoundingClientRect();
    const menuHeight = kind === 'invitation' ? 184 : 96;
    const spaceBelow = window.innerHeight - rect.bottom;
    const preferredTop =
      spaceBelow >= menuHeight + 12 ? rect.bottom + 6 : rect.top - menuHeight - 6;
    const top = Math.max(8, Math.min(preferredTop, window.innerHeight - menuHeight - 8));

    this.actionMenuPosition.set({
      top,
      right: Math.max(8, window.innerWidth - rect.right),
    });
    this.openActions.set({ kind, id });
  }

  isActionsOpen(kind: 'user' | 'invitation', id: string): boolean {
    const current = this.openActions();
    return current?.kind === kind && current.id === id;
  }

  @HostListener('document:click')
  closeActions(): void {
    this.openActions.set(null);
  }

  @HostListener('window:resize')
  @HostListener('window:scroll')
  closeActionsOnViewportChange(): void {
    this.openActions.set(null);
  }

  openRoleAssignment(
    kind: 'user' | 'invitation',
    id: string,
    label: string,
    currentRoleId: string,
  ): void {
    this.openActions.set(null);
    this.roleAssignmentRoleId.set(currentRoleId);
    this.roleAssignmentDialog.set({ kind, id, label });
  }

  closeRoleAssignment(): void {
    this.roleAssignmentDialog.set(null);
    this.roleAssignmentRoleId.set('');
  }

  saveRoleAssignment(): void {
    const target = this.roleAssignmentDialog();
    const roleId = this.roleAssignmentRoleId();
    if (!target || !roleId) return;

    this.setBusy(target.id, true);
    if (target.kind === 'user') {
      this.service
        .syncUserRoles(target.id, [roleId])
        .pipe(
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.setBusy(target.id, false)),
        )
        .subscribe({ next: () => this.closeRoleAssignment(), error: () => undefined });
      return;
    }

    this.service
      .updateInvitationRole(target.id, roleId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.setBusy(target.id, false)),
      )
      .subscribe({ next: () => this.closeRoleAssignment(), error: () => undefined });
  }

  onInvitationRoleChange(invitationId: string, roleId: string): void {
    this.invitationRolesDraft.update((current) => ({ ...current, [invitationId]: roleId }));
  }

  saveInvitationRole(invitationId: string): void {
    const roleId = this.invitationRolesDraft()[invitationId];
    if (!roleId) return;
    this.service
      .updateInvitationRole(invitationId, roleId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  resendInvitation(invitationId: string): void {
    this.openActions.set(null);
    this.setBusy(invitationId, true);
    this.service
      .resendInvitation(invitationId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.setBusy(invitationId, false)),
      )
      .subscribe({ error: () => undefined });
  }

  cancelInvitation(invitationId: string): void {
    this.openActions.set(null);
    if (!window.confirm('¿Cancelar esta invitación? El enlace dejará de funcionar de inmediato.'))
      return;
    this.setBusy(invitationId, true);
    this.service
      .revokeInvitation(invitationId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.setBusy(invitationId, false)),
      )
      .subscribe({ error: () => undefined });
  }

  deleteUser(userId: string, name: string): void {
    this.openActions.set(null);
    if (!window.confirm(`¿Eliminar el acceso de ${name}?`)) return;
    this.setBusy(userId, true);
    this.service
      .deleteUser(userId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.setBusy(userId, false)),
      )
      .subscribe({ error: () => undefined });
  }

  copyInvitationLink(url: string | null): void {
    if (!url) {
      this.alerts.error(
        'Esta invitación antigua no tiene un enlace recuperable. Cancélala y crea una nueva.',
      );
      return;
    }

    navigator.clipboard.writeText(url).then(
      () => this.alerts.success('Enlace de invitación copiado'),
      () => this.alerts.error('No se pudo copiar el enlace. Inténtalo nuevamente.'),
    );
  }

  formatInvitationExpiry(value: string): string {
    return new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(value),
    );
  }

  isBusy(id: string): boolean {
    return this.busyIds().has(id);
  }

  private setBusy(id: string, busy: boolean): void {
    this.busyIds.update((current) => {
      const next = new Set(current);
      busy ? next.add(id) : next.delete(id);
      return next;
    });
  }

  selectRole(role: Role): void {
    this.selectedRoleId.set(role.id);
    const assignedPermissionIds = new Set(
      (role.permissions ?? []).map((permission) => permission.id),
    );
    this.selectedPermissionIds.set(assignedPermissionIds);
  }

  isPermissionSelected(permissionId: string): boolean {
    return this.selectedPermissionIds().has(permissionId);
  }

  togglePermission(permissionId: string): void {
    if (!this.canEditSelectedRole()) return;
    this.selectedPermissionIds.update((current) => {
      const next = new Set(current);
      if (next.has(permissionId)) {
        next.delete(permissionId);
      } else {
        next.add(permissionId);
      }

      return next;
    });
  }

  selectEntity(entity: string): void {
    this.selectedEntity.set(entity);
  }

  loadInvitationPage(page: number): void {
    this.service
      .loadInvitations(page)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => undefined });
  }

  openCreationDialog(dialog: 'role' | 'invitation'): void {
    if (dialog === 'invitation') this.lastInvitationUrl.set(null);
    this.creationDialog.set(dialog);
  }

  closeCreationDialog(): void {
    this.creationDialog.set(null);
  }

  entityLabel(entity: string): string {
    return (
      (
        {
          users: 'Usuarios',
          roles: 'Roles',
          permissions: 'Permisos',
          promotions: 'Promociones',
          partners: 'Clientes y proveedores',
          categories: 'Categorías',
          products: 'Productos',
          inventory: 'Inventario',
          documents: 'Facturas',
          payments: 'Cobros',
          receivables: 'Cuentas por cobrar',
          pos: 'Punto de venta',
          cash: 'Caja',
          purchases: 'Compras',
          payables: 'Cuentas por pagar',
          expenses: 'Gastos',
          reports: 'Reportes',
          settings: 'Configuración',
          sri: 'SRI',
          dashboard: 'Panel principal',
          audit_logs: 'Auditoría',
        } as Record<string, string>
      )[entity] ?? this.humanize(entity)
    );
  }

  permissionActionLabel(name: string): string {
    const action = name.split('.').slice(1).join('.');
    return (
      (
        {
          create: 'Crear',
          read: 'Consultar',
          update: 'Editar',
          delete: 'Eliminar',
          assign_roles: 'Asignar roles',
          update_price: 'Actualizar precio',
          update_cost: 'Actualizar costo',
          adjust: 'Ajustar existencias',
          move: 'Transferir existencias',
          issue: 'Emitir',
          cancel: 'Anular',
          send: 'Enviar',
          reverse: 'Revertir',
          use: 'Usar el punto de venta',
          sell: 'Cobrar ventas',
          discount: 'Aplicar descuentos',
          override_price: 'Cambiar precio',
          suspend_sale: 'Suspender venta',
          resume_sale: 'Reanudar venta',
          reprint: 'Reimprimir',
          refund: 'Procesar devoluciones',
          'registers.read': 'Consultar cajas',
          'registers.manage': 'Administrar cajas',
          'sessions.read': 'Consultar turnos',
          open: 'Abrir turno',
          close: 'Cerrar turno',
          cash_in: 'Registrar ingreso',
          cash_out: 'Registrar egreso',
          withdraw: 'Retirar efectivo',
          view_expected: 'Ver efectivo esperado',
          approve_difference: 'Aprobar diferencias',
          receive: 'Recibir compra',
          return: 'Registrar devolución',
          attach: 'Adjuntar archivos',
          pay: 'Registrar pago',
          export: 'Exportar',
          resend: 'Reenviar',
          check_status: 'Consultar estado',
          view: 'Ver',
        } as Record<string, string>
      )[action] ?? this.humanize(action)
    );
  }

  permissionDescription(name: string, description?: string | null): string {
    return description && description !== name
      ? description
      : `Permite ${this.permissionActionLabel(name).toLocaleLowerCase('es')} en ${this.entityLabel(this.permissionEntity(name)).toLocaleLowerCase('es')}.`;
  }

  entityDescription(entity: string): string {
    return (
      (
        {
          users: 'Administra usuarios, invitaciones y sus accesos al sistema.',
          roles: 'Define los perfiles que agrupan permisos para los usuarios.',
          permissions: 'Consulta las acciones disponibles para construir perfiles de acceso.',
          partners: 'Gestiona clientes y proveedores usados en ventas, compras y cobros.',
          categories: 'Organiza los productos y servicios del catálogo.',
          products: 'Gestiona productos, servicios, precios y costos del catálogo.',
          inventory: 'Controla existencias, ajustes y transferencias entre bodegas.',
          documents: 'Gestiona facturas y otros comprobantes de venta.',
          payments: 'Registra y consulta los cobros recibidos de clientes.',
          receivables: 'Consulta y gestiona valores pendientes de cobro.',
          pos: 'Controla las operaciones disponibles en la pantalla Punto de venta.',
          cash: 'Gestiona cajas administrativas, turnos y movimientos de efectivo.',
          promotions: 'Consulta y administra promociones aplicables a las ventas.',
          purchases: 'Gestiona órdenes, recepción y devoluciones de compras.',
          payables: 'Consulta y paga valores pendientes a proveedores.',
          expenses: 'Registra, paga y administra gastos del negocio.',
          reports: 'Consulta y exporta reportes operativos y financieros.',
          settings: 'Modifica la configuración general y fiscal de la empresa.',
          sri: 'Gestiona el envío y seguimiento de comprobantes ante el SRI.',
          dashboard: 'Controla el acceso al panel principal y sus indicadores.',
          audit_logs: 'Consulta el historial de acciones y cambios del sistema.',
        } as Record<string, string>
      )[entity] ?? `Permisos relacionados con ${this.entityLabel(entity).toLocaleLowerCase('es')}.`
    );
  }

  saveRolePermissions(): void {
    const roleId = this.selectedRoleId();
    if (!roleId || !this.canEditSelectedRole()) {
      return;
    }

    this.service
      .syncRolePermissions(roleId, Array.from(this.selectedPermissionIds()))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (role) => {
          this.selectRole(role);
        },
        error: () => undefined,
      });
  }

  getUserRole(user: UserManagement): string {
    const draftRoleId = this.userRolesDraft()[user.id];
    if (draftRoleId) {
      return draftRoleId;
    }

    return user.roles?.[0]?.id ?? '';
  }

  onUserRoleChange(userId: string, roleId: string): void {
    this.userRolesDraft.update((current) => ({
      ...current,
      [userId]: roleId,
    }));
  }

  saveUserRole(user: UserManagement): void {
    const roleId = this.getUserRole(user);
    if (!roleId) {
      return;
    }

    this.service
      .syncUserRoles(user.id, [roleId])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updatedUser) => {
          this.userRolesDraft.update((current) => ({
            ...current,
            [updatedUser.id]: updatedUser.roles?.[0]?.id ?? roleId,
          }));
        },
      });
  }

  getRoleFieldError(fieldName: 'name'): string {
    const control = this.roleForm.get(fieldName);
    return this.resolveFieldError(control?.touched ?? false, control?.errors ?? null);
  }

  getUserFieldError(fieldName: 'email' | 'role_id'): string {
    const control = this.userForm.get(fieldName);
    return this.resolveFieldError(control?.touched ?? false, control?.errors ?? null);
  }

  private initializeRoleSelection(roles: Role[]): void {
    if (!roles.length) {
      this.selectedRoleId.set(null);
      this.selectedPermissionIds.set(new Set());
      return;
    }

    const currentRole = roles.find((role) => role.id === this.selectedRoleId());
    this.selectRole(currentRole ?? roles[0]);
  }

  private initializeEntitySelection(permissions: Array<{ name: string }>): void {
    const entities = [
      ...new Set(permissions.map((permission) => this.permissionEntity(permission.name))),
    ];
    if (!this.selectedEntity() || !entities.includes(this.selectedEntity()!))
      this.selectedEntity.set(
        entities.includes('documents') ? 'documents' : (entities.sort()[0] ?? null),
      );
  }

  private permissionEntity(name: string): string {
    return name.split('.')[0] || 'otros';
  }
  private humanize(value: string): string {
    const text = value.replace(/[._-]+/g, ' ');
    return text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
  }

  private initializeUserDraft(users: UserManagement[]): void {
    const draft: Record<string, string> = {};

    for (const user of users) {
      draft[user.id] = user.roles?.[0]?.id ?? '';
    }

    this.userRolesDraft.set(draft);
  }

  private resolveFieldError(isTouched: boolean, errors: Record<string, unknown> | null): string {
    if (!isTouched || !errors) {
      return '';
    }

    if (errors['required']) {
      return 'Este campo es obligatorio';
    }

    if (errors['email']) {
      return 'Ingresa un correo valido';
    }

    if (errors['minlength']) {
      const value = errors['minlength'] as { requiredLength?: number };
      return `Minimo ${value.requiredLength ?? 0} caracteres`;
    }

    return 'Campo invalido';
  }

  private normalizeOptionalString(value: string): string | null {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private resolveApiError(error: HttpErrorResponse, fallbackMessage: string): string {
    const apiMessage = typeof error.error?.message === 'string' ? error.error.message : null;
    const validationMessage = extractValidationMessage(error.error?.errors);
    return apiMessage || validationMessage || fallbackMessage;
  }
}
