import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  HostListener,
  inject,
  OnInit,
  signal,
  ViewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLinkWithHref } from '@angular/router';
import { EMPTY, Subscription, catchError, exhaustMap, filter, finalize, timer } from 'rxjs';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { Auth } from '../../../auth/service/auth';
import { Invoice as InvoiceModel, InvoiceSriStatus } from '../../models/invoice.models';
import { InvoiceRidePdfService } from '../../services/invoice-ride-pdf.service';
import { InvoiceService } from '../../services/invoice.service';
import { FocusTrapDirective } from '../../../../shared/directives/focus-trap.directive';

@Component({
  selector: 'app-invoice',
  imports: [AppIcon,
    PaginateTableDirective,
    CommonModule,
    FormsModule,
    RouterLinkWithHref,
    CurrencyPipe,
    DatePipe,
    FocusTrapDirective,
  ],
  templateUrl: './invoice.html',
  styleUrl: './invoice.css',
})
export class Invoice implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(Auth);
  private readonly invoiceService = inject(InvoiceService);
  private readonly invoiceRidePdfService = inject(InvoiceRidePdfService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private dialogTrigger: HTMLElement | null = null;
  private sriPollSubscription?: Subscription;

  @ViewChild('invoiceDialogClose') private invoiceDialogClose?: ElementRef<HTMLButtonElement>;

  readonly invoices = this.invoiceService.invoices;
  readonly isLoading = this.invoiceService.isLoading;
  readonly error = this.invoiceService.error;
  readonly selectedStatus = signal<'all' | string>('all');
  readonly selectedInvoice = signal<InvoiceModel | null>(null);
  readonly viewError = signal<string | null>(null);
  readonly isSendingEmail = signal(false);
  readonly isGeneratingPdf = signal(false);
  readonly isProcessingSri = signal(false);
  readonly isRefreshingSri = signal(false);
  readonly canCreateInvoice = computed(() => this.auth.hasPermission(PERMISSIONS.POS_USE));
  readonly canIssueInvoice = computed(() => this.auth.hasPermission(PERMISSIONS.DOCUMENTS_ISSUE));
  readonly canSendInvoice = computed(() => this.auth.hasPermission(PERMISSIONS.DOCUMENTS_SEND));
  readonly canEmailSelectedInvoice = computed(() => {
    const invoice = this.selectedInvoice();
    return (
      this.canSendInvoice() &&
      Boolean(invoice) &&
      this.isSriAuthorized(invoice!) &&
      !invoice?.is_final_consumer &&
      Boolean(invoice?.partner?.email)
    );
  });

  readonly filteredInvoices = computed(() => {
    const status = this.selectedStatus();
    if (status === 'all') {
      return this.invoices();
    }

    return this.invoices().filter((invoice) => this.invoiceMatchesStatus(invoice, status));
  });

  readonly totalAmount = computed(() =>
    this.filteredInvoices().reduce((acc, invoice) => acc + (invoice.total ?? 0), 0),
  );
  readonly authorizedCount = computed(
    () => this.invoices().filter((invoice) => this.canGeneratePdf(invoice)).length,
  );

  ngOnInit(): void {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => this.syncInvoiceFromUrl(params.get('modal'), params.get('modalId')));
    this.loadInvoices();
  }

  loadInvoices(): void {
    this.invoiceService
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() =>
        this.syncInvoiceFromUrl(
          this.route.snapshot.queryParamMap.get('modal'),
          this.route.snapshot.queryParamMap.get('modalId'),
        ),
      );
  }

  getDisplayStatus(invoice: InvoiceModel): string {
    return this.getSriStatusLabel(invoice);
  }

  getSriStatusLabel(invoice: InvoiceModel): string {
    const labels: Record<string, string> = {
      draft: 'Borrador',
      issued: 'Emitida',
      queued: 'En cola',
      processing: 'Procesando',
      received: 'Recibida por el SRI',
      pending: 'Esperando autorización',
      authorized: 'Autorizada',
      rejected: 'Rechazada',
      error: 'Error de procesamiento',
      failed: 'Proceso fallido',
      cancelled: 'Anulada',
    };

    const status = this.getSriState(invoice);
    return labels[status] ?? status;
  }

  getSriStageLabel(invoice: InvoiceModel): string {
    const labels: Record<string, string> = {
      queued: 'Solicitud preparada para el worker',
      starting: 'Iniciando proceso',
      generating_xml: 'Generando XML',
      signing_xml: 'Firmando XML',
      sending_reception: 'Enviando a recepción del SRI',
      reception_accepted: 'Recepción aceptada por el SRI',
      authorizing: 'Consultando autorización',
      authorization_pending: 'Autorización pendiente',
      completed: 'Proceso completado',
      reception_rejected: 'Devuelta en recepción',
      authorization_rejected: 'Autorización rechazada',
      failed: 'Proceso interrumpido',
    };

    const stage = this.normalizeStatus(invoice.sri_process?.stage);
    return labels[stage] ?? (stage || 'Sin proceso iniciado');
  }

  getSriStatusDescription(invoice: InvoiceModel): string {
    const descriptions: Record<string, string> = {
      draft: 'La factura está guardada, pero todavía no se ha enviado al SRI.',
      issued:
        'La factura fue emitida y está lista para continuar con el procesamiento electrónico.',
      queued: 'La solicitud está en cola. El worker debe estar activo para continuar.',
      processing: 'El sistema está generando, firmando o transmitiendo el comprobante.',
      received: 'El SRI recibió el comprobante; falta consultar su autorización.',
      pending: 'El SRI recibió el comprobante y aún no devuelve una decisión final.',
      authorized: 'El SRI autorizó el comprobante. Ya puede generarse el RIDE.',
      rejected: 'El SRI devolvió o rechazó el comprobante. Revisa el motivo antes de reintentar.',
      error: 'El procesamiento se interrumpió antes de completar el envío.',
      failed: 'El worker agotó sus intentos. Corrige el motivo antes de reintentar.',
      cancelled: 'La factura está anulada y no puede enviarse nuevamente.',
    };

    return (
      descriptions[this.getSriState(invoice)] ?? 'Consulta el estado actualizado del comprobante.'
    );
  }

  canSendInvoiceToSri(invoice: InvoiceModel): boolean {
    return this.canIssueInvoice() && this.normalizeStatus(invoice.status) === 'draft';
  }

  canRetryInvoiceSri(invoice: InvoiceModel): boolean {
    if (!this.canIssueInvoice()) return false;

    return ['rejected', 'error', 'failed'].includes(this.getSriState(invoice));
  }

  canRefreshInvoiceSri(invoice: InvoiceModel): boolean {
    return this.normalizeStatus(invoice.status) !== 'draft';
  }

  isSriFailure(invoice: InvoiceModel): boolean {
    return ['rejected', 'error', 'failed'].includes(this.getSriState(invoice));
  }

  isSriAuthorized(invoice: InvoiceModel): boolean {
    return this.getSriState(invoice) === 'authorized';
  }

  getSriLastError(invoice: InvoiceModel): string | null {
    if (this.isSriAuthorized(invoice)) return null;
    const processError = invoice.sri_process?.last_error?.trim();
    if (processError) return processError;

    const messages: string[] = [];
    const visit = (value: unknown): void => {
      if (Array.isArray(value)) {
        value.forEach(visit);
        return;
      }
      if (!value || typeof value !== 'object') return;

      Object.entries(value).forEach(([key, entry]) => {
        if (
          typeof entry === 'string' &&
          ['mensaje', 'informacionAdicional', 'message'].includes(key) &&
          entry.trim()
        ) {
          messages.push(entry.trim());
          return;
        }
        visit(entry);
      });
    };

    visit(invoice.sri_response);
    const uniqueMessages = [...new Set(messages)];
    return uniqueMessages.length > 0 ? uniqueMessages.join(' — ') : null;
  }

  getLegalInvoiceNumber(invoice: InvoiceModel | null | undefined): string {
    return this.invoiceRidePdfService.getLegalInvoiceNumber(invoice);
  }

  canGeneratePdf(invoice: InvoiceModel | null | undefined): boolean {
    return this.invoiceRidePdfService.canGeneratePdf(invoice);
  }

  hasXml(invoice: InvoiceModel | null | undefined): boolean {
    return this.invoiceRidePdfService.hasXml(invoice);
  }

  openInvoiceView(invoice: InvoiceModel): void {
    this.openInvoiceState(invoice);
    this.setInvoiceUrl(invoice.id);
  }

  closeInvoiceView(): void {
    this.closeInvoiceState();
    this.setInvoiceUrl(null);
  }

  private openInvoiceState(invoice: InvoiceModel): void {
    if (this.selectedInvoice()?.id === invoice.id) return;
    this.sriPollSubscription?.unsubscribe();
    this.dialogTrigger =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.selectedInvoice.set(invoice);
    this.viewError.set(null);
    setTimeout(() => this.invoiceDialogClose?.nativeElement.focus());

    this.invoiceService
      .show(invoice.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (fullInvoice) => {
          if (this.selectedInvoice()?.id !== invoice.id) return;
          this.selectedInvoice.set(fullInvoice);
          this.startSriPolling(invoice.id);
        },
        error: () => this.startSriPolling(invoice.id),
      });
  }

  private closeInvoiceState(): void {
    this.sriPollSubscription?.unsubscribe();
    this.sriPollSubscription = undefined;
    this.selectedInvoice.set(null);
    this.viewError.set(null);
    setTimeout(() => this.dialogTrigger?.focus());
  }

  private startSriPolling(invoiceId: string): void {
    if (this.selectedInvoice()?.id !== invoiceId) return;
    this.sriPollSubscription?.unsubscribe();
    this.sriPollSubscription = timer(0, 5000).pipe(
      filter(() => {
        const invoice = this.selectedInvoice();
        return invoice?.id === invoiceId && this.canRefreshInvoiceSri(invoice) &&
          !this.isSriAuthorized(invoice) && !this.isRefreshingSri() && !this.isProcessingSri();
      }),
      exhaustMap(() => this.invoiceService.sriStatus(invoiceId, true).pipe(
        catchError(() => EMPTY),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((status) => this.applySriStatus(invoiceId, status));
  }

  private applySriStatus(invoiceId: string, status: InvoiceSriStatus): void {
    if (this.selectedInvoice()?.id !== invoiceId) return;
    if (this.normalizeStatus(status.status) === 'authorized' ||
        this.normalizeStatus(status.sri_status) === 'authorized') this.viewError.set(null);
    this.selectedInvoice.update((current) => current?.id === invoiceId ? {
      ...current,
      status: status.status,
      sri_status: status.sri_status,
      sri_process: status.sri_process,
      sri_response: status.sri_response ?? null,
    } : current);
  }

  private syncInvoiceFromUrl(modal: string | null, modalId: string | null): void {
    if (modal !== 'invoice' || !modalId) {
      if (this.selectedInvoice()) this.closeInvoiceState();
      return;
    }
    if (this.selectedInvoice()?.id === modalId) return;
    const invoice = this.invoices().find((row) => row.id === modalId);
    if (invoice) this.openInvoiceState(invoice);
  }

  private setInvoiceUrl(invoiceId: string | null): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        modal: invoiceId ? 'invoice' : null,
        modalId: invoiceId,
      },
      queryParamsHandling: 'merge',
    });
  }

  @HostListener('document:keydown', ['$event'])
  onDialogKeydown(event: KeyboardEvent): void {
    if (!this.selectedInvoice()) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeInvoiceView();
    }
  }

  sendSelectedInvoiceByEmail(): void {
    const invoice = this.selectedInvoice();
    if (!invoice || this.isSendingEmail() || !this.canEmailSelectedInvoice()) {
      return;
    }

    this.viewError.set(null);
    this.isSendingEmail.set(true);
    this.invoiceService
      .sendByEmail(invoice.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.isSendingEmail.set(false),
        error: () => {
          this.viewError.set('No se pudo enviar la factura por email.');
          this.isSendingEmail.set(false);
        },
      });
  }

  processSelectedInvoiceSri(): void {
    const invoice = this.selectedInvoice();
    if (
      !invoice ||
      this.isProcessingSri() ||
      (!this.canSendInvoiceToSri(invoice) && !this.canRetryInvoiceSri(invoice))
    ) {
      return;
    }

    const retrying = this.canRetryInvoiceSri(invoice);
    this.viewError.set(null);
    this.isProcessingSri.set(true);
    const request = retrying
      ? this.invoiceService.retrySri(invoice.id)
      : this.invoiceService.issue(invoice.id);

    request
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isProcessingSri.set(false)),
      )
      .subscribe({
        next: (updatedInvoice) => this.selectedInvoice.set(updatedInvoice),
        error: () =>
          this.viewError.set(
            retrying
              ? 'No se pudo reintentar el envío. Verifica el firmador y el worker antes de intentarlo otra vez.'
              : 'No se pudo enviar la factura al SRI. Revisa la configuración de emisión.',
          ),
      });
  }

  refreshSelectedInvoiceSri(): void {
    const invoice = this.selectedInvoice();
    if (!invoice || this.isRefreshingSri()) return;

    this.viewError.set(null);
    this.isRefreshingSri.set(true);
    this.invoiceService
      .sriStatus(invoice.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isRefreshingSri.set(false)),
      )
      .subscribe({
        next: (status) => this.applySriStatus(invoice.id, status),
        error: () => this.viewError.set('No se pudo consultar el estado actualizado del SRI.'),
      });
  }

  async openSelectedInvoicePdf(): Promise<void> {
    const invoice = this.selectedInvoice();
    if (!invoice || this.isGeneratingPdf()) {
      return;
    }

    if (!this.canGeneratePdf(invoice)) {
      this.viewError.set('El PDF RIDE solo se puede abrir cuando la factura está autorizada.');
      return;
    }

    this.viewError.set(null);
    this.isGeneratingPdf.set(true);

    try {
      await this.invoiceRidePdfService.open(invoice);
    } catch (error) {
      this.viewError.set(error instanceof Error ? error.message : 'No se pudo abrir la factura.');
    } finally {
      this.isGeneratingPdf.set(false);
    }
  }

  trackByInvoiceId(_index: number, invoice: InvoiceModel): string {
    return invoice.id;
  }

  private invoiceMatchesStatus(invoice: InvoiceModel, status: string): boolean {
    if (status === 'authorized') {
      return this.canGeneratePdf(invoice);
    }

    return (
      this.normalizeStatus(invoice.status) === status ||
      this.normalizeStatus(invoice.sri_status) === status
    );
  }

  private normalizeStatus(value: string | null | undefined): string {
    return String(value ?? '')
      .trim()
      .toLowerCase();
  }

  private getSriState(invoice: InvoiceModel): string {
    if (this.normalizeStatus(invoice.status) === 'authorized' ||
        this.normalizeStatus(invoice.sri_status) === 'authorized') return 'authorized';
    return this.normalizeStatus(
      invoice.sri_process?.state || invoice.sri_status || invoice.status || 'draft',
    );
  }
}
