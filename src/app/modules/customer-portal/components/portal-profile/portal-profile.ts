import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { AlertService } from '../../../../shared/services/alert.service';
import { CustomerPortalService } from '../../services/customer-portal';
import { PortalProfile as Profile } from '../../models/customer-portal.models';
@Component({
  selector: 'app-portal-profile',
  imports: [AppIcon, FormsModule],
  templateUrl: './portal-profile.html',
  styleUrl: '../portal-workspace.css',
})
export class PortalProfile implements OnInit {
  private readonly api = inject(CustomerPortalService);
  private readonly alerts = inject(AlertService);
  readonly profile = signal<Profile | null>(null);
  readonly loading = signal(true);
  saving = false;
  ngOnInit() {
    this.api
      .profile()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe((v) => this.profile.set(v));
  }
  save(p: Profile) {
    this.saving = true;
    this.api
      .updateProfile({ email: p.email, phone: p.phone, address: p.address })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: (r) => {
          this.profile.set(r.data);
          this.alerts.success(r.message);
        },
      });
  }
}
