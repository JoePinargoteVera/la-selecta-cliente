import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { API_BASE_URL, API_TRANSPORT } from './api-client';

describe('API transport', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'https://selecta.test/api/' },
      ],
    }),
  );

  it('resolves domain paths and preserves explicit download URLs', () => {
    const api = TestBed.inject(API_TRANSPORT);
    api.get('/products', { params: { active: true } }).subscribe();
    const first = TestBed.inject(HttpTestingController).expectOne(
      'https://selecta.test/api/products?active=true',
    );
    first.flush({ data: [] });
    api.get('https://documents.test/signed?signature=abc', { responseType: 'blob' }).subscribe();
    const download = TestBed.inject(HttpTestingController).expectOne(
      'https://documents.test/signed?signature=abc',
    );
    expect(download.request.responseType).toBe('blob');
    download.flush(new Blob(['document']));
  });

  it('keeps transport headers and validation errors available to the domain', () => {
    const error = vi.fn();
    TestBed.inject(API_TRANSPORT)
      .post(
        '/payments',
        { amount: '2.00' },
        {
          headers: { 'Idempotency-Key': 'operation-123' },
        },
      )
      .subscribe({ error });
    const request = TestBed.inject(HttpTestingController).expectOne(
      'https://selecta.test/api/payments',
    );
    expect(request.request.headers.get('Idempotency-Key')).toBe('operation-123');
    request.flush(
      { errors: { amount: ['Importe inválido.'] } },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    expect(error.mock.calls[0][0].error.errors.amount[0]).toBe('Importe inválido.');
  });
});
