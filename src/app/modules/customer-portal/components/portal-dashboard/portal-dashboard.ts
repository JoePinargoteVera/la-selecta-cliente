import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CustomerPortalService } from '../../services/customer-portal';
import { finalize } from 'rxjs';
import { PortalDashboard as DashboardModel } from '../../models/customer-portal.models';

@Component({
  selector: 'app-portal-dashboard',
  imports: [AppIcon, PaginateTableDirective, CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './portal-dashboard.html',
  styleUrl: '../portal-workspace.css',
})
export class PortalDashboard implements OnInit {
  private readonly api = inject(CustomerPortalService);
  readonly data = signal<DashboardModel | null>(null);
  readonly loading = signal(true);
  ngOnInit() {
    this.api
      .dashboard()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({ next: (v) => this.data.set(v) });
  }
}
