import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLinkWithHref, RouterOutlet } from '@angular/router';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { Auth } from '../../../auth/service/auth';
import { Product as ProductModel } from '../../models/product.models';
import { ProductService } from '../../services/product.service';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';

@Component({
  selector: 'app-product',
  imports: [
    AppIcon,
    PaginateTableDirective,
    CommonModule,
    FormsModule,
    RouterLinkWithHref,
    RouterOutlet,
    CurrencyPipe,
  ],
  templateUrl: './product.html',
  styleUrl: './product.css',
})
export class Product implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(Auth);
  private readonly productService = inject(ProductService);
  private readonly searchChanges = new Subject<string>();

  readonly products = this.productService.products;
  readonly isLoading = this.productService.isLoading;
  readonly error = this.productService.error;
  readonly pagination = this.productService.pagination;
  readonly search = signal('');
  readonly filteredProducts = this.products;
  readonly canCreateProduct = computed(() => this.auth.hasPermission(PERMISSIONS.PRODUCTS_CREATE));

  readonly activeProducts = computed(
    () => this.products().filter((product) => product.active).length,
  );
  readonly totalProducts = computed(() => this.pagination().total);
  readonly estimatedInventoryValue = computed(() =>
    this.products().reduce(
      (acc, product) => acc + Number(product.price ?? 0) * (product.type === 'service' ? 0 : 1),
      0,
    ),
  );

  ngOnInit(): void {
    this.searchChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.loadProducts(1));
    this.loadProducts();
  }

  onSearchChange(value: string): void {
    this.search.set(value);
    this.searchChanges.next(value);
  }

  loadProducts(page = 1): void {
    this.productService
      .list({ page, search: this.search().trim() || undefined })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  trackByProductId(_index: number, product: ProductModel): string {
    return product.id;
  }

  getTypeLabel(product: ProductModel): string {
    return product.type === 'service'
      ? 'Servicio'
      : product.type === 'raw_material'
        ? 'Materia prima'
        : 'Producto';
  }

  getStatusLabel(product: ProductModel): string {
    return product.active ? 'Activo' : 'Inactivo';
  }
}
