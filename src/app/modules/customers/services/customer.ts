import { BaseApiService } from '../../../core/http/base-api.service';
import { buildHttpParams } from '../../../core/http/http-params.util';
import { API_TRANSPORT } from '../../../core/http/api-client';
import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, catchError, map, tap } from 'rxjs';
import { PARTNER_ENDPOINTS } from '../../../core/constants/app.constants';
import { AlertService } from '../../../shared/services/alert.service';
import {
  CreatePartnerRequest,
  Partner,
  PartnerCollectionResponse,
  PartnerDeleteResponse,
  PartnerQueryParams,
  PartnerResponse,
  UpdatePartnerRequest,
} from '../models/customer.models';

@Injectable({
  providedIn: 'root',
})
export class CustomerService extends BaseApiService {
  private readonly http = inject(API_TRANSPORT);
  private readonly alertService = inject(AlertService);
  private readonly endpoint = `${PARTNER_ENDPOINTS.PARTNERS}`;

  // Signals
  partners = signal<Partner[]>([]);
  selectedPartner = signal<Partner | null>(null);

  list(params?: PartnerQueryParams): Observable<Partner[]> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http
      .get<PartnerCollectionResponse | Partner[]>(this.endpoint, {
        params: buildHttpParams(params),
      })
      .pipe(
        map((response) => this.extractPartnerList(response)),
        tap((partners) => {
          this.partners.set(partners);
          this.isLoading.set(false);
        }),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se pudo obtener la lista de contactos comerciales'),
        ),
      );
  }

  show(id: string): Observable<Partner> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http.get<PartnerResponse | Partner>(`${this.endpoint}/${id}`).pipe(
      map((response) => this.extractPartner(response)),
      tap((partner) => {
        this.selectedPartner.set(partner);
        this.isLoading.set(false);
      }),
      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'No se pudo obtener el contacto solicitado'),
      ),
    );
  }

  create(payload: CreatePartnerRequest): Observable<Partner> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http.post<PartnerResponse | Partner>(this.endpoint, payload).pipe(
      map((response) => this.extractPartner(response)),
      tap((partner) => {
        this.partners.update((current) => [partner, ...current]);
        this.selectedPartner.set(partner);
        const message = 'Contacto comercial creado correctamente';
        this.successMessage.set(message);
        this.alertService.success(message);
        this.isLoading.set(false);
      }),
      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'No se pudo crear el contacto comercial'),
      ),
    );
  }

  edit(id: string | number, payload: UpdatePartnerRequest): Observable<Partner> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http.put<PartnerResponse | Partner>(`${this.endpoint}/${id}`, payload).pipe(
      map((response) => this.extractPartner(response)),
      tap((partner) => {
        this.partners.update((current) =>
          current.map((item) => (String(item.id) === String(id) ? partner : item)),
        );
        this.selectedPartner.set(partner);
        const message = 'Contacto comercial actualizado correctamente';
        this.successMessage.set(message);
        this.alertService.success(message);
        this.isLoading.set(false);
      }),
      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'No se pudo actualizar el contacto comercial'),
      ),
    );
  }

  softDelete(id: string | number): Observable<PartnerDeleteResponse> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http.delete<PartnerDeleteResponse>(`${this.endpoint}/${id}`).pipe(
      tap((response) => {
        this.partners.update((current) => current.filter((item) => String(item.id) !== String(id)));
        const message = response.message || 'Contacto comercial eliminado correctamente';
        this.successMessage.set(message);
        this.alertService.success(message);
        this.isLoading.set(false);
      }),
      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'No se pudo eliminar el contacto comercial'),
      ),
    );
  }

  private extractPartnerList(response: PartnerCollectionResponse | Partner[]): Partner[] {
    if (Array.isArray(response)) {
      return response;
    }

    if (Array.isArray(response.data)) {
      return response.data;
    }

    return [];
  }

  private extractPartner(response: PartnerResponse | Partner): Partner {
    if (this.isPartnerResponse(response)) {
      return response.data;
    }

    return response;
  }

  private isPartnerResponse(response: PartnerResponse | Partner): response is PartnerResponse {
    return typeof response === 'object' && response !== null && 'data' in response;
  }
}
