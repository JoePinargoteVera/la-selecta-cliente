import { API_TRANSPORT } from '../../../core/http/api-client';
import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { AlertService } from '../../../shared/services/alert.service';
import { CATEGORY_ENDPOINTS } from '../../../core/constants/app.constants';
import {
  Category,
  CategoryCollectionResponse,
  CategoryDeleteResponse,
  CategoryQueryParams,
  CategoryResponse,
  CreateCategoryrequest,
  UpdateCategoryRequest,
} from '../models/category.model';
import { catchError, finalize, map, Observable, tap } from 'rxjs';
import { buildHttpParams } from '../../../core/http/http-params.util';
import { BaseApiService } from '../../../core/http/base-api.service';

@Injectable({
  providedIn: 'root',
})
export class CategoryService extends BaseApiService {
  private readonly http = inject(API_TRANSPORT);
  private readonly alertService = inject(AlertService);
  private readonly endpoint = `${CATEGORY_ENDPOINTS.CATEGORIES}`;

  categories = signal<Category[]>([]);
  selectedCategory = signal<Category | null>(null);
  // isLoading = signal(false);
  // error = signal<string | null>(null);
  // successMessage = signal<string | null>(null);

  list(params?: CategoryQueryParams): Observable<Category[]> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http
      .get<CategoryCollectionResponse>(this.endpoint, {
        params: buildHttpParams(params),
      })
      .pipe(
        map((response) => response.data),
        tap((categories) => {
          this.categories.set(categories);
          // this.isLoading.set(false);
        }),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se puedieron obtener las categorias'),
        ),
        finalize(() => {
          this.isLoading.set(false);
        }),
      );
  }

  show(id: string): Observable<Category> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http.get<CategoryResponse>(`${this.endpoint}/${id}`).pipe(
      map((response) => response.data),
      tap((category) => {
        this.selectedCategory.set(category);
      }),
      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'No se pudo obtener la categoria solicitada'),
      ),
      finalize(() => {
        this.isLoading.set(false);
      }),
    );
  }

  create(payload: CreateCategoryrequest): Observable<Category> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http.post<CategoryResponse>(`${this.endpoint}`, payload).pipe(
      tap((response) => {
        this.successMessage.set(response.message ?? null);
        if (response.message) {
          this.alertService.success(response.message);
        }
        this.categories.update((current) => [response.data, ...current]);
        this.selectedCategory.set(response.data);
      }),
      map((response) => response.data),

      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'No se pudo crear la categoria'),
      ),
      finalize(() => {
        this.isLoading.set(false);
      }),
    );
  }

  edit(id: string, payload: UpdateCategoryRequest): Observable<Category> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http.put<CategoryResponse>(`${this.endpoint}/${id}`, payload).pipe(
      tap((response) => {
        this.categories.update((current) =>
          current.map((item) => (String(item.id) === String(id) ? response.data : item)),
        );
        this.selectedCategory.set(response.data);
        this.successMessage.set(response.message ?? null);

        if (response.message) {
          this.alertService.success(response.message);
        }
      }),
      map((response) => response.data),
      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'no se pudo actualizar la categoria'),
      ),
      finalize(() => {
        this.isLoading.set(false);
      }),
    );
  }

  softDelete(id: string): Observable<CategoryDeleteResponse> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http.delete<CategoryDeleteResponse>(`${this.endpoint}/${id}`).pipe(
      tap((response) => {
        this.categories.update((current) =>
          current.filter((item) => String(item.id) !== String(id)),
        );
        this.successMessage.set(response.message ?? null);
        if (response.message) {
          this.alertService.success(response.message);
        }
      }),
      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'No se pudo eliminar la categoria'),
      ),
      finalize(() => {
        this.isLoading.set(false);
      }),
    );
  }
}
