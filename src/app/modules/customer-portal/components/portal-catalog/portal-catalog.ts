import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { PortalProduct } from '../../models/customer-portal.models';
import { CustomerPortalService } from '../../services/customer-portal';
import { CustomerQuoteStore } from '../../services/customer-quote.store';
import { finalize, Subscription } from 'rxjs';
import { RouterLink } from '@angular/router';
import { AlertService } from '../../../../shared/services/alert.service';
import { AutoFilterDirective } from '../../../../shared/directives/auto-filter.directive';

@Component({
  selector: 'app-portal-catalog',
  imports: [AppIcon, AutoFilterDirective, CurrencyPipe, DecimalPipe, FormsModule, RouterLink],
  templateUrl: './portal-catalog.html',
  styleUrl: '../portal-workspace.css',
})
export class PortalCatalog implements OnInit {
  private readonly api = inject(CustomerPortalService);
  readonly quote = inject(CustomerQuoteStore);
  readonly products = signal<PortalProduct[]>([]);
  readonly categories = signal<Array<{ id: string; name: string }>>([]);
  readonly loading = signal(true);
  readonly addedProductId = signal<string | null>(null);
  private readonly alerts = inject(AlertService);
  private readonly destroyRef = inject(DestroyRef);
  private queryRequest?: Subscription;
  search = '';
  category = '';
  discountPercent(product: PortalProduct): number | null {
    const regular = Number(product.price);
    const current = Number(product.promotional_price);
    if (product.promotional_price == null || !Number.isFinite(regular) || !Number.isFinite(current) || regular <= 0 || current >= regular) return null;
    return Math.round(((regular - current) / regular) * 1000) / 10;
  }
  ngOnInit() {
    this.api.categories().subscribe((v) => this.categories.set(v));
    this.load();
  }
  load() {
    this.queryRequest?.unsubscribe();
    this.loading.set(true);
    this.queryRequest = this.api
      .products({ search: this.search, category_id: this.category })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({ next: (r) => this.products.set(r.data), error: () => undefined });
  }
  add(product: PortalProduct): void {
    this.quote.add(product.id);
    this.addedProductId.set(product.id);
    this.alerts.success(`${product.name} se agregó a tu cotización.`);
    window.setTimeout(() => {
      if (this.addedProductId() === product.id) this.addedProductId.set(null);
    }, 1600);
  }
}
