import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { APP_API, PORTAL_ENDPOINTS } from '../../../../core/constants/app.constants';
import { CustomerPortalSessionStore } from '../../services/customer-portal-session.store';
import { ErrorInterceptor } from '../../../auth/interceptors/error.interceptor';
import { AlertService } from '../../../../shared/services/alert.service';
import { PortalAccess } from './portal-access';

describe('PortalAccess request recovery', () => {
  let fixture: ComponentFixture<PortalAccess>;
  let component: PortalAccess;
  let http: HttpTestingController;
  const loginUrl = `${APP_API.BASE_URL}${PORTAL_ENDPOINTS.LOGIN}`;
  const customer = {
    id: 'customer',
    identification: '1712345678',
    email: 'client@example.test',
    email_verified_at: '2026-10-11T10:00:00Z',
  };

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [PortalAccess],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        { provide: HTTP_INTERCEPTORS, useClass: ErrorInterceptor, multi: true },
        { provide: AlertService, useValue: { error: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(PortalAccess);
    component = fixture.componentInstance;
    component.loginModel.set({ email: 'client@example.test', password: 'TestPassword' });
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.useRealTimers();
    fixture.destroy();
    http.verify();
    vi.restoreAllMocks();
  });

  async function startLogin(): Promise<TestRequest> {
    component.login();
    return vi.waitFor(() => http.expectOne(loginUrl));
  }

  async function openRegistration(): Promise<void> {
    component.selectAuthMode('register');
    component.registerModel.set({
      identification: '1712345678',
      email: 'client@example.test',
      password: 'TestPassword',
      password_confirmation: 'TestPassword',
    });
    await fixture.whenStable();
  }

  async function startRegistration(): Promise<TestRequest> {
    component.register();
    return vi.waitFor(() => http.expectOne(`${APP_API.BASE_URL}${PORTAL_ENDPOINTS.REGISTER}`));
  }

  function submitButton(): HTMLButtonElement {
    return fixture.nativeElement.querySelector('button[type=submit]');
  }

  function feedback(): string {
    return fixture.nativeElement.querySelector('[role=alert]')?.textContent ?? '';
  }

  it('shows rejected credentials and allows retrying the same fields successfully', async () => {
    const request = await startLogin();
    request.flush(
      { message: 'Las credenciales no son correctas.' },
      { status: 422, statusText: 'Unprocessable Content' },
    );
    await fixture.whenStable();

    expect(feedback()).toContain('Las credenciales no son correctas.');
    expect(component.isLoading()).toBe(false);
    expect(submitButton().disabled).toBe(false);
    expect(TestBed.inject(CustomerPortalSessionStore).isAuthenticated()).toBe(false);

    const retry = await startLogin();
    expect(component.error()).toBeNull();
    expect(retry.request.body).toEqual(request.request.body);
    retry.flush({ customer });
    await fixture.whenStable();

    expect(TestBed.inject(CustomerPortalSessionStore).isAuthenticated()).toBe(true);
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/portal/documents']);
    expect(component.isLoading()).toBe(false);
  });

  it('explains that an unverified customer must confirm their email', async () => {
    const request = await startLogin();
    request.flush(
      { message: 'Confirma tu correo antes de iniciar sesión.' },
      { status: 403, statusText: 'Forbidden' },
    );
    await fixture.whenStable();

    expect(feedback()).toContain('Confirma tu correo antes de iniciar sesión.');
    expect(submitButton().disabled).toBe(false);
  });

  it('shows a connection failure and releases the pending state', async () => {
    const request = await startLogin();
    request.error(new ProgressEvent('error'));
    await fixture.whenStable();

    expect(feedback()).toContain('No se pudo conectar con el servidor.');
    expect(component.isLoading()).toBe(false);
    expect(submitButton().disabled).toBe(false);
  });

  it('cancels a stalled request after 15 seconds and lets the customer retry', async () => {
    vi.useFakeTimers();
    const request = await startLogin();
    expect(component.isLoading()).toBe(true);
    await vi.advanceTimersByTimeAsync(16_000);
    await fixture.whenStable();

    expect(request.cancelled).toBe(true);
    expect(feedback()).toContain('El servidor tardó demasiado en responder.');
    expect(component.isLoading()).toBe(false);
    expect(submitButton().disabled).toBe(false);
  });

  it('keeps a server failure readable without displaying internal diagnostics', async () => {
    const request = await startLogin();
    request.flush(
      { message: 'Internal database diagnostic' },
      { status: 500, statusText: 'Server Error' },
    );
    await fixture.whenStable();

    expect(feedback()).toContain('El servidor no pudo completar la solicitud.');
    expect(feedback()).not.toContain('Internal database diagnostic');
    expect(TestBed.inject(AlertService).error).not.toHaveBeenCalled();
    expect(submitButton().disabled).toBe(false);
  });

  it('reports rate limiting and does not leave the login busy', async () => {
    const request = await startLogin();
    request.flush(
      { message: 'Too Many Attempts.' },
      { status: 429, statusText: 'Too Many Requests' },
    );
    await fixture.whenStable();

    expect(feedback()).toContain('Hay demasiados intentos.');
    expect(component.isLoading()).toBe(false);
  });

  it('does not send another login request while the first attempt is pending', async () => {
    const request = await startLogin();
    component.login();
    http.expectNone(loginUrl);
    request.flush(
      { message: 'Las credenciales no son correctas.' },
      { status: 422, statusText: 'Unprocessable Content' },
    );
    await fixture.whenStable();
    expect(component.isLoading()).toBe(false);
  });

  it('shows registration rejection and permits a successful retry with unchanged fields', async () => {
    await openRegistration();
    const request = await startRegistration();
    request.flush(
      { message: 'La identificación y el correo no coinciden con un cliente registrado.' },
      { status: 422, statusText: 'Unprocessable Content' },
    );
    await fixture.whenStable();
    expect(feedback()).toContain('no coinciden con un cliente registrado');
    expect(submitButton().disabled).toBe(false);

    const retry = await startRegistration();
    expect(retry.request.body).toEqual(request.request.body);
    retry.flush(
      { message: 'Cuenta creada. Revisa tu correo para confirmarla.' },
      { status: 201, statusText: 'Created' },
    );
    await fixture.whenStable();
    expect(component.error()).toBeNull();
    expect(fixture.nativeElement.querySelector('.portal-success').textContent).toContain(
      'Cuenta creada. Revisa tu correo',
    );
    expect(component.isLoading()).toBe(false);
    expect(TestBed.inject(CustomerPortalSessionStore).isAuthenticated()).toBe(false);
  });

  it('releases registration after a connection failure', async () => {
    await openRegistration();
    const request = await startRegistration();
    request.error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(feedback()).toContain('No se pudo conectar con el servidor.');
    expect(submitButton().disabled).toBe(false);
  });

  it('ends a stalled registration without claiming that the account was not created', async () => {
    await openRegistration();
    vi.useFakeTimers();
    const request = await startRegistration();
    await vi.advanceTimersByTimeAsync(16_000);
    await fixture.whenStable();
    expect(request.cancelled).toBe(true);
    expect(feedback()).toContain('No recibimos la confirmación del registro a tiempo.');
    expect(feedback()).toContain('Revisa tu correo antes de volver a intentar.');
    expect(submitButton().disabled).toBe(false);
    expect(component.isLoading()).toBe(false);
  });

  it('prevents duplicate registration requests while waiting', async () => {
    await openRegistration();
    const request = await startRegistration();
    component.register();
    http.expectNone(`${APP_API.BASE_URL}${PORTAL_ENDPOINTS.REGISTER}`);
    request.flush(
      { message: 'Cuenta creada. Revisa tu correo.' },
      { status: 201, statusText: 'Created' },
    );
    await fixture.whenStable();
    expect(component.isLoading()).toBe(false);
  });

  it('presents registration server failures only in the form', async () => {
    await openRegistration();
    const request = await startRegistration();
    request.flush({ message: 'Internal diagnostic' }, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(feedback()).toContain('El servidor no pudo completar la solicitud.');
    expect(TestBed.inject(AlertService).error).not.toHaveBeenCalled();
    expect(submitButton().disabled).toBe(false);
  });
});
