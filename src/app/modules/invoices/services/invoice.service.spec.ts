import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { APP_API, INVOICE_ENDPOINTS } from '../../../core/constants/app.constants';
import {
  CreateInvoicePayload,
  Invoice,
  InvoicePreview,
  InvoicePreviewPayload,
} from '../models/invoice.models';
import { InvoiceService } from './invoice.service';

describe('InvoiceService', () => {
  let service: InvoiceService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    service = TestBed.inject(InvoiceService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('requests an authoritative invoice preview without client totals', async () => {
    const payload: InvoicePreviewPayload = {
      currency: 'USD',
      items: [
        {
          description: 'Servicio',
          quantity: '2',
          unit_price: '11.5',
          discount: '0',
          tax_id: 'tax-15',
          tax_included: true,
        },
      ],
    };
    const preview: InvoicePreview = {
      currency: 'USD',
      rounding: 'HALF_UP_PER_LINE',
      gross_subtotal: '20.00',
      discount_total: '0.00',
      subtotal: '20.00',
      tax_total: '3.00',
      total: '23.00',
      taxes: [],
      lines: [],
    };

    const resultPromise = firstValueFrom(service.preview(payload));
    const request = httpTesting.expectOne(
      `${APP_API.BASE_URL}${INVOICE_ENDPOINTS.INVOICES}/preview`,
    );

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payload);
    expect(request.request.body).not.toHaveProperty('total');
    request.flush({ data: preview });

    await expect(resultPromise).resolves.toEqual(preview);
  });

  it('reuses the supplied idempotency key for invoice creation', async () => {
    const payload: CreateInvoicePayload = {
      partner_id: 'partner-1',
      currency: 'USD',
      issue_now: false,
      sale_condition: 'cash',
      items: [{ description: 'Servicio', quantity: '1', unit_price: '10' }],
    };
    const invoice = { id: 'invoice-1' } as Invoice;

    const resultPromise = firstValueFrom(service.create(payload, 'invoice-key-123'));
    const request = httpTesting.expectOne(`${APP_API.BASE_URL}${INVOICE_ENDPOINTS.INVOICES}`);

    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Idempotency-Key')).toBe('invoice-key-123');
    request.flush({ data: invoice });

    await expect(resultPromise).resolves.toEqual(invoice);
  });

  it('sends an idempotency key when issuing an existing invoice', async () => {
    const invoice = { id: 'invoice-1' } as Invoice;

    const resultPromise = firstValueFrom(service.issue(invoice.id, 'issue-key-123'));
    const request = httpTesting.expectOne(
      `${APP_API.BASE_URL}${INVOICE_ENDPOINTS.INVOICES}/${invoice.id}/issue`,
    );

    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Idempotency-Key')).toBe('issue-key-123');
    request.flush({ data: invoice });

    await expect(resultPromise).resolves.toEqual(invoice);
  });

  it('retries a rejected SRI process with an idempotency key', async () => {
    const invoice = {
      id: 'invoice-1',
      status: 'issued',
      sri_status: 'queued',
      sri_process: { state: 'queued', stage: 'queued', attempts: 0 },
    } as Invoice;

    service.invoices.set([{ id: invoice.id, status: 'rejected' } as Invoice]);

    const resultPromise = firstValueFrom(service.retrySri(invoice.id, 'retry-key-123'));
    const request = httpTesting.expectOne(
      `${APP_API.BASE_URL}${INVOICE_ENDPOINTS.INVOICES}/${invoice.id}/sri-retry`,
    );

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({});
    expect(request.request.headers.get('Idempotency-Key')).toBe('retry-key-123');
    request.flush({ data: invoice });

    await expect(resultPromise).resolves.toEqual(invoice);
    expect(service.invoices()[0]).toEqual(invoice);
    expect(service.selectedInvoice()).toEqual(invoice);
  });

  it('refreshes and merges the current SRI status', async () => {
    const invoice = { id: 'invoice-1', status: 'issued', sri_status: 'queued' } as Invoice;
    const status = {
      document_id: invoice.id,
      status: 'authorized' as const,
      sri_status: 'authorized',
      sri_process: { state: 'authorized', stage: 'completed', attempts: 2 },
    };
    service.invoices.set([invoice]);
    service.selectedInvoice.set(invoice);

    const resultPromise = firstValueFrom(service.sriStatus(invoice.id));
    const request = httpTesting.expectOne(
      `${APP_API.BASE_URL}${INVOICE_ENDPOINTS.INVOICES}/${invoice.id}/sri-status`,
    );

    expect(request.request.method).toBe('GET');
    request.flush({ data: status });

    await expect(resultPromise).resolves.toEqual(status);
    expect(service.invoices()[0].sri_status).toBe('authorized');
    expect(service.selectedInvoice()?.sri_process?.stage).toBe('completed');
  });
});
