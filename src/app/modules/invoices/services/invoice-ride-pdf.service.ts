import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { APP_API } from '../../../core/constants/app.constants';
import { Invoice } from '../models/invoice.models';
import { InvoiceService } from './invoice.service';

@Injectable({ providedIn: 'root' })
export class InvoiceRidePdfService {
  private readonly invoiceService = inject(InvoiceService);
  private readonly authorizedStatuses = new Set(['authorized', 'autorizado']);
  private readonly xmlFieldKeys = [
    'authorized_xml',
    'authorization_xml',
    'xml_autorizado',
    'xml_firmado',
    'signed_xml',
    'sri_xml',
    'ride_xml',
    'xml',
    'comprobante',
  ];

  isAuthorized(invoice: Invoice | null | undefined): boolean {
    return (
      !!invoice &&
      this.authorizedStatuses.has(this.normalizeStatus(invoice.sri_status || invoice.status))
    );
  }

  canGeneratePdf(invoice: Invoice | null | undefined): boolean {
    return this.isAuthorized(invoice);
  }

  hasXml(invoice: Invoice | null | undefined): boolean {
    if (!invoice) return false;
    const record = invoice as unknown as Record<string, unknown>;
    return this.xmlFieldKeys.some(
      (key) => typeof record[key] === 'string' && String(record[key]).trim().length > 0,
    );
  }

  getLegalInvoiceNumber(invoice: Invoice | null | undefined): string {
    if (!invoice) return 'Sin numero';
    const rawNumber = String(invoice.number ?? '').trim();
    if (/^\d{3}-\d{3}-\d{9}$/.test(rawNumber)) return rawNumber;
    const establishment = this.onlyDigits(String(invoice.establishment ?? invoice.estab ?? ''));
    const emissionPoint = this.onlyDigits(
      String(invoice.emission_point ?? invoice.pto_emi ?? invoice.ptoEmi ?? ''),
    );
    const sequential = this.onlyDigits(
      String(
        invoice.secuencial ??
          invoice.sequential ??
          invoice.sequential_number ??
          invoice.sequence_number ??
          invoice.sri_sequential ??
          rawNumber,
      ),
    );
    if (establishment && emissionPoint && sequential) {
      return (
        establishment.padStart(3, '0') +
        '-' +
        emissionPoint.padStart(3, '0') +
        '-' +
        sequential.padStart(9, '0')
      );
    }
    return String(
      invoice.legal_number ??
        invoice.sri_number ??
        invoice.document_number ??
        rawNumber ??
        'Sin numero',
    );
  }

  async open(invoice: Invoice): Promise<void> {
    if (!this.canGeneratePdf(invoice)) {
      throw new Error('El PDF RIDE solo se puede abrir cuando la factura está autorizada.');
    }

    const viewerWindow = window.open('', '_blank');
    if (!viewerWindow) {
      throw new Error(
        'El navegador bloqueó la nueva pestaña. Habilita las ventanas emergentes e intenta otra vez.',
      );
    }

    viewerWindow.opener = null;
    this.renderLoading(viewerWindow);

    try {
      const signedPath = await firstValueFrom(this.invoiceService.rideViewUrl(invoice.id));
      viewerWindow.location.replace(this.resolveViewUrl(signedPath));
    } catch (error) {
      viewerWindow.close();
      throw error;
    }
  }

  private renderLoading(viewerWindow: Window): void {
    const document = viewerWindow.document;
    document.documentElement.lang = 'es';
    document.title = 'Abriendo factura…';
    document.body.style.cssText =
      'margin:0;display:grid;min-height:100vh;place-items:center;background:#eef3f8;color:#102a43;font:600 16px system-ui,sans-serif';
    document.body.textContent = 'Abriendo factura…';
  }

  private resolveViewUrl(signedPath: string): string {
    const apiBaseUrl = new URL(APP_API.BASE_URL, window.location.origin);
    return new URL(signedPath, apiBaseUrl.origin).toString();
  }

  private normalizeStatus(value: unknown): string {
    return String(value ?? '')
      .trim()
      .toLowerCase();
  }

  private onlyDigits(value: string): string {
    return value.replace(/\D/g, '');
  }
}
