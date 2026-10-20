import { API_TRANSPORT } from '../../../core/http/api-client';
import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, forkJoin, map, Observable, tap } from 'rxjs';
import {
  INVITATION_ENDPOINTS,
  PERMISSION_ENDPOINTS,
  ROLE_ENDPOINTS,
  USER_ENDPOINTS,
} from '../../../core/constants/app.constants';
import { BaseApiService } from '../../../core/http/base-api.service';
import { ApiCollectionResponse, ApiResponse } from '../../../core/http/api-response.model';
import { AlertService } from '../../../shared/services/alert.service';
import {
  CreateRoleRequest,
  CreateInvitationRequest,
  CreateInvitationResponse,
  CompanyInvitation,
  Permission,
  Role,
  UserManagement,
} from '../models/setup.models';

@Injectable({
  providedIn: 'root',
})
export class AccessControlService extends BaseApiService {
  private readonly http = inject(API_TRANSPORT);
  private readonly alerts = inject(AlertService);

  private readonly rolesEndpoint = `${ROLE_ENDPOINTS.ROLES}`;
  private readonly permissionsEndpoint = `${PERMISSION_ENDPOINTS.PERMISSIONS}`;
  private readonly usersEndpoint = `${USER_ENDPOINTS.USERS}`;
  private readonly invitationsEndpoint = `${INVITATION_ENDPOINTS.MANAGEMENT}`;

  readonly roles = signal<Role[]>([]);
  readonly permissions = signal<Permission[]>([]);
  readonly users = signal<UserManagement[]>([]);
  readonly invitations = signal<CompanyInvitation[]>([]);
  readonly invitationPagination = signal<{ current_page: number; last_page: number; total: number } | null>(null);

  loadAll(): Observable<{ roles: Role[]; permissions: Permission[]; users: UserManagement[]; invitations: CompanyInvitation[] }> {
    this.isLoading.set(true);
    this.clearMessages();

    return forkJoin({
      roles: this.http.get<ApiCollectionResponse<Role>>(this.rolesEndpoint).pipe(
        map((response) => response.data ?? []),
      ),
      permissions: this.http.get<ApiCollectionResponse<Permission>>(this.permissionsEndpoint).pipe(
        map((response) => response.data ?? []),
      ),
      users: this.http.get<ApiCollectionResponse<UserManagement>>(this.usersEndpoint).pipe(
        map((response) => response.data ?? []),
      ),
      invitations: this.http.get<{ data: CompanyInvitation[]; current_page: number; last_page: number; total: number }>(this.invitationsEndpoint, { params: { per_page: 10 } }).pipe(
        tap((response) => this.invitationPagination.set({ current_page: response.current_page, last_page: response.last_page, total: response.total })),
        map((response) => response.data ?? []),
      ),
    }).pipe(
      tap((result) => {
        this.roles.set(result.roles);
        this.permissions.set(result.permissions);
        this.users.set(result.users);
        this.invitations.set(result.invitations);
      }),
      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'No se pudo cargar la configuracion de acceso'),
      ),
      finalize(() => this.isLoading.set(false)),
    );
  }

  loadInvitations(page: number): Observable<CompanyInvitation[]> {
    return this.http.get<{ data: CompanyInvitation[]; current_page: number; last_page: number; total: number }>(this.invitationsEndpoint, { params: { page, per_page: 10 } }).pipe(
      tap((response) => this.invitationPagination.set({ current_page: response.current_page, last_page: response.last_page, total: response.total })),
      map((response) => response.data ?? []),
      tap((invitations) => this.invitations.set(invitations)),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudieron cargar las invitaciones')),
    );
  }

  syncRolePermissions(roleId: string, permissionIds: string[]): Observable<Role> {
    this.clearMessages();

    return this.http
      .put<ApiResponse<Role>>(`${this.rolesEndpoint}/${roleId}/permissions`, {
        permissions: permissionIds,
      })
      .pipe(
        map((response) => response.data),
        tap((role) => {
          this.roles.update((current) =>
            current.map((item) => (item.id === role.id ? role : item)),
          );
          this.alerts.success('Permisos actualizados correctamente');
        }),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se pudieron actualizar los permisos del rol', false),
        ),
      );
  }

  syncUserRoles(userId: string, roleIds: string[]): Observable<UserManagement> {
    this.clearMessages();

    return this.http
      .put<ApiResponse<UserManagement>>(`${this.usersEndpoint}/${userId}/roles`, {
        roles: roleIds,
      })
      .pipe(
        map((response) => response.data),
        tap((user) => {
          this.users.update((current) => current.map((item) => (item.id === user.id ? user : item)));
          this.alerts.success('Roles de usuario actualizados correctamente');
        }),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se pudieron actualizar los roles del usuario', false),
        ),
      );
  }

  createRole(payload: CreateRoleRequest): Observable<Role> {
    this.clearMessages();

    return this.http.post<ApiResponse<Role>>(this.rolesEndpoint, payload).pipe(
      map((response) => response.data),
      tap((role) => {
        this.roles.update((current) => this.sortByName([role, ...current]));
        this.alerts.success('Rol creado correctamente');
      }),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudo crear el rol', false)),
    );
  }

  createInvitation(payload: CreateInvitationRequest): Observable<CreateInvitationResponse> {
    this.clearMessages();

    return this.http.post<CreateInvitationResponse>(this.invitationsEndpoint, payload).pipe(
      tap(() => {
        this.alerts.success('Invitacion creada correctamente');
      }),
      tap((response) => this.invitations.update((current) => [response.data, ...current])),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudo crear la invitacion', false)),
    );
  }

  updateInvitationRole(invitationId: string, roleId: string): Observable<CompanyInvitation> {
    this.clearMessages();

    return this.http.put<ApiResponse<CompanyInvitation>>(`${this.invitationsEndpoint}/${invitationId}`, { role_id: roleId }).pipe(
      map((response) => response.data),
      tap((invitation) => {
        this.invitations.update((current) => current.map((item) => item.id === invitation.id ? invitation : item));
        this.alerts.success('Rol de la invitación actualizado');
      }),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudo actualizar la invitación', false)),
    );
  }

  revokeInvitation(invitationId: string): Observable<void> {
    this.clearMessages();

    return this.http.delete<void>(`${this.invitationsEndpoint}/${invitationId}`).pipe(
      tap(() => {
        this.invitations.update((current) => current.filter((item) => item.id !== invitationId));
        this.alerts.success('Invitación cancelada');
      }),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudo cancelar la invitación', false)),
    );
  }

  resendInvitation(invitationId: string): Observable<CompanyInvitation> {
    this.clearMessages();

    return this.http.post<ApiResponse<CompanyInvitation>>(`${this.invitationsEndpoint}/${invitationId}/resend`, {}).pipe(
      map((response) => response.data),
      tap((invitation) => {
        this.invitations.update((current) => current.map((item) => item.id === invitation.id ? invitation : item));
        this.alerts.success('Invitación reenviada por correo');
      }),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudo reenviar la invitación', false)),
    );
  }

  deleteUser(userId: string): Observable<void> {
    this.clearMessages();

    return this.http.delete<void>(`${this.usersEndpoint}/${userId}`).pipe(
      tap(() => {
        this.users.update((current) => current.filter((item) => item.id !== userId));
        this.alerts.success('Usuario eliminado');
      }),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudo eliminar el usuario', false)),
    );
  }

  private sortByName<T extends { name: string }>(items: T[]): T[] {
    return [...items].sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
  }
}
