import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, Injector, computed, inject, signal } from '@angular/core';
import { FormField, form, maxLength, minLength, required, submit, validate } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Auth } from '../../service/auth';

@Component({
  selector: 'app-profile',
  imports: [AppIcon, DatePipe, FormField],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class Profile {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  readonly user = this.auth.currentUser;
  readonly roles = computed(() => this.user()?.role_names?.length
    ? this.user()!.role_names!
    : this.user()?.roles?.map(role => role.name) ?? []);
  readonly age = computed(() => {
    const value = this.user()?.date_of_birth;
    if (!value) return null;
    const birth = new Date(`${value}T12:00:00`);
    if (Number.isNaN(birth.getTime())) return null;
    const today = new Date();
    let years = today.getFullYear() - birth.getFullYear();
    if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) years--;
    return years >= 0 ? years : null;
  });
  readonly initials = computed(() => this.user()?.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('') || 'U');
  readonly maxBirthDate = (() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  })();

  readonly profileModel = signal({ name: this.user()?.name ?? '', email: this.user()?.email ?? '', date_of_birth: this.user()?.date_of_birth ?? '', phone: this.user()?.phone ?? '' });
  readonly profileForm = form(this.profileModel, (schema) => {
    required(schema.name, { message: 'Ingresa tu nombre.' });
    required(schema.email, { message: 'Ingresa tu correo.' });
    validate(schema.email, ({ value }) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value()) ? undefined : { kind: 'email', message: 'Ingresa un correo válido.' });
    maxLength(schema.phone, 30, { message: 'Usa hasta 30 caracteres.' });
    validate(schema.date_of_birth, ({ value }) => !value() || (/^\d{4}-\d{2}-\d{2}$/.test(value()) && value() <= this.maxBirthDate)
      ? undefined : { kind: 'date', message: 'Ingresa una fecha válida que no sea futura.' });
  }, { injector: this.injector });
  readonly passwordModel = signal({ current_password: '', password: '', password_confirmation: '' });
  readonly passwordForm = form(this.passwordModel, (schema) => {
    required(schema.current_password, { message: 'Ingresa tu contraseña actual.' });
    required(schema.password, { message: 'Ingresa la nueva contraseña.' });
    minLength(schema.password, 8, { message: 'Usa al menos 8 caracteres.' });
    required(schema.password_confirmation, { message: 'Confirma la nueva contraseña.' });
    validate(schema.password_confirmation, ({ value, valueOf }) => value() === valueOf(schema.password) ? undefined : { kind: 'match', message: 'Las contraseñas no coinciden.' });
  }, { injector: this.injector });
  readonly savingProfile = signal(false);
  readonly savingPassword = signal(false);
  readonly profileMessage = signal<string | null>(null);
  readonly passwordMessage = signal<string | null>(null);

  saveProfile(): void {
    submit(this.profileForm, async () => {
      this.savingProfile.set(true);
      this.profileMessage.set(null);
      try {
        const response = await firstValueFrom(this.auth.updateProfile({
          name: this.profileModel().name.trim(),
          email: this.profileModel().email.trim(),
          date_of_birth: this.profileModel().date_of_birth || null,
          phone: this.profileModel().phone.trim() || null,
        }));
        this.profileMessage.set(response.message);
        return null;
      } catch (error) {
        this.profileMessage.set(this.messageFrom(error, 'No se pudo actualizar el perfil.'));
        return { kind: 'server', message: 'No se pudo actualizar el perfil.' };
      } finally {
        this.savingProfile.set(false);
      }
    });
  }

  savePassword(): void {
    submit(this.passwordForm, async () => {
      this.savingPassword.set(true);
      this.passwordMessage.set(null);
      try {
        const response = await firstValueFrom(this.auth.updatePassword(this.passwordModel()));
        this.passwordMessage.set(response.message);
        await this.router.navigate(['/login']);
        return null;
      } catch (error) {
        this.passwordMessage.set(this.messageFrom(error, 'No se pudo cambiar la contraseña.'));
        return { kind: 'server', message: 'No se pudo cambiar la contraseña.' };
      } finally {
        this.savingPassword.set(false);
      }
    });
  }

  private messageFrom(error: unknown, fallback: string): string {
    return error instanceof HttpErrorResponse && typeof error.error?.message === 'string' ? error.error.message : fallback;
  }
}
