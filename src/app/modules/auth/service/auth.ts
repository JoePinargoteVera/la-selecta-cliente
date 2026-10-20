import { API_TRANSPORT } from '../../../core/http/api-client';
import { computed, Injectable, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, shareReplay, tap, throwError } from 'rxjs';
import {
  AuthResponse,
  AcceptInvitationRequest,
  InvitationInfo,
  InvitationInfoResponse,
  LoginRequest,
  MeResponse,
  MessageResponse,
  ProfileResponse,
  RefreshTokenResponse,
  RegisterRequest,
  User,
  UpdatePasswordRequest,
  UpdateProfileRequest,
} from '../models/auth.models';
import {
  AUTH_ENDPOINTS,
  STORAGE_KEYS,
} from '../../../core/constants/app.constants';

@Injectable({
  providedIn: 'root',
})
export class Auth {
  private readonly http = inject(API_TRANSPORT);
  private readonly router = inject(Router);
  private meRequest: Observable<User> | null = null;

  readonly isLoading = signal(false);
  readonly isAuthenticated = signal(false);
  readonly currentUser = signal<User | null>(null);
  readonly error = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  readonly isLoggedIn = computed(() => this.isAuthenticated());
  readonly permissions = computed(() => {
    if (!this.isAuthenticated()) return [];
    const user = this.currentUser();
    return user ? this.resolvePermissionNames(user) : [];
  });
  private readonly permissionSet = computed(
    () => new Set(this.permissions().map((permission) => permission.toLowerCase())),
  );
  readonly isAdmin = computed(() => {
    if (!this.isAuthenticated()) return false;
    const user = this.currentUser();
    if (!user) {
      return false;
    }

    if (user.is_admin) {
      return true;
    }

    const roleNames = this.resolveRoleNames(user);
    return roleNames.some((role) => role.toLowerCase() === 'admin');
  });

  constructor() {
    this.loadAuthState();
  }

  login(credentials: LoginRequest): Observable<AuthResponse> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http
      .post<AuthResponse>(`${AUTH_ENDPOINTS.LOGIN}`, credentials)
      .pipe(
        tap((response) => {
          this.applyAuthResponse(response);
          this.successMessage.set(response.message || 'Sesion iniciada correctamente');
          this.isLoading.set(false);
        }),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'Error en el inicio de sesion'),
        ),
      );
  }

  desktopSetupStatus(): Observable<{ setup_required: boolean }> {
    return this.http.get<{ setup_required: boolean }>(
      `${AUTH_ENDPOINTS.DESKTOP_SETUP_STATUS}`,
    );
  }

  register(payload: RegisterRequest): Observable<AuthResponse> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http
      .post<AuthResponse>(`${AUTH_ENDPOINTS.REGISTER}`, payload)
      .pipe(
        tap((response) => {
          this.applyAuthResponse(response);
          this.successMessage.set(response.message || 'Usuario registrado correctamente');
          this.isLoading.set(false);
        }),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se pudo registrar el usuario'),
        ),
      );
  }

  getInvitation(token: string): Observable<InvitationInfo> {
    return this.http
      .get<InvitationInfoResponse>(
        `${AUTH_ENDPOINTS.INVITATIONS}/${encodeURIComponent(token)}`,
      )
      .pipe(map((response) => response.data));
  }

  acceptInvitation(payload: AcceptInvitationRequest): Observable<AuthResponse> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http
      .post<AuthResponse>(`${AUTH_ENDPOINTS.ACCEPT_INVITATION}`, payload)
      .pipe(
        tap((response) => {
          this.applyAuthResponse(response);
          this.successMessage.set(response.message || 'Invitacion aceptada correctamente');
          this.isLoading.set(false);
        }),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se pudo aceptar la invitacion'),
        ),
      );
  }

  logout(): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(
      `${AUTH_ENDPOINTS.LOGOUT}`,
      {},
    ).pipe(finalize(() => this.clear()));
  }

  me(): Observable<User> {
    if (this.meRequest) return this.meRequest;

    this.meRequest = this.http.get<MeResponse>(`${AUTH_ENDPOINTS.ME}`).pipe(
      map((response) => response.data),
      tap((user) => this.setCurrentUser(user)),
      catchError((error: HttpErrorResponse) => {
        this.clear();
        return throwError(() => error);
      }),
      finalize(() => (this.meRequest = null)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    return this.meRequest;
  }

  requestPasswordReset(email: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(`${AUTH_ENDPOINTS.FORGOT_PASSWORD}`, {
      email,
    });
  }

  resetPassword(payload: {
    token: string;
    email: string;
    password: string;
    password_confirmation: string;
  }): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(
      `${AUTH_ENDPOINTS.RESET_PASSWORD}`,
      payload,
    );
  }

  updateProfile(payload: UpdateProfileRequest): Observable<ProfileResponse> {
    return this.http
      .put<ProfileResponse>(`${AUTH_ENDPOINTS.PROFILE}`, payload)
      .pipe(tap((response) => this.setCurrentUser(response.data)));
  }

  updatePassword(payload: UpdatePasswordRequest): Observable<MessageResponse> {
    return this.http
      .put<MessageResponse>(`${AUTH_ENDPOINTS.PASSWORD}`, payload)
      .pipe(tap(() => this.clear()));
  }

  refreshToken(): Observable<RefreshTokenResponse> {
    return this.http
      .post<RefreshTokenResponse>(`${AUTH_ENDPOINTS.REFRESH}`, {})
      .pipe(
        tap((response) => {
          if (response.user) {
            this.setCurrentUser(response.user);
          }
        }),
      );
  }

  hasRole(roleName: string): boolean {
    if (!this.isAuthenticated()) return false;
    const user = this.currentUser();
    if (!user) {
      return false;
    }

    const roleNames = this.resolveRoleNames(user);
    return roleNames.some((role) => role.toLowerCase() === roleName.toLowerCase());
  }

  hasPermission(permissionName: string): boolean {
    if (this.isAdmin()) {
      return true;
    }

    return this.permissionSet().has(permissionName.toLowerCase());
  }

  hasAnyPermission(permissionNames: readonly string[]): boolean {
    if (this.isAdmin()) {
      return true;
    }

    return permissionNames.some((permission) => this.permissionSet().has(permission.toLowerCase()));
  }

  hasAllPermissions(permissionNames: readonly string[]): boolean {
    if (this.isAdmin()) {
      return true;
    }

    return permissionNames.every((permission) =>
      this.permissionSet().has(permission.toLowerCase()),
    );
  }

  setCurrentUser(user: User): void {
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
    this.currentUser.set(user);
    this.isAuthenticated.set(true);
  }

  clear(): void {
    this.meRequest = null;
    localStorage.removeItem(STORAGE_KEYS.USER);
    this.currentUser.set(null);
    this.isAuthenticated.set(false);
    this.clearMessages();
  }

  clearMessages(): void {
    this.error.set(null);
    this.successMessage.set(null);
  }

  private applyAuthResponse(response: AuthResponse): void {
    if (response.user) {
      this.setCurrentUser(response.user);
    } else {
      this.currentUser.set(null);
      this.isAuthenticated.set(false);
    }
  }

  private loadAuthState(): void {
    const user = localStorage.getItem(STORAGE_KEYS.USER);

    this.isAuthenticated.set(false);

    if (!user) {
      this.currentUser.set(null);
      return;
    }

    try {
      this.currentUser.set(JSON.parse(user) as User);
    } catch {
      localStorage.removeItem(STORAGE_KEYS.USER);
      this.currentUser.set(null);
    }
  }

  private handleError(error: HttpErrorResponse, fallbackMessage: string): Observable<never> {
    const errorMessage =
      typeof error.error?.message === 'string' ? error.error.message : fallbackMessage;

    this.error.set(errorMessage);
    this.isLoading.set(false);
    return throwError(() => error);
  }

  private resolveRoleNames(user: User): string[] {
    if (Array.isArray(user.role_names) && user.role_names.length > 0) {
      return user.role_names.filter((role): role is string => typeof role === 'string');
    }

    if (Array.isArray(user.roles)) {
      return user.roles
        .map((role) => {
          if (typeof role === 'string') {
            return role;
          }

          return role.name;
        })
        .filter((role): role is string => typeof role === 'string');
    }

    return [];
  }

  private resolvePermissionNames(user: User): string[] {
    const directPermissions = Array.isArray(user.permissions)
      ? user.permissions.filter(
          (permission): permission is string => typeof permission === 'string',
        )
      : [];

    const rolePermissions = Array.isArray(user.roles)
      ? user.roles.flatMap((role) => {
          if (typeof role === 'string') {
            return [];
          }

          return Array.isArray(role.permissions) ? role.permissions : [];
        })
      : [];

    return [...new Set([...directPermissions, ...rolePermissions])];
  }
}
