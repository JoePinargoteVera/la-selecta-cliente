import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { CommonModule } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  HostListener,
  inject,
  Injector,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  applyEach,
  FormField,
  form,
  min,
  required,
  submit,
  validate,
} from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { Auth } from '../../../auth/service/auth';
import {
  Payment,
  PaymentMethod,
  Receivable,
  ReceivableStatus,
} from '../../models/receivable.models';
import { ReceivableService } from '../../services/receivable';
import { FocusTrapDirective } from '../../../../shared/directives/focus-trap.directive';
import { HasPendingChanges } from '../../../../shared/guards/pending-changes.guard';

interface PaymentGroup {
  batchId: string;
  payments: Payment[];
  total: number;
  partner: string;
  paymentDate?: string;
  documentNumbers: string[];
}

@Component({
  selector: 'app-receivables',
  imports: [AppIcon, PaginateTableDirective, CommonModule, FormField, FocusTrapDirective, RouterLink],
  templateUrl: './receivables.html',
  styleUrl: './receivables.css',
})
export class Receivables implements OnInit, HasPendingChanges {
  private readonly service = inject(ReceivableService);
  private readonly auth = inject(Auth);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private paymentBaseline = '';

  readonly report = this.service.report;
  readonly payments = this.service.payments;
  readonly paymentGroups = computed<PaymentGroup[]>(() => {
    const groups = new Map<string, Payment[]>();
    for (const payment of this.payments()) {
      const key = payment.batch_id || payment.id;
      groups.set(key, [...(groups.get(key) ?? []), payment]);
    }
    return [...groups.entries()].map(([batchId, payments]) => ({
      batchId,
      payments,
      total: payments.reduce(
        (sum, payment) =>
          sum + (payment.entry_type === 'reversal' ? -payment.amount : payment.amount),
        0,
      ),
      partner: payments[0]?.partner?.name || 'Cliente',
      paymentDate: payments[0]?.payment_date,
      documentNumbers: [
        ...new Set(
          payments.flatMap((payment) =>
            [
              payment.document?.number,
              ...payment.allocations.map((allocation) => allocation.document_number),
            ].filter((number): number is string => Boolean(number)),
          ),
        ),
      ],
    }));
  });
  readonly isLoading = this.service.isLoading;
  readonly error = this.service.error;
  readonly composerOpen = signal(false);
  readonly selectedPaymentGroup = signal<PaymentGroup | null>(null);
  readonly canCollect = computed(() => this.auth.hasPermission(PERMISSIONS.PAYMENTS_CREATE));
  readonly canReverse = computed(() => this.auth.hasPermission(PERMISSIONS.PAYMENTS_REVERSE));

  readonly paymentModel = signal({
    partner_id: '',
    payment_date: this.today(),
    notes: '',
    allow_unapplied: false,
    payments: [{ method: 'transfer' as PaymentMethod, amount: 0, reference: '' }],
    allocations: [{ receivable_id: '', amount: 0 }],
  });
  readonly paymentForm = form(
    this.paymentModel,
    (schema) => {
      required(schema.partner_id, { message: 'Selecciona un cliente.' });
      required(schema.payment_date, { message: 'Indica la fecha del cobro.' });
      applyEach(schema.payments, (payment) => {
        required(payment.method);
        min(payment.amount, 0.01, { message: 'El importe debe ser mayor que cero.' });
      });
      applyEach(schema.allocations, (allocation) => {
        required(allocation.receivable_id, { message: 'Selecciona una cuota.' });
        min(allocation.amount, 0.01, { message: 'El importe debe ser mayor que cero.' });
      });
      validate(schema.allocations, ({ value, valueOf }) =>
        value().length === 0 && !valueOf(schema.allow_unapplied)
          ? { kind: 'allocationRequired', message: 'Aplica el cobro o márcalo como anticipo.' }
          : undefined,
      );
    },
    { injector: this.injector },
  );

  readonly creditModel = signal({ payment_id: '', receivable_id: '', amount: 0 });
  readonly creditForm = form(
    this.creditModel,
    (schema) => {
      required(schema.payment_id);
      required(schema.receivable_id);
      min(schema.amount, 0.01);
    },
    { injector: this.injector },
  );

  readonly reversalModel = signal({ payment_id: '', reason: '' });
  readonly reversalForm = form(
    this.reversalModel,
    (schema) => {
      required(schema.payment_id);
      required(schema.reason, { message: 'Describe el motivo del reverso.' });
    },
    { injector: this.injector },
  );

  readonly partners = computed(() => {
    return (this.report()?.customers ?? []).map((customer) => ({
      id: customer.id,
      name: customer.identification
        ? `${customer.name} · ${customer.identification}`
        : customer.name,
    }));
  });
  readonly availableReceivables = computed(() => {
    const partnerId = this.paymentModel().partner_id;
    return (this.report()?.receivables ?? []).filter(
      (row) => row.partner_id === partnerId && row.balance > 0,
    );
  });
  readonly selectedCredit = computed(() =>
    (this.report()?.credits ?? []).find(
      (credit) => credit.payment_id === this.creditModel().payment_id,
    ),
  );
  readonly creditReceivables = computed(() => {
    const partnerId = this.selectedCredit()?.partner_id;
    return (this.report()?.receivables ?? []).filter(
      (row) => row.partner_id === partnerId && row.balance > 0,
    );
  });
  readonly paymentTotal = computed(() =>
    this.paymentModel().payments.reduce((total, payment) => total + Number(payment.amount || 0), 0),
  );
  readonly allocationTotal = computed(() =>
    this.paymentModel().allocations.reduce(
      (total, allocation) => total + Number(allocation.amount || 0),
      0,
    ),
  );

  ngOnInit(): void {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => this.syncComposerFromUrl(params.get('modal')));
    this.reload();
  }

  reload(): void {
    forkJoin({ report: this.service.loadReport(), payments: this.service.listPayments() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  openComposer(): void {
    if (!this.canCollect()) return;
    this.openComposerState();
    this.setComposerUrl(true);
  }

  openPaymentDetail(group: PaymentGroup): void {
    this.selectedPaymentGroup.set(group);
  }

  closePaymentDetail(): void {
    this.selectedPaymentGroup.set(null);
    this.cancelReversal();
  }

  closeComposer(force = false): void {
    if (!force && this.hasComposerPendingChanges() && !this.confirmDiscardChanges()) return;
    this.closeComposerState();
    this.setComposerUrl(false);
  }

  hasPendingChanges(): boolean {
    return this.hasComposerPendingChanges();
  }

  confirmDiscardChanges(): boolean {
    return window.confirm('Tienes cambios sin guardar. ¿Deseas descartarlos y salir?');
  }

  @HostListener('window:beforeunload', ['$event'])
  protectPendingChanges(event: BeforeUnloadEvent): void {
    if (!this.hasPendingChanges()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  private openComposerState(): void {
    if (this.composerOpen()) return;
    this.paymentBaseline = JSON.stringify(this.paymentModel());
    this.composerOpen.set(true);
  }

  private closeComposerState(): void {
    this.composerOpen.set(false);
    this.resetPaymentModel();
    this.paymentBaseline = '';
  }

  private hasComposerPendingChanges(): boolean {
    return this.composerOpen() && JSON.stringify(this.paymentModel()) !== this.paymentBaseline;
  }

  private syncComposerFromUrl(modal: string | null): void {
    if (modal === 'collection') {
      if (this.canCollect()) this.openComposerState();
      return;
    }
    if (!this.composerOpen()) return;
    if (this.hasComposerPendingChanges() && !this.confirmDiscardChanges()) {
      this.setComposerUrl(true, true);
      return;
    }
    this.closeComposerState();
  }

  private setComposerUrl(open: boolean, replaceUrl = false): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { modal: open ? 'collection' : null },
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }

  onPartnerChange(): void {
    this.paymentModel.update((model) => ({
      ...model,
      allocations: [{ receivable_id: '', amount: 0 }],
    }));
  }

  addTender(): void {
    this.paymentModel.update((model) => ({
      ...model,
      payments: [...model.payments, { method: 'cash', amount: 0, reference: '' }],
    }));
  }

  removeTender(index: number): void {
    this.paymentModel.update((model) => ({
      ...model,
      payments: model.payments.filter((_, current) => current !== index),
    }));
  }

  addAllocation(): void {
    this.paymentModel.update((model) => ({
      ...model,
      allocations: [...model.allocations, { receivable_id: '', amount: 0 }],
    }));
  }

  removeAllocation(index: number): void {
    this.paymentModel.update((model) => ({
      ...model,
      allocations: model.allocations.filter((_, current) => current !== index),
    }));
  }

  fillAllocation(index: number): void {
    this.paymentModel.update((model) => {
      const allocations = model.allocations.map((allocation, current) => {
        if (current !== index) return allocation;
        const receivable = this.availableReceivables().find(
          (row) => row.id === allocation.receivable_id,
        );
        return { ...allocation, amount: receivable?.balance ?? 0 };
      });
      return { ...model, allocations };
    });
  }

  submitCollection(): void {
    submit(this.paymentForm, async () => {
      const model = this.paymentModel();
      await firstValueFrom(
        this.service.collect(
          {
            partner_id: model.partner_id,
            currency: 'USD',
            payment_date: model.payment_date,
            notes: model.notes || undefined,
            allow_unapplied: model.allow_unapplied,
            payments: model.payments.map((payment) => ({
              ...payment,
              reference: payment.reference || undefined,
            })),
            allocations: model.allocations,
          },
          crypto.randomUUID(),
        ),
      );
      this.closeComposer(true);
      await firstValueFrom(this.service.loadReport());
    });
  }

  onCreditChange(): void {
    this.creditModel.update((model) => ({ ...model, receivable_id: '', amount: 0 }));
  }

  fillCreditAmount(): void {
    const model = this.creditModel();
    const credit = this.selectedCredit();
    const receivable = this.creditReceivables().find((row) => row.id === model.receivable_id);
    this.creditModel.update((current) => ({
      ...current,
      amount: Math.min(credit?.available_amount ?? 0, receivable?.balance ?? 0),
    }));
  }

  submitCredit(): void {
    submit(this.creditForm, async () => {
      const model = this.creditModel();
      await firstValueFrom(
        this.service.allocate(
          model.payment_id,
          model.receivable_id,
          model.amount,
          crypto.randomUUID(),
        ),
      );
      this.creditModel.set({ payment_id: '', receivable_id: '', amount: 0 });
      await firstValueFrom(this.service.loadReport());
      await firstValueFrom(this.service.listPayments());
    });
  }

  startReversal(payment: Payment): void {
    this.reversalModel.set({ payment_id: payment.id, reason: '' });
  }

  cancelReversal(): void {
    this.reversalModel.set({ payment_id: '', reason: '' });
  }

  submitReversal(): void {
    submit(this.reversalForm, async () => {
      const model = this.reversalModel();
      await firstValueFrom(
        this.service.reverse(model.payment_id, model.reason, crypto.randomUUID()),
      );
      this.cancelReversal();
      await firstValueFrom(this.service.loadReport());
      await firstValueFrom(this.service.listPayments());
    });
  }

  statusLabel(status: ReceivableStatus): string {
    return {
      open: 'Pendiente',
      partial: 'Parcial',
      paid: 'Pagada',
      overdue: 'Vencida',
      cancelled: 'Anulada',
    }[status];
  }

  methodLabel(method: PaymentMethod): string {
    return {
      cash: 'Efectivo',
      transfer: 'Transferencia',
      card: 'Tarjeta',
      check: 'Cheque',
      other: 'Otro',
    }[method];
  }

  private resetPaymentModel(): void {
    this.paymentModel.set({
      partner_id: '',
      payment_date: this.today(),
      notes: '',
      allow_unapplied: false,
      payments: [{ method: 'transfer', amount: 0, reference: '' }],
      allocations: [{ receivable_id: '', amount: 0 }],
    });
  }

  private today(): string {
    const date = new Date();
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  }
}
