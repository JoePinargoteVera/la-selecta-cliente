import { APP_API } from '../../../core/constants/app.constants';
import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Invoice } from '../models/invoice.models';
import { InvoiceRidePdfService } from './invoice-ride-pdf.service';
import { environment } from '../../../../environments/environment';

describe('InvoiceRidePdfService', () => {
  let service: InvoiceRidePdfService;
  let http: HttpTestingController;

  const invoice: Invoice = {
    id: 'invoice-1',
    company_id: 'company-1',
    partner_id: 'partner-1',
    type: 'invoice',
    number: '001-001-000000015',
    establishment: '1',
    emission_point: '1',
    sequential: '15',
    status: 'authorized',
    sri_status: 'authorized',
    subtotal: 100,
    tax_total: 15,
    total: 115,
    currency: 'USD',
    items: [],
  };

  beforeEach(() => {
    service = TestBed.inject(InvoiceRidePdfService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  it('only enables RIDE generation for authorized invoices', () => {
    expect(service.canGeneratePdf(invoice)).toBe(true);
    expect(service.canGeneratePdf({ ...invoice, status: 'issued', sri_status: 'issued' })).toBe(
      false,
    );
    expect(service.getLegalInvoiceNumber(invoice)).toBe('001-001-000000015');
  });

  it('opens the signed backend PDF directly in a clean native-viewer tab', async () => {
    const viewerDocument = document.implementation.createHTMLDocument();
    const replace = vi.fn();
    const viewerWindow = {
      document: viewerDocument,
      location: { replace },
      close: vi.fn(),
    } as unknown as Window;
    vi.spyOn(window, 'open').mockReturnValue(viewerWindow);

    const opening = service.open(invoice);
    const request = http.expectOne(environment.apiBaseUrl + '/invoices/invoice-1/ride-url');
    expect(request.request.method).toBe('GET');
    request.flush({
      data: {
        url: '/api/invoice-rides/invoice-1?expires=123&signature=signed',
      },
    });
    await opening;

    expect(viewerDocument.querySelector('button')).toBeNull();
    expect(viewerDocument.body.textContent).toBe('Abriendo factura…');
    expect(replace).toHaveBeenCalledWith(
      `${APP_API.BASE_URL}/invoice-rides/invoice-1?expires=123&signature=signed`,
    );
  });
});
