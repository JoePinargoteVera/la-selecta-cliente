import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CustomerPortalService } from '../../services/customer-portal';

@Component({
  selector: 'app-portal-verify',
  imports: [AppIcon, RouterLink],
  templateUrl: './portal-verify.html',
  styleUrl: '../portal.shared.css',
})
export class PortalVerify implements OnInit {
  private readonly portal = inject(CustomerPortalService);
  private readonly route = inject(ActivatedRoute);
  readonly error = signal<string | null>(null);
  readonly verified = signal(false);

  async ngOnInit(): Promise<void> {
    const token = this.route.snapshot.queryParamMap.get('token');
    if (!token) {
      this.error.set('El enlace está incompleto. Solicita uno nuevo.');
      return;
    }

    try {
      await firstValueFrom(this.portal.verifyEmail(token));
      this.verified.set(true);
    } catch (error) {
      this.error.set(
        error instanceof HttpErrorResponse && typeof error.error?.message === 'string'
          ? error.error.message
          : 'No se pudo verificar el enlace.',
      );
    }
  }
}
