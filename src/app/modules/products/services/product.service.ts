import { API_TRANSPORT } from '../../../core/http/api-client';
import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, map, Observable, shareReplay, tap } from 'rxjs';
import { PRODUCT_ENDPOINTS } from '../../../core/constants/app.constants';
import { BaseApiService } from '../../../core/http/base-api.service';
import { ApiCollectionResponse, ApiPage, ApiResponse } from '../../../core/http/api-response.model';
import { TablePaginationMeta } from '../../../shared/directives/paginate-table.directive';
import { AlertService } from '../../../shared/services/alert.service';
import {
  InventoryMovement,
  InventoryMovementPayload,
  InventoryLotTrace,
  DecimalInput,
  Product,
  ProductDeleteResponse,
  ProductInventoryResponse,
  ProductInventorySummary,
  ProductImage,
  ProductPayload,
  ProductionOrderPayload,
  UnitOfMeasure,
} from '../models/product.models';
import { buildHttpParams } from '../../../core/http/http-params.util';

@Injectable({
  providedIn: 'root',
})
export class ProductService extends BaseApiService {
  private readonly http = inject(API_TRANSPORT);
  private readonly alertService = inject(AlertService);
  private readonly endpoint = `${PRODUCT_ENDPOINTS.PRODUCTS}`;
  private unitsRequest: Observable<UnitOfMeasure[]> | null = null;
  private unitsExpiresAt = 0;

  readonly products = signal<Product[]>([]);
  readonly pagination = signal<TablePaginationMeta>({ current_page: 1, last_page: 1, total: 0 });
  readonly selectedProduct = signal<Product | null>(null);
  readonly inventorySummary = signal<ProductInventorySummary | null>(null);
  readonly inventoryMovements = signal<InventoryMovement[]>([]);
  readonly inventoryLots = signal<ProductInventoryResponse['lots']>([]);

  list(
    params?: Record<string, string | number | boolean | null | undefined>,
  ): Observable<Product[]> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http
      .get<ApiResponse<ApiPage<Product>>>(this.endpoint, {
        params: buildHttpParams(params),
      })
      .pipe(
        tap((response) => {
          const page = response.data;
          this.products.set(page.data ?? []);
          this.pagination.set({ current_page: page.current_page, last_page: page.last_page, total: page.total });
        }),
        map((response) => response.data.data ?? []),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se pudo obtener la lista de productos'),
        ),
        finalize(() => this.isLoading.set(false)),
      );
  }

  search(
    search = '',
    limit = 20,
    warehouseId?: string | null,
    sellable = false,
  ): Observable<Product[]> {
    return this.http
      .get<ApiCollectionResponse<Product>>(`${this.endpoint}/search`, {
        params: buildHttpParams({
          search,
          limit,
          warehouse_id: warehouseId,
          sellable: sellable ? 1 : undefined,
        }),
      })
      .pipe(
        map((response) => response.data ?? []),
        tap((products) => this.mergeProducts(products)),
      );
  }

  findByBarcode(
    barcode: string,
    warehouseId?: string | null,
    sellable = false,
  ): Observable<Product> {
    return this.http
      .get<ApiResponse<Product>>(
        `${this.endpoint}/by-barcode/${encodeURIComponent(barcode.trim())}`,
        {
          params: buildHttpParams({
            warehouse_id: warehouseId,
            sellable: sellable ? 1 : undefined,
          }),
        },
      )
      .pipe(
        map((response) => response.data),
        tap((product) => this.mergeProducts([product])),
      );
  }

  listUnitsOfMeasure(): Observable<UnitOfMeasure[]> {
    if (this.unitsRequest && this.unitsExpiresAt > Date.now()) return this.unitsRequest;

    this.unitsExpiresAt = Date.now() + 5 * 60_000;
    this.unitsRequest = this.http
      .get<ApiCollectionResponse<UnitOfMeasure>>(`/units-of-measure`)
      .pipe(
        map((response) => response.data ?? []),
        shareReplay({ bufferSize: 1, refCount: false }),
      );

    return this.unitsRequest;
  }

  create(payload: ProductPayload): Observable<Product> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http.post<ApiResponse<Product>>(this.endpoint, payload).pipe(
      map((response) => response.data),
      tap((product) => {
        this.products.update((current) => [product, ...current]);
        this.selectedProduct.set(product);
        this.successMessage.set('Producto creado correctamente');
        this.alertService.success('Producto creado correctamente');
      }),
      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'No se pudo crear el producto'),
      ),
      finalize(() => this.isLoading.set(false)),
    );
  }

  show(id: string): Observable<Product> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http.get<ApiResponse<Product>>(`${this.endpoint}/${id}`).pipe(
      map((response) => response.data),
      tap((product) => this.selectedProduct.set(product)),
      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'No se pudo obtener el producto solicitado'),
      ),
      finalize(() => this.isLoading.set(false)),
    );
  }

  edit(id: string, payload: ProductPayload): Observable<Product> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http.put<ApiResponse<Product>>(`${this.endpoint}/${id}`, payload).pipe(
      map((response) => response.data),
      tap((product) => {
        this.products.update((current) =>
          current.map((item) => (String(item.id) === String(id) ? product : item)),
        );
        this.selectedProduct.set(product);
        this.successMessage.set('Producto actualizado correctamente');
        this.alertService.success('Producto actualizado correctamente');
      }),
      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'No se pudo actualizar el producto'),
      ),
      finalize(() => this.isLoading.set(false)),
    );
  }

  softDelete(id: string): Observable<ProductDeleteResponse> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http.delete<ApiResponse<null>>(`${this.endpoint}/${id}`).pipe(
      map((response) => ({ message: response.message })),
      tap((response) => {
        this.products.update((current) => current.filter((item) => String(item.id) !== String(id)));
        this.selectedProduct.set(null);
        this.successMessage.set(response.message ?? 'Producto eliminado correctamente');
        this.alertService.success(response.message ?? 'Producto eliminado correctamente');
      }),
      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'No se pudo eliminar el producto'),
      ),
      finalize(() => this.isLoading.set(false)),
    );
  }

  getInventory(productId: string): Observable<ProductInventoryResponse> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http
      .get<ApiResponse<ProductInventoryResponse>>(`${this.endpoint}/${productId}/inventory`)
      .pipe(
        map((response) => response.data),
        tap((inventory) => {
          this.inventorySummary.set(inventory.summary);
          this.inventoryMovements.set(inventory.movements);
          this.inventoryLots.set(inventory.lots ?? []);
        }),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se pudo obtener el inventario del producto'),
        ),
        finalize(() => this.isLoading.set(false)),
      );
  }

  getInventorySnapshot(productId: string): Observable<ProductInventoryResponse> {
    return this.http
      .get<ApiResponse<ProductInventoryResponse>>(`${this.endpoint}/${productId}/inventory`)
      .pipe(map((response) => response.data));
  }

  getLotTrace(productId: string, lotId: string, page = 1): Observable<InventoryLotTrace> {
    return this.http
      .get<ApiResponse<InventoryLotTrace>>(
        `${this.endpoint}/${productId}/inventory/lots/${lotId}/trace`,
        { params: { page } },
      )
      .pipe(map((response) => response.data));
  }

  registerInventoryMovement(
    productId: string,
    payload: InventoryMovementPayload,
  ): Observable<ProductInventoryResponse> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http
      .post<ApiResponse<ProductInventoryResponse>>(
        `${this.endpoint}/${productId}/inventory/movements`,
        payload,
      )
      .pipe(
        map((response) => response.data),
        tap((inventory) => {
          this.inventorySummary.set(inventory.summary);
          this.inventoryMovements.set(inventory.movements);
          this.inventoryLots.set(inventory.lots ?? []);
          this.successMessage.set('Inventario actualizado correctamente');
          this.alertService.success('Inventario actualizado correctamente');
        }),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se pudo actualizar el inventario'),
        ),
        finalize(() => this.isLoading.set(false)),
      );
  }

  transferInventory(
    productId: string,
    payload: import('../models/product.models').InventoryTransferPayload,
  ): Observable<ProductInventoryResponse> {
    this.isLoading.set(true);
    this.clearMessages();
    return this.http
      .post<ApiResponse<ProductInventoryResponse>>(
        `${this.endpoint}/${productId}/inventory/transfers`,
        payload,
      )
      .pipe(
        map((response) => response.data),
        tap((inventory) => {
          this.inventorySummary.set(inventory.summary);
          this.inventoryMovements.set(inventory.movements);
          this.inventoryLots.set(inventory.lots ?? []);
          this.successMessage.set('Inventario traspasado correctamente');
        }),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se pudo traspasar el inventario'),
        ),
        finalize(() => this.isLoading.set(false)),
      );
  }

  completeProductionOrder(orderId: string, payload: ProductionOrderPayload): Observable<unknown> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.endpoint}/${orderId}/production-orders/complete`, payload)
      .pipe(
        map((response) => response.data),
        tap(() => this.alertService.success('Transformación completada correctamente')),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se pudo completar la transformación'),
        ),
      );
  }

  createProductionOrder(
    productId: string,
    payload: { available_quantity: DecimalInput; warehouse_id?: string | null },
  ): Observable<{ id: string; available_quantity: DecimalInput }> {
    return this.http
      .post<ApiResponse<{ id: string; available_quantity: DecimalInput }>>(
        `${this.endpoint}/${productId}/production-orders`,
        payload,
      )
      .pipe(
        map((response) => response.data),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se pudo iniciar la orden de transformación'),
        ),
      );
  }

  uploadImage(
    productId: string,
    file: File,
    options: { altText?: string; isPrimary?: boolean } = {},
  ): Observable<ProductImage> {
    const form = new FormData();
    form.append('image', file);
    if (options.altText) form.append('alt_text', options.altText);
    if (options.isPrimary) form.append('is_primary', '1');

    return this.http
      .post<ApiResponse<ProductImage>>(`${this.endpoint}/${productId}/images`, form)
      .pipe(
        map((response) => response.data),
        tap((image) => {
          this.selectedProduct.update((product) =>
            product ? { ...product, images: [...(product.images ?? []), image] } : product,
          );
          this.alertService.success('Imagen agregada correctamente');
        }),
      );
  }

  deleteImage(productId: string, imageId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<null>>(`${this.endpoint}/${productId}/images/${imageId}`)
      .pipe(
        map(() => undefined),
        tap(() => {
          this.selectedProduct.update((product) =>
            product
              ? {
                  ...product,
                  images: (product.images ?? []).filter((image) => image.id !== imageId),
                }
              : product,
          );
          this.alertService.success('Imagen eliminada correctamente');
        }),
      );
  }

  private mergeProducts(products: Product[]): void {
    this.products.update((current) => {
      const merged = new Map(current.map((product) => [product.id, product]));
      for (const product of products) merged.set(product.id, product);
      return [...merged.values()];
    });
  }
}
