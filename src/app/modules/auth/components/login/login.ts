import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { Component, inject, OnInit, OnDestroy, effect } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../service/auth';
import { AlertService } from '../../../../shared/services/alert.service';
import { isDesktopRuntime } from '../../../../core/constants/runtime-mode';

@Component({
  selector: 'app-login',
  imports: [AppIcon, RouterLink, ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private authService = inject(Auth);
  private alertService = inject(AlertService);

  loginForm!: FormGroup;
  // Signals desde el servicio
  isLoading = this.authService.isLoading;
  error = this.authService.error;
  successMessage = this.authService.successMessage;
  readonly isDesktopMode = isDesktopRuntime();

  // Effects para escuchar cambios en signals
  private successEffect = effect(() => {
    const message = this.authService.successMessage();
    if (message) {
      this.alertService.success(message);
      setTimeout(() => {
        this.router.navigate(['/dashboard']);
      }, 500);
    }
  });

  private errorEffect = effect(() => {
    const errorMsg = this.authService.error();
    if (errorMsg) {
      this.alertService.error(errorMsg);
    }
  });

  // Effect para deshabilitar/habilitar controles según isLoading
  private loadingEffect = effect(() => {
    if (!this.loginForm) return;
    
    const isLoading = this.isLoading();
    if (isLoading) {
      this.loginForm.disable();
    } else {
      this.loginForm.enable();
    }
  });

  ngOnInit(): void {
    this.initializeForm();
  }

  private initializeForm(): void {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]],
    });
  }

  onSubmit(): void {
    if (this.loginForm.invalid) {
      this.markFormGroupTouched(this.loginForm);
      this.alertService.warning('Por favor completa todos los campos correctamente');
      return;
    }

    const credentials = this.loginForm.value;
    this.authService
      .login(credentials)
      .subscribe({ error: () => undefined });
  }

  private markFormGroupTouched(formGroup: FormGroup): void {
    Object.keys(formGroup.controls).forEach((key) => {
      const control = formGroup.get(key);
      control?.markAsTouched();

      if (control instanceof FormGroup) {
        this.markFormGroupTouched(control);
      }
    });
  }

  getErrorMessage(fieldName: string): string {
    const control = this.loginForm.get(fieldName);

    if (!control || !control.errors || !control.touched) {
      return '';
    }

    if (control.errors['required']) {
      return `${fieldName === 'email' ? 'El correo' : 'La contraseña'} es requerido`;
    }

    if (control.errors['email']) {
      return 'Ingresa un correo válido';
    }

    if (control.errors['minlength']) {
      return `Mínimo ${control.errors['minlength'].requiredLength} caracteres`;
    }

    return 'Campo inválido';
  }

  ngOnDestroy(): void {
    this.authService.clearMessages();
  }
}
