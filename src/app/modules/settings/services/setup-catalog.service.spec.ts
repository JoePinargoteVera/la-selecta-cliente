import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { APP_API, SETUP_ENDPOINTS, TAX_ENDPOINTS } from '../../../core/constants/app.constants';
import { Tax } from '../models/setup.models';
import { SetupCatalogService } from './setup-catalog.service';

describe('SetupCatalogService', () => {
  let service: SetupCatalogService;
  let http: HttpTestingController;

  const tax: Tax = {
    id: 'tax-15',
    company_id: 'company-1',
    name: 'IVA 15%',
    percentage: 15,
    sri_code: '4',
    active: true,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SetupCatalogService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shares catalog requests and invalidates taxes after an update', () => {
    const first: Tax[][] = [];
    const second: Tax[][] = [];

    service.listTaxes('company-1').subscribe((items) => first.push(items));
    service.listTaxes('company-1').subscribe((items) => second.push(items));

    http
      .expectOne(
        (request) =>
          request.url === `${APP_API.BASE_URL}${SETUP_ENDPOINTS.TAXES}` &&
          request.params.get('company_id') === 'company-1',
      )
      .flush({ data: [tax] });

    expect(first[0]).toEqual([tax]);
    expect(second[0]).toEqual([tax]);

    service.updateTax(tax.id, { active: false }).subscribe();
    http
      .expectOne(`${APP_API.BASE_URL}${TAX_ENDPOINTS.TAXES}/${tax.id}`)
      .flush({ data: { ...tax, active: false } });

    service.listTaxes('company-1').subscribe();
    http
      .expectOne(
        (request) =>
          request.url === `${APP_API.BASE_URL}${SETUP_ENDPOINTS.TAXES}` &&
          request.params.get('company_id') === 'company-1',
      )
      .flush({ data: [{ ...tax, active: false }] });
  });
});
