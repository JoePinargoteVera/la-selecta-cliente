import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, Injector, inject, signal } from '@angular/core';
import { FormField, form, required, submit, validate } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Auth } from '../../service/auth';

@Component({
  selector: 'app-forgot-password',
  imports: [AppIcon, FormField, RouterLink],
  templateUrl: './forgot-password.html',
  styleUrl: './forgot-password.css',
})
export class ForgotPassword {
  private readonly auth = inject(Auth);
  private readonly injector = inject(Injector);

  readonly model = signal({ email: '' });
  readonly resetForm = form(this.model, (schema) => {
    required(schema.email, { message: 'Ingresa tu correo electrónico.' });
    validate(schema.email, ({ value }) =>
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value())
        ? undefined
        : { kind: 'email', message: 'Ingresa un correo válido.' },
    );
  }, { injector: this.injector });
  readonly isSubmitting = signal(false);
  readonly message = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  requestLink(): void {
    submit(this.resetForm, async () => {
      this.isSubmitting.set(true);
      this.error.set(null);
      try {
        const response = await firstValueFrom(this.auth.requestPasswordReset(this.model().email.trim()));
        this.message.set(response.message);
        return null;
      } catch (error) {
        this.error.set(error instanceof HttpErrorResponse ? error.error?.message : 'No se pudo solicitar el enlace.');
        return { kind: 'server', message: 'No se pudo solicitar el enlace.' };
      } finally {
        this.isSubmitting.set(false);
      }
    });
  }
}
