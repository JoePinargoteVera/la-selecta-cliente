import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { InvitationInfo } from '../../models/auth.models';
import { Auth } from '../../service/auth';

@Component({
  selector: 'app-accept-invitation',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './accept-invitation.html',
  styleUrl: './accept-invitation.css',
})
export class AcceptInvitation implements OnInit {
  private readonly auth = inject(Auth);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly invitation = signal<InvitationInfo | null>(null);
  readonly loadingInvitation = signal(true);
  readonly invitationError = signal<string | null>(null);
  readonly submitting = this.auth.isLoading;
  readonly submitError = this.auth.error;

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(255)]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    passwordConfirmation: ['', [Validators.required, Validators.minLength(8)]],
  });

  private token = '';

  ngOnInit(): void {
    this.token = this.route.snapshot.paramMap.get('token') ?? '';
    if (this.token.length !== 64) {
      this.loadingInvitation.set(false);
      this.invitationError.set('El enlace de invitacion no es valido.');
      return;
    }

    this.auth
      .getInvitation(this.token)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loadingInvitation.set(false)),
      )
      .subscribe({
        next: (invitation) => this.invitation.set(invitation),
        error: () => this.invitationError.set('La invitacion expiro, fue revocada o ya se utilizo.'),
      });
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    if (value.password !== value.passwordConfirmation) {
      this.form.controls.passwordConfirmation.setErrors({ mismatch: true });
      return;
    }

    this.auth
      .acceptInvitation({
        token: this.token,
        name: value.name.trim(),
        password: value.password,
        password_confirmation: value.passwordConfirmation,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => void this.router.navigate(['/dashboard']) });
  }
}
