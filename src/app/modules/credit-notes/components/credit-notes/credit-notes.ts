import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  EMPTY,
  Observable,
  catchError,
  combineLatest,
  exhaustMap,
  filter,
  finalize,
  timer,
} from 'rxjs';
import { Auth } from '../../../auth/service/auth';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { AlertService } from '../../../../shared/services/alert.service';
import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { CreditNoteService } from '../../credit-note.service';
import {
  CreditNote,
  CreditNoteKind,
  CreditNoteOptions,
  CreditNotePayload,
  CreditNotePreview,
  CreditNoteSource,
  CreditReceivable,
} from '../../credit-note.models';

@Component({
  selector: 'app-credit-notes',
  imports: [
    FormsModule,
    RouterLink,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    AppIcon,
    PaginateTableDirective,
  ],
  templateUrl: './credit-notes.html',
  styleUrl: './credit-notes.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreditNotes implements OnInit {
  private readonly api = inject(CreditNoteService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly auth = inject(Auth);
  private readonly alerts = inject(AlertService);
  readonly mode = signal<'list' | 'new' | 'detail'>('list');
  readonly notes = signal<CreditNote[]>([]);
  readonly note = signal<CreditNote | null>(null);
  readonly source = signal<CreditNoteSource | null>(null);
  readonly options = signal<CreditNoteOptions>({
    invoices: [],
    payment_methods: [],
    cash_sessions: [],
  });
  readonly preview = signal<CreditNotePreview | null>(null);
  readonly receivables = signal<CreditReceivable[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly filterText = signal('');
  readonly filterStatus = signal('');
  readonly originalFilter = signal('');
  readonly invoiceMissingFromOptions = computed(
    () =>
      !!this.source() &&
      !this.options().invoices.some((invoice) => invoice.id === this.source()?.invoice.id),
  );
  readonly canCreate = computed(() => this.auth.hasPermission(PERMISSIONS.DOCUMENTS_CREATE));
  readonly canIssue = computed(() => this.auth.hasPermission(PERMISSIONS.DOCUMENTS_ISSUE));
  readonly canDiscard = computed(() => this.auth.hasPermission(PERMISSIONS.DOCUMENTS_CANCEL));
  readonly canSend = computed(() => this.auth.hasPermission(PERMISSIONS.DOCUMENTS_SEND));
  readonly canSettle = computed(() => this.auth.hasPermission(PERMISSIONS.PAYMENTS_CREATE));
  readonly filteredNotes = computed(() =>
    this.notes().filter(
      (n) =>
        (!this.originalFilter() || n.original_document_id === this.originalFilter()) &&
        (!this.filterStatus() || n.status === this.filterStatus()) &&
        (n.number + ' ' + n.original_document.number + ' ' + n.partner?.name)
          .toLowerCase()
          .includes(this.filterText().toLowerCase()),
    ),
  );

  invoiceId = '';
  invoiceSearch = '';
  kind: CreditNoteKind = 'return';
  reason = '';
  restock = false;
  posRefundId = '';
  rows: Array<CreditNoteSource['items'][number] & { selected: boolean; value: string }> = [];
  refundAmount = '';
  refundMethodId = '';
  refundSessionId = '';
  refundReference = '';
  applyAmount = '';
  receivableId = '';
  private createKey = crypto.randomUUID();
  private refundKey = crypto.randomUUID();
  private applyKey = crypto.randomUUID();
  private issueKey = crypto.randomUUID();
  private saved = false;
  private saving = false;

  ngOnInit(): void {
    combineLatest([this.route.data, this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe(([data, params, query]) => {
        this.mode.set(data['mode'] ?? 'list');
        this.error.set('');
        if (this.mode() === 'list') {
          this.originalFilter.set(query.get('invoice') ?? '');
          this.perform(this.api.list(), (notes) => this.notes.set(notes));
        } else {
          this.loadOptions();
          if (this.mode() === 'new') {
            this.invoiceId = this.route.snapshot.queryParamMap.get('invoice') ?? '';
            if (this.invoiceId) this.loadSource();
          } else {
            const id = params.get('id');
            if (id) this.perform(this.api.show(id), (note) => this.setNote(note));
          }
        }
      });
    timer(4000, 5000)
      .pipe(
        filter(() => !!this.note() && !this.busy() && this.needsPolling(this.note()!)),
        exhaustMap(() => this.api.show(this.note()!.id).pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe((note) => this.setNote(note));
  }

  loadOptions(): void {
    this.api
      .options(this.invoiceSearch)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (options) => this.options.set(options),
        error: (error) => this.showError(error),
      });
  }

  loadSource(): void {
    this.source.set(null);
    this.changed();
    if (!this.invoiceId) return;
    const requestedId = this.invoiceId;
    this.perform(this.api.source(requestedId), (source) => {
      if (requestedId !== this.invoiceId) return;
      this.source.set(source);
      this.rows = source.items.map((item) => ({
        ...item,
        selected: false,
        value: item.available_quantity,
      }));
      this.posRefundId = '';
      const refundId = this.route.snapshot.queryParamMap.get('refund');
      if (refundId && source.pending_refunds.some((refund) => refund.id === refundId)) {
        this.posRefundId = refundId;
        this.refundChanged();
      }
    });
  }

  changed(): void {
    this.preview.set(null);
    this.createKey = crypto.randomUUID();
    this.error.set('');
  }

  kindChanged(): void {
    this.changed();
    if (this.kind === 'discount') this.restock = false;
    this.rows = this.rows.map((row) => ({
      ...row,
      selected: false,
      value: this.kind === 'discount' ? '' : row.available_quantity,
    }));
  }

  refundChanged(): void {
    this.changed();
    if (this.posRefundId) {
      this.kind = 'return';
      this.restock = false;
      this.reason =
        this.source()?.pending_refunds.find((r) => r.id === this.posRefundId)?.reason ??
        this.reason;
    }
  }

  review(): void {
    if (this.reason.trim().length < 5) {
      this.error.set('Escribe un motivo de al menos 5 caracteres.');
      return;
    }
    this.perform(this.api.preview(this.payload()), (preview) => this.preview.set(preview));
  }

  create(issueNow: boolean): void {
    if (!this.preview() || this.busy() || !this.canCreate() || (issueNow && !this.canIssue()))
      return;
    this.saving = true;
    this.perform(
      this.api.create({ ...this.payload(), issue_now: issueNow }, this.createKey),
      (note) => {
        this.saved = true;
        this.alerts.success(
          issueNow
            ? 'Nota en cola para envío al SRI.'
            : 'Borrador de nota de crédito guardado.',
        );
        void this.router.navigate(['/credit-notes', note.id]);
      },
      () => {
        this.saving = false;
      },
    );
  }

  issue(): void {
    const note = this.note();
    if (!note || !this.canIssue()) return;
    this.perform(this.api.mutate('/' + note.id + '/issue', {}, this.issueKey), (updated) => {
      this.issueKey = crypto.randomUUID();
      this.setNote(updated);
      this.alerts.success('Nota enviada a la cola de procesamiento del SRI.');
    });
  }

  discard(): void {
    const note = this.note();
    if (!note?.can_discard || !this.canDiscard()) return;
    this.perform(this.api.mutate('/' + note.id + '/discard', {}, crypto.randomUUID()), (updated) =>
      this.setNote(updated),
    );
  }

  settle(kind: 'apply' | 'refund'): void {
    const note = this.note();
    if (!note || !this.canSettle()) return;
    const data =
      kind === 'apply'
        ? { receivable_id: this.receivableId, amount: this.decimal(this.applyAmount) }
        : {
            payment_method_id: this.refundMethodId,
            amount: this.decimal(this.refundAmount),
            cash_session_id: this.refundSessionId || null,
            reference: this.refundReference || null,
          };
    this.perform(
      this.api.mutate(
        '/' + note.id + '/' + kind,
        data,
        kind === 'apply' ? this.applyKey : this.refundKey,
      ),
      (updated) => {
        this.setNote(updated);
        this.resetSettlementKeys();
        this.alerts.success(
          kind === 'apply' ? 'Crédito aplicado a la cuota.' : 'Reembolso registrado.',
        );
      },
    );
  }

  resetSettlementKeys(): void {
    this.refundKey = crypto.randomUUID();
    this.applyKey = crypto.randomUUID();
  }

  sendEmail(): void {
    if (this.note())
      this.perform(this.api.sendEmail(this.note()!.id), () =>
        this.alerts.success('Correo agregado a la cola de envío.'),
      );
  }

  download(kind: 'ride' | 'xml'): void {
    const note = this.note();
    if (!note) return;
    this.perform(this.api.download(note.id, kind), (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download =
        (kind === 'ride' ? 'RIDE-NC-' : 'NC-') + note.number + (kind === 'ride' ? '.pdf' : '.xml');
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  refundUsesCash(): boolean {
    return (
      this.options().payment_methods.find((m) => m.id === this.refundMethodId)?.affects_cash ??
      false
    );
  }
  needsPolling(note: CreditNote): boolean {
    return (
      note.status === 'issued' &&
      note.sri_process?.state !== 'failed' &&
      !['error', 'rejected'].includes(note.sri_status ?? '')
    );
  }
  statusLabel(note: CreditNote): string {
    if (note.sri_process?.state === 'failed' && note.status === 'issued')
      return 'Error de procesamiento';
    if (this.needsPolling(note)) return 'Procesando en el SRI';
    return (
      (
        {
          draft: 'Borrador',
          authorized: 'Autorizada',
          rejected: 'Rechazada',
          cancelled: 'Descartada',
        } as Record<string, string>
      )[note.status] ?? 'Error de procesamiento'
    );
  }
  kindLabel(kind: string): string {
    return (
      (
        { return: 'Devolución', discount: 'Descuento', cancellation: 'Anulación total' } as Record<
          string,
          string
        >
      )[kind] ?? kind
    );
  }
  hasPendingChanges(): boolean {
    return (
      this.mode() === 'new' &&
      !this.saved &&
      !this.saving &&
      (this.reason.trim().length > 0 || this.rows.some((r) => r.selected))
    );
  }
  confirmDiscardChanges(): boolean {
    return window.confirm('Hay una nota sin guardar. ¿Deseas salir y descartar los cambios?');
  }
  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasPendingChanges()) event.preventDefault();
  }
  private payload(): CreditNotePayload {
    return {
      original_document_id: this.invoiceId,
      kind: this.kind,
      reason: this.reason.trim(),
      restock: this.restock,
      pos_refund_id: this.posRefundId || null,
      items:
        this.posRefundId || this.kind === 'cancellation'
          ? []
          : this.rows
              .filter((r) => r.selected)
              .map((row) =>
                this.kind === 'discount'
                  ? { document_item_id: row.document_item_id, base_amount: this.decimal(row.value) }
                  : { document_item_id: row.document_item_id, quantity: this.decimal(row.value) },
              ),
    };
  }
  private decimal(value: string): string {
    return String(value).trim().replace(',', '.');
  }
  private setNote(note: CreditNote): void {
    const shouldRefresh =
      note.status === 'authorized' &&
      (this.note()?.id !== note.id ||
        this.note()?.status !== 'authorized' ||
        this.note()?.available_credit !== note.available_credit);
    this.note.set(note);
    if (shouldRefresh && this.canSettle()) {
      this.api
        .receivables(note.id)
        .pipe(takeUntilDestroyed(this.destroy))
        .subscribe({
          next: (rows) => this.receivables.set(rows),
          error: (error) => this.showError(error),
        });
    }
  }
  private perform<T>(
    request: Observable<T>,
    next: (value: T) => void,
    complete?: () => void,
  ): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    request
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => {
          this.busy.set(false);
          complete?.();
        }),
      )
      .subscribe({
        next,
        error: (error) => this.showError(error),
      });
  }
  private showError(error: unknown): void {
    const body = (
      error as {
        error?: {
          message?: string;
          errors?: Record<string, string[]>;
          error?: Record<string, string[]>;
        };
      }
    )?.error;
    const fields = body?.errors ?? body?.error;
    this.error.set(
      (fields && typeof fields === 'object' ? Object.values(fields).flat().join(' ') : '') ||
        body?.message ||
        'No se pudo completar la operación. Intenta nuevamente.',
    );
  }
}
