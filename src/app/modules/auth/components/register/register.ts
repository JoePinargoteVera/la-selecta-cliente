import { CommonModule } from '@angular/common';
import { Component, DestroyRef, effect, inject, OnDestroy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { Auth } from '../../service/auth';
import { isDesktopRuntime } from '../../../../core/constants/runtime-mode';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, RouterModule, ReactiveFormsModule],
  templateUrl: './register.html',
  styleUrl: './register.css',
})
export class Register implements OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(Auth);
  readonly isLoading = this.auth.isLoading;
  readonly error = this.auth.error;
  readonly isDesktopMode = isDesktopRuntime();

  readonly registerForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    company_name: ['', [Validators.required, Validators.maxLength(255)]],
    company_ruc: ['', [Validators.required, Validators.pattern(/^\d{13}$/)]],
  });

  private readonly successEffect = effect(() => {
    if (this.auth.isLoggedIn()) {
      void this.router.navigate(['/dashboard']);
    }
  });

  onSubmit(): void {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }

    const value = this.registerForm.getRawValue();
    this.auth
      .register({
        name: value.name.trim(),
        email: value.email.trim(),
        password: value.password,
        company_name: value.company_name.trim(),
        company_ruc: value.company_ruc.trim(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  ngOnDestroy(): void {
    this.auth.clearMessages();
  }
}
