import { HttpClient, HttpContext, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import { APP_API } from '../constants/app.constants';

export type RequestOptions = {
  headers?: HttpHeaders | Record<string, string | string[]>;
  params?:
    HttpParams | Record<string, string | number | boolean | readonly (string | number | boolean)[]>;
  context?: HttpContext;
  withCredentials?: boolean;
};

/** Port for JSON requests and document downloads, independent of the API address. */
export interface ApiTransport {
  get(path: string, options: RequestOptions & { responseType: 'blob' }): Observable<Blob>;
  get<T>(path: string, options?: RequestOptions): Observable<T>;
  post(
    path: string,
    payload: unknown,
    options: RequestOptions & { responseType: 'blob' },
  ): Observable<Blob>;
  post<T>(path: string, payload: unknown, options?: RequestOptions): Observable<T>;
  put<T>(path: string, payload: unknown, options?: RequestOptions): Observable<T>;
  patch<T>(path: string, payload: unknown, options?: RequestOptions): Observable<T>;
  delete<T>(path: string, options?: RequestOptions & { body?: unknown }): Observable<T>;
}

export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => APP_API.BASE_URL,
});

@Injectable({ providedIn: 'root' })
export class ApiClient implements ApiTransport {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL).replace(/\/$/, '');

  get(path: string, options: RequestOptions & { responseType: 'blob' }): Observable<Blob>;
  get<T>(path: string, options?: RequestOptions): Observable<T>;
  get<T>(
    path: string,
    options: RequestOptions & { responseType?: 'blob' } = {},
  ): Observable<T | Blob> {
    if (options.responseType === 'blob')
      return this.http.get(this.url(path), { ...options, responseType: 'blob' });
    return this.http.get<T>(this.url(path), options as RequestOptions);
  }
  post(
    path: string,
    payload: unknown,
    options: RequestOptions & { responseType: 'blob' },
  ): Observable<Blob>;
  post<T>(path: string, payload: unknown, options?: RequestOptions): Observable<T>;
  post<T>(
    path: string,
    payload: unknown,
    options: RequestOptions & { responseType?: 'blob' } = {},
  ): Observable<T | Blob> {
    if (options.responseType === 'blob')
      return this.http.post(this.url(path), payload, { ...options, responseType: 'blob' });
    return this.http.post<T>(this.url(path), payload, options as RequestOptions);
  }
  put<T>(path: string, payload: unknown, options?: RequestOptions): Observable<T> {
    return this.http.put<T>(this.url(path), payload, options);
  }
  patch<T>(path: string, payload: unknown, options?: RequestOptions): Observable<T> {
    return this.http.patch<T>(this.url(path), payload, options);
  }
  delete<T>(path: string, options?: RequestOptions & { body?: unknown }): Observable<T> {
    return this.http.delete<T>(this.url(path), options);
  }
  private url(path: string): string {
    return /^https?:\/\//.test(path) ? path : `${this.baseUrl}/${path.replace(/^\//, '')}`;
  }
}

export const API_TRANSPORT = new InjectionToken<ApiTransport>('API_TRANSPORT', {
  providedIn: 'root',
  factory: () => inject(ApiClient),
});
