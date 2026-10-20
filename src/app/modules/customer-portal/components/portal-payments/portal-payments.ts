import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { PaginationMeta, PortalPayment } from '../../models/customer-portal.models';
import { CustomerPortalService } from '../../services/customer-portal';
@Component({
  selector: 'app-portal-payments',
  imports: [AppIcon, PaginateTableDirective, CurrencyPipe, DatePipe],
  templateUrl: './portal-payments.html',
  styleUrl: '../portal-workspace.css',
})
export class PortalPayments implements OnInit {
  private readonly api = inject(CustomerPortalService);
  readonly payments = signal<PortalPayment[]>([]);
  readonly pagination = signal<PaginationMeta | null>(null);
  readonly loading = signal(true);
  ngOnInit() { this.loadPayments(); }

  loadPayments(page = 1): void {
    this.loading.set(true);
    this.api
      .payments(page)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({ next: (r) => { this.payments.set(r.data); this.pagination.set(r.meta); } });
  }
}
