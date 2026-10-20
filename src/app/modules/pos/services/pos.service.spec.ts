import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PosService } from './pos.service';

describe('PosService', () => {
  let service: PosService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PosService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends a stable idempotency key and every tender in a POS sale', () => {
    service.sell({
      cash_session_id: 'session-1',
      partner_id: null,
      is_final_consumer: true,
      credit_amount: '0.00',
      keep_excess_as_advance: false,
      advance_allocations: [],
      payments: [
        { payment_method_id: 'cash-1', amount: '7.00', received_amount: '10.00' },
        { payment_method_id: 'card-1', amount: '3.00', reference: 'AUTH-1' },
      ],
      items: [{ product_id: 'product-1', tax_id: null, description: 'Producto', quantity: '1', unit_price: '10', discount: '0.00', tax_included: false }],
    }, 'pos-sale-key-1').subscribe();

    const request = http.expectOne((item) => item.url.endsWith('/pos/sales'));
    expect(request.request.headers.get('Idempotency-Key')).toBe('pos-sale-key-1');
    expect(request.request.body.payments).toHaveLength(2);
    request.flush({ data: { document: { id: 'document-1', items: [] }, payments: [] } });
  });

  it('serializes opening money and adds an idempotency key', () => {
    service.openSession('register-1', 25, 'Inicio').subscribe();
    const request = http.expectOne((item) => item.url.endsWith('/cash-sessions/open'));
    expect(request.request.body).toEqual({ cash_register_id: 'register-1', opening_amount: '25.00', notes: 'Inicio' });
    expect(request.request.headers.has('Idempotency-Key')).toBe(true);
    request.flush({ data: { id: 'session-1' } });
  });
});
