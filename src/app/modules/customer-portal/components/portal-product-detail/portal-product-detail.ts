import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AlertService } from '../../../../shared/services/alert.service';
import { PortalProduct, PortalProductImage } from '../../models/customer-portal.models';
import { CustomerPortalService } from '../../services/customer-portal';
import { CustomerQuoteStore } from '../../services/customer-quote.store';

@Component({
  selector: 'app-portal-product-detail',
  imports: [AppIcon, CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './portal-product-detail.html',
  styleUrl: '../portal-workspace.css',
})
export class PortalProductDetail implements OnInit {
  weekdayLabels(days: number[] | null): string {
    const names = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
    return (days ?? []).map((day) => names[day - 1]).filter(Boolean).join(', ');
  }
  private readonly api = inject(CustomerPortalService);
  private readonly route = inject(ActivatedRoute);
  private readonly alerts = inject(AlertService);
  readonly quote = inject(CustomerQuoteStore);
  readonly product = signal<PortalProduct | null>(null);
  readonly selectedImage = signal<PortalProductImage | null>(null);
  readonly loading = signal(true);

  ngOnInit(): void {
    this.api
      .product(this.route.snapshot.paramMap.get('id')!)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe((product) => {
        this.product.set(product);
        this.selectedImage.set(product.images?.[0] ?? null);
      });
  }

  add(product: PortalProduct): void {
    this.quote.add(product.id);
    this.alerts.success(`${product.name} se agregó a tu cotización.`);
  }
}
