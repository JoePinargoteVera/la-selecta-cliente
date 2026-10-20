import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Auth } from '../../../auth/service/auth';
import { Invoice as InvoiceModel } from '../../models/invoice.models';
import { InvoiceRidePdfService } from '../../services/invoice-ride-pdf.service';
import { InvoiceService } from '../../services/invoice.service';

import { Invoice } from './invoice';

describe('Invoice', () => {
  let component: Invoice;
  let fixture: ComponentFixture<Invoice>;
  let auth: Auth;
  let invoiceService: InvoiceService;
  let invoiceRidePdfService: InvoiceRidePdfService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Invoice],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(Invoice);
    component = fixture.componentInstance;
    auth = TestBed.inject(Auth);
    invoiceService = TestBed.inject(InvoiceService);
    invoiceRidePdfService = TestBed.inject(InvoiceRidePdfService);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('identifies a returned SRI invoice as retryable for authorized users', () => {
    vi.spyOn(auth, 'hasPermission').mockReturnValue(true);
    const invoice = rejectedInvoice();

    expect(component.canRetryInvoiceSri(invoice)).toBe(true);
    expect(component.getSriStatusLabel(invoice)).toBe('Rechazada');
    expect(component.getSriStageLabel(invoice)).toBe('Devuelta en recepción');
  });

  it('uses the retry endpoint and replaces the selected invoice', () => {
    vi.spyOn(auth, 'hasPermission').mockReturnValue(true);
    const rejected = rejectedInvoice();
    const queued = {
      ...rejected,
      sri_status: 'queued',
      sri_process: { state: 'queued', stage: 'queued', attempts: 0 },
    };
    vi.spyOn(invoiceService, 'retrySri').mockReturnValue(of(queued));
    component.selectedInvoice.set(rejected);

    component.processSelectedInvoiceSri();

    expect(invoiceService.retrySri).toHaveBeenCalledWith(rejected.id);
    expect(component.selectedInvoice()).toEqual(queued);
    expect(component.isProcessingSri()).toBe(false);
  });

  it('shows the rejection reason stored in the raw SRI response', () => {
    const invoice = {
      ...rejectedInvoice(),
      sri_process: { state: 'rejected', stage: 'reception_rejected', attempts: 24 },
      sri_response: {
        RespuestaRecepcionComprobante: {
          comprobantes: {
            comprobante: {
              mensajes: {
                mensaje: {
                  mensaje: 'ARCHIVO NO CUMPLE ESTRUCTURA XML',
                  informacionAdicional: "Value '1.739130' exceeds fractionDigits 2.",
                },
              },
            },
          },
        },
      },
    };

    expect(component.getSriLastError(invoice)).toBe(
      "ARCHIVO NO CUMPLE ESTRUCTURA XML — Value '1.739130' exceeds fractionDigits 2.",
    );
  });

  it('removes a previous SRI error when a refreshed invoice is authorized', () => {
    const rejected = {
      ...rejectedInvoice(),
      sri_process: { state: 'failed', stage: 'failed', attempts: 1, last_error: 'Firmador no disponible' },
      sri_response: { message: 'Firmador no disponible' },
    };
    vi.spyOn(invoiceService, 'sriStatus').mockReturnValue(of({
      document_id: rejected.id,
      status: 'authorized',
      sri_status: 'authorized',
      sri_process: { state: 'authorized', stage: 'completed', attempts: 2, last_error: null },
      sri_response: { estado: 'AUTORIZADO' },
    }));
    component.selectedInvoice.set(rejected);
    component.viewError.set('No se pudo consultar el estado actualizado del SRI.');

    component.refreshSelectedInvoiceSri();
    fixture.detectChanges();

    expect(component.isSriAuthorized(component.selectedInvoice()!)).toBe(true);
    expect(component.getSriLastError(component.selectedInvoice()!)).toBeNull();
    expect(component.viewError()).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Firmador no disponible');
  });

  it('checks an open invoice automatically and stops after authorization', async () => {
    const rejected = rejectedInvoice();
    const sriStatus = vi.spyOn(invoiceService, 'sriStatus').mockReturnValue(of({
      document_id: rejected.id,
      status: 'authorized',
      sri_status: 'authorized',
      sri_process: { state: 'authorized', stage: 'completed', attempts: 2 },
      sri_response: { estado: 'AUTORIZADO' },
    }));
    vi.spyOn(invoiceService, 'show').mockReturnValue(of(rejected));
    vi.useFakeTimers();
    try {
      component.openInvoiceView(rejected);
      await vi.advanceTimersByTimeAsync(0);
      expect(component.isSriAuthorized(component.selectedInvoice()!)).toBe(true);
      expect(sriStatus).toHaveBeenCalledWith(rejected.id, true);

      await vi.advanceTimersByTimeAsync(10_000);
      expect(sriStatus).toHaveBeenCalledTimes(1);
      component.closeInvoiceView();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows one open action and opens an authorized RIDE without a custom download', async () => {
    const invoice = { ...rejectedInvoice(), status: 'authorized', sri_status: 'authorized' };
    const open = vi.spyOn(invoiceRidePdfService, 'open').mockResolvedValue();
    component.selectedInvoice.set(invoice);
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('Abrir factura');
    expect(fixture.nativeElement.textContent).not.toContain('Descargar RIDE');

    await component.openSelectedInvoicePdf();
    await fixture.whenStable();

    expect(open).toHaveBeenCalledWith(invoice);
    expect(fixture.nativeElement.querySelector('iframe')).toBeNull();
    expect(component.isGeneratingPdf()).toBe(false);
    expect(component.viewError()).toBeNull();
  });
});

function rejectedInvoice(): InvoiceModel {
  return {
    id: 'invoice-1',
    company_id: 'company-1',
    partner_id: 'partner-1',
    type: 'invoice',
    number: '001-001-000000001',
    status: 'rejected',
    sri_status: 'rejected',
    sri_process: {
      state: 'rejected',
      stage: 'reception_rejected',
      attempts: 1,
      last_error: 'ARCHIVO NO CUMPLE ESTRUCTURA XML',
    },
    subtotal: 5.22,
    tax_total: 0.78,
    total: 6,
    currency: 'USD',
    items: [],
  };
}
