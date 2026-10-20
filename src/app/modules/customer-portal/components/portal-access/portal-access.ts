import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { CurrencyPipe, DatePipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, Injector, inject, signal } from '@angular/core';
import { FormField, form, minLength, required, submit, validate } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom, timeout, TimeoutError } from 'rxjs';
import { extractValidationMessage } from '../../../../core/http/http-error.util';
import { PortalDocument } from '../../models/customer-portal.models';
import { CustomerPortalService } from '../../services/customer-portal';

const ACCESS_TIMEOUT_MS = 15_000;

@Component({
  selector: 'app-portal-access',
  imports: [AppIcon, CurrencyPipe, DatePipe, NgTemplateOutlet, FormField, RouterLink],
  templateUrl: './portal-access.html',
  styleUrl: '../portal.shared.css',
})
export class PortalAccess {
  private readonly portal = inject(CustomerPortalService);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  readonly selectedMode = signal<'customer' | 'final-consumer'>('customer');
  readonly authMode = signal<'login' | 'register'>('login');
  readonly loginModel = signal({ email: '', password: '' });
  readonly loginForm = form(
    this.loginModel,
    (schema) => {
      required(schema.email, { message: 'Ingresa tu correo.' });
      validate(schema.email, ({ value }) =>
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value())
          ? undefined
          : { kind: 'email', message: 'Ingresa un correo válido.' },
      );
      required(schema.password, { message: 'Ingresa tu contraseña.' });
    },
    { injector: this.injector },
  );
  readonly registerModel = signal({
    identification: '',
    email: '',
    password: '',
    password_confirmation: '',
  });
  readonly registerForm = form(
    this.registerModel,
    (schema) => {
      required(schema.identification, { message: 'Ingresa tu cédula o RUC.' });
      validate(schema.identification, ({ value }) =>
        /^\d{10}(\d{3})?$/.test(value().replace(/\D/g, ''))
          ? undefined
          : { kind: 'identification', message: 'Ingresa una cédula de 10 dígitos o un RUC de 13.' },
      );
      required(schema.email, { message: 'Ingresa el correo registrado.' });
      validate(schema.email, ({ value }) =>
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value())
          ? undefined
          : { kind: 'email', message: 'Ingresa un correo válido.' },
      );
      required(schema.password, { message: 'Crea una contraseña.' });
      minLength(schema.password, 8, { message: 'Usa al menos 8 caracteres.' });
      required(schema.password_confirmation, { message: 'Confirma la contraseña.' });
      validate(schema.password_confirmation, ({ value, valueOf }) =>
        value() === valueOf(schema.password)
          ? undefined
          : { kind: 'match', message: 'Las contraseñas no coinciden.' },
      );
    },
    { injector: this.injector },
  );
  readonly finalModel = signal({ access_key: '' });
  readonly finalForm = form(
    this.finalModel,
    (schema) => {
      required(schema.access_key, { message: 'Ingresa la clave de acceso.' });
      validate(schema.access_key, ({ value }) =>
        /^\d{49}$/.test(value().replace(/\s/g, ''))
          ? undefined
          : { kind: 'accessKey', message: 'La clave debe tener exactamente 49 dígitos.' },
      );
    },
    { injector: this.injector },
  );
  readonly isLoading = signal(false);
  readonly message = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly finalDocument = signal<PortalDocument | null>(null);

  login(): void {
    if (this.isLoading()) return;
    submit(this.loginForm, async () => {
      this.begin();
      try {
        const value = this.loginModel();
        await firstValueFrom(
          this.portal
            .login(value.email.trim(), value.password)
            .pipe(timeout({ first: ACCESS_TIMEOUT_MS })),
        );
        const opened = await this.router.navigate(['/portal/documents']);
        if (!opened) {
          this.error.set('No pudimos abrir tus comprobantes. Intenta iniciar sesión nuevamente.');
        }
        return null;
      } catch (error) {
        this.error.set(this.errorMessage(error));
        // Request feedback is shown beside the action. Keep validation limited to
        // the entered fields so a failed request does not prevent another attempt.
        return null;
      } finally {
        this.isLoading.set(false);
      }
    });
  }
  register(): void {
    if (this.isLoading()) return;
    submit(this.registerForm, async () => {
      this.begin();
      try {
        const value = this.registerModel();
        const response = await firstValueFrom(
          this.portal
            .register({
              ...value,
              identification: value.identification.replace(/\D/g, ''),
              email: value.email.trim(),
            })
            .pipe(timeout({ first: ACCESS_TIMEOUT_MS })),
        );
        this.message.set(response.message);
        return null;
      } catch (error) {
        this.error.set(
          error instanceof TimeoutError
            ? 'No recibimos la confirmación del registro a tiempo. Revisa tu correo antes de volver a intentar.'
            : this.errorMessage(error),
        );
        return null;
      } finally {
        this.isLoading.set(false);
      }
    });
  }
  resendVerification(): void {
    const email = this.registerModel().email.trim();
    if (!email) return;
    this.begin();
    firstValueFrom(this.portal.resendVerification(email))
      .then((response) => this.message.set(response.message))
      .catch((error) => this.error.set(this.errorMessage(error)))
      .finally(() => this.isLoading.set(false));
  }
  verifyFinalConsumer(): void {
    submit(this.finalForm, async () => {
      this.begin();
      try {
        this.finalDocument.set(
          await firstValueFrom(this.portal.verifyFinalConsumer(this.accessKey())),
        );
        return null;
      } catch (error) {
        this.error.set(
          this.errorMessage(error, 'No encontramos una factura autorizada con esa clave.'),
        );
        return null;
      } finally {
        this.isLoading.set(false);
      }
    });
  }
  downloadFinal(kind: 'ride' | 'xml'): void {
    firstValueFrom(this.portal.downloadFinalConsumerArtifact(this.accessKey(), kind))
      .then((blob) =>
        this.portal.saveBlob(
          blob,
          `${kind === 'ride' ? 'RIDE' : 'XML'}-${this.finalDocument()?.number ?? 'comprobante'}.${kind === 'ride' ? 'pdf' : 'xml'}`,
        ),
      )
      .catch((error) =>
        this.error.set(this.errorMessage(error, 'No se pudo descargar el archivo.')),
      );
  }
  selectMode(mode: 'customer' | 'final-consumer'): void {
    this.selectedMode.set(mode);
    this.clearFeedback();
  }
  selectAuthMode(mode: 'login' | 'register'): void {
    this.authMode.set(mode);
    this.clearFeedback();
  }
  private accessKey(): string {
    return this.finalModel().access_key.replace(/\s/g, '');
  }
  private begin(): void {
    this.isLoading.set(true);
    this.clearFeedback();
  }
  private clearFeedback(): void {
    this.error.set(null);
    this.message.set(null);
  }
  private errorMessage(error: unknown, fallback = 'No se pudo completar la solicitud.'): string {
    if (error instanceof TimeoutError) {
      return 'El servidor tardó demasiado en responder. Intenta iniciar sesión nuevamente.';
    }
    if (!(error instanceof HttpErrorResponse)) return fallback;
    if (error.status === 0) {
      return 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo nuevamente.';
    }
    if (error.status === 429) {
      return 'Hay demasiados intentos. Espera un momento antes de volver a intentar.';
    }
    if (error.status >= 500) {
      return 'El servidor no pudo completar la solicitud. Inténtalo nuevamente en unos momentos.';
    }
    return (
      extractValidationMessage(error.error?.errors ?? error.error?.error) ??
      (typeof error.error?.message === 'string' && error.error.message.trim()
        ? error.error.message
        : fallback)
    );
  }
}
