import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, Injector, inject, signal } from '@angular/core';
import { FormField, form, minLength, required, submit, validate } from '@angular/forms/signals';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Auth } from '../../service/auth';

@Component({
  selector: 'app-reset-password',
  imports: [AppIcon, FormField, RouterLink],
  templateUrl: './reset-password.html',
  styleUrl: '../forgot-password/forgot-password.css',
})
export class ResetPassword {
  private readonly auth = inject(Auth);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);

  readonly token = this.route.snapshot.queryParamMap.get('token') ?? '';
  readonly email = this.route.snapshot.queryParamMap.get('email') ?? '';
  readonly model = signal({ password: '', password_confirmation: '' });
  readonly resetForm = form(this.model, (schema) => {
    required(schema.password, { message: 'Ingresa una contraseña.' });
    minLength(schema.password, 8, { message: 'Usa al menos 8 caracteres.' });
    required(schema.password_confirmation, { message: 'Confirma la contraseña.' });
    validate(schema.password_confirmation, ({ value, valueOf }) =>
      value() === valueOf(schema.password)
        ? undefined
        : { kind: 'match', message: 'Las contraseñas no coinciden.' },
    );
  }, { injector: this.injector });
  readonly isSubmitting = signal(false);
  readonly completed = signal(false);
  readonly error = signal<string | null>(null);

  resetPassword(): void {
    if (!this.token || !this.email) {
      this.error.set('El enlace de recuperación está incompleto. Solicita uno nuevo.');
      return;
    }

    submit(this.resetForm, async () => {
      this.isSubmitting.set(true);
      this.error.set(null);
      try {
        await firstValueFrom(this.auth.resetPassword({ token: this.token, email: this.email, ...this.model() }));
        this.completed.set(true);
        return null;
      } catch (error) {
        this.error.set(error instanceof HttpErrorResponse ? error.error?.message : 'No se pudo restablecer la contraseña.');
        return { kind: 'server', message: 'No se pudo restablecer la contraseña.' };
      } finally {
        this.isSubmitting.set(false);
      }
    });
  }
}
