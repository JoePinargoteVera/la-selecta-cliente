import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { API_TRANSPORT } from '../../core/http/api-client';
import { ApiResponse } from '../../core/http/api-response.model';
import {
  CreditNote,
  CreditNoteOptions,
  CreditNotePayload,
  CreditNotePreview,
  CreditNoteSource,
  CreditReceivable,
} from './credit-note.models';

@Injectable({ providedIn: 'root' })
export class CreditNoteService {
  private readonly http = inject(API_TRANSPORT);
  private readonly endpoint = '/credit-notes';

  list(): Observable<CreditNote[]> {
    return this.http.get<ApiResponse<CreditNote[]>>(this.endpoint).pipe(map((r) => r.data));
  }
  options(q = ''): Observable<CreditNoteOptions> {
    return this.http
      .get<ApiResponse<CreditNoteOptions>>(this.endpoint + '/options', { params: { q } })
      .pipe(map((r) => r.data));
  }
  source(id: string): Observable<CreditNoteSource> {
    return this.http
      .get<ApiResponse<CreditNoteSource>>(this.endpoint + '/source/' + id)
      .pipe(map((r) => r.data));
  }
  preview(payload: CreditNotePayload): Observable<CreditNotePreview> {
    return this.http
      .post<ApiResponse<CreditNotePreview>>(this.endpoint + '/preview', payload)
      .pipe(map((r) => r.data));
  }
  create(payload: CreditNotePayload, key: string): Observable<CreditNote> {
    return this.mutate('', payload, key);
  }
  show(id: string): Observable<CreditNote> {
    return this.http
      .get<ApiResponse<CreditNote>>(this.endpoint + '/' + id)
      .pipe(map((r) => r.data));
  }
  mutate(path: string, payload: unknown, key: string): Observable<CreditNote> {
    return this.http
      .post<ApiResponse<CreditNote>>(this.endpoint + path, payload, {
        headers: { 'Idempotency-Key': key },
      })
      .pipe(map((r) => r.data));
  }
  receivables(id: string): Observable<CreditReceivable[]> {
    return this.http
      .get<ApiResponse<CreditReceivable[]>>(this.endpoint + '/' + id + '/receivables')
      .pipe(map((r) => r.data));
  }
  sendEmail(id: string): Observable<unknown> {
    return this.http.post(this.endpoint + '/' + id + '/send-email', {});
  }
  download(id: string, kind: 'xml' | 'ride'): Observable<Blob> {
    return this.http.get(this.endpoint + '/' + id + '/' + kind, { responseType: 'blob' });
  }
}
