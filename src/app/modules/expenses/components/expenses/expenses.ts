import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, ElementRef, HostListener, inject, OnInit, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { concatMap, finalize, forkJoin, from, Subscription, toArray } from 'rxjs';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { AlertService } from '../../../../shared/services/alert.service';
import { FocusTrapDirective } from '../../../../shared/directives/focus-trap.directive';
import { HasPendingChanges } from '../../../../shared/guards/pending-changes.guard';
import { Auth } from '../../../auth/service/auth';
import { CustomerService } from '../../../customers/services/customer';
import { Expense, ExpenseFilters, ExpensePayload, ExpenseStatus } from '../../models/expense.models';
import { ExpenseService } from '../../services/expense';

import { AutoFilterDirective } from '../../../../shared/directives/auto-filter.directive';

@Component({
  selector: 'app-expenses',
  imports: [AppIcon, PaginateTableDirective, AutoFilterDirective, ReactiveFormsModule, CurrencyPipe, DatePipe, FocusTrapDirective],
  templateUrl: './expenses.html',
  styleUrl: './expenses.css',
})
export class Expenses implements OnInit, HasPendingChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly expenseService = inject(ExpenseService);
  private readonly customerService = inject(CustomerService);
  private readonly auth = inject(Auth);
  private readonly alerts = inject(AlertService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly expenses = this.expenseService.expenses;
  readonly categories = this.expenseService.categories;
  readonly costCenters = this.expenseService.costCenters;
  readonly recurrences = this.expenseService.recurrences;
  readonly totals = this.expenseService.summary;
  readonly totalRows = this.expenseService.totalRows;
  readonly pagination = this.expenseService.pagination;
  readonly expensePage = signal(1);
  readonly isLoading = this.expenseService.isLoading;
  readonly error = this.expenseService.error;
  readonly suppliers = computed(() => this.customerService.partners().filter((partner) => partner.type === 'supplier'));
  readonly editorOpen = signal(false);
  readonly selectedExpense = signal<Expense | null>(null);
  readonly selectedFiles = signal<File[]>([]);
  readonly savingAttachments = signal(false);
  readonly reversalTarget = signal<string | null>(null);
  readonly editorTitle = viewChild<ElementRef<HTMLElement>>('editorTitle');
  readonly canCreate = computed(() => this.auth.hasPermission(PERMISSIONS.EXPENSES_CREATE));
  readonly canPay = computed(() => this.auth.hasPermission(PERMISSIONS.EXPENSES_PAY));
  readonly canCancel = computed(() => this.auth.hasPermission(PERMISSIONS.EXPENSES_CANCEL));
  readonly canAttach = computed(() => this.auth.hasPermission(PERMISSIONS.EXPENSES_ATTACH));
  readonly activeRecurrences = computed(() => this.recurrences().filter((row) => row.active));
  private createKey: string | null = null;
  private queryRequest?: Subscription;
  private createFingerprint: string | null = null;
  private editorTrigger: HTMLElement | null = null;

  readonly filterForm = this.fb.group({ search: '', status: '', category_id: '', partner_id: '', date_from: '', date_to: '' });
  readonly expenseForm = this.fb.group({
    description: ['', [Validators.required, Validators.maxLength(255)]],
    expense_category_id: ['', Validators.required],
    partner_id: '',
    cost_center_id: '',
    reference_number: '',
    expense_date: [this.today(), Validators.required],
    due_date: '',
    subtotal: ['0.00', [Validators.required, Validators.min(0)]],
    tax_total: ['0.00', [Validators.required, Validators.min(0)]],
    notes: '',
    recurring: false,
    recurrence_frequency: 'monthly',
    recurrence_interval: [1, [Validators.min(1), Validators.max(52)]],
    recurrence_due_days: [0, [Validators.min(0), Validators.max(365)]],
    recurrence_next_run_date: '',
    recurrence_ends_at: '',
  });
  readonly paymentForm = this.fb.group({
    amount: ['', [Validators.required, Validators.min(0.01)]],
    paid_at: [this.today(), Validators.required],
    method: ['transfer', Validators.required],
    reference: '',
  });
  readonly cancellationForm = this.fb.group({ reason: ['', [Validators.required, Validators.minLength(5)]] });
  readonly reversalForm = this.fb.group({ reason: ['', [Validators.required, Validators.minLength(5)]] });
  readonly categoryForm = this.fb.group({ name: ['', [Validators.required, Validators.maxLength(120)]] });
  readonly costCenterForm = this.fb.group({
    code: ['', [Validators.required, Validators.maxLength(32)]],
    name: ['', [Validators.required, Validators.maxLength(120)]],
  });

  ngOnInit(): void {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => this.syncEditorFromUrl(params.get('modal')));
    this.loadAll();
  }

  loadAll(): void {
    this.queryRequest?.unsubscribe();
    const filters = this.currentFilters();
    this.queryRequest = forkJoin({
      expenses: this.expenseService.list(filters),
      summary: this.expenseService.loadSummary(filters),
      categories: this.expenseService.loadCategories(),
      costCenters: this.expenseService.loadCostCenters(),
      partners: this.customerService.list({ type: 'supplier' }),
      recurrences: this.expenseService.loadRecurrences(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  applyFilters(): void {
    this.expensePage.set(1);
    this.queryRequest?.unsubscribe();
    const filters = this.currentFilters();
    this.queryRequest = forkJoin({ expenses: this.expenseService.list(filters), summary: this.expenseService.loadSummary(filters) })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => undefined });
  }

  loadExpensePage(page: number): void {
    this.expensePage.set(page);
    this.queryRequest?.unsubscribe();
    this.queryRequest = this.expenseService.list(this.currentFilters())
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => undefined });
  }

  clearFilters(): void {
    this.filterForm.reset({ search: '', status: '', category_id: '', partner_id: '', date_from: '', date_to: '' });
    this.applyFilters();
  }

  openEditor(): void {
    this.openEditorState();
    this.setEditorUrl(true);
  }

  closeEditor(force = false): void {
    if (!force && this.hasEditorPendingChanges() && !this.confirmDiscardChanges()) return;
    this.closeEditorState();
    this.setEditorUrl(false);
  }

  hasPendingChanges(): boolean {
    const detailHasChanges = Boolean(this.selectedExpense()) && (
      this.paymentForm.dirty ||
      this.cancellationForm.dirty ||
      this.reversalForm.dirty
    );
    return this.hasEditorPendingChanges() || detailHasChanges;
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

  private openEditorState(): void {
    if (this.editorOpen()) return;
    this.editorTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.selectedExpense.set(null);
    this.editorOpen.set(true);
    setTimeout(() => this.editorTitle()?.nativeElement.focus());
  }

  private closeEditorState(): void {
    this.editorOpen.set(false);
    this.expenseForm.reset({
      description: '', expense_category_id: '', partner_id: '', cost_center_id: '', reference_number: '',
      expense_date: this.today(), due_date: '', subtotal: '0.00', tax_total: '0.00', notes: '', recurring: false,
      recurrence_frequency: 'monthly', recurrence_interval: 1, recurrence_due_days: 0,
      recurrence_next_run_date: '', recurrence_ends_at: '',
    });
    this.selectedFiles.set([]);
    this.createKey = null;
    this.createFingerprint = null;
    const trigger = this.editorTrigger;
    this.editorTrigger = null;
    setTimeout(() => trigger?.focus());
  }

  private hasEditorPendingChanges(): boolean {
    return this.editorOpen() && (
      this.expenseForm.dirty ||
      this.categoryForm.dirty ||
      this.costCenterForm.dirty ||
      this.selectedFiles().length > 0
    );
  }

  private syncEditorFromUrl(modal: string | null): void {
    if (modal === 'expense') {
      if (this.canCreate()) this.openEditorState();
      return;
    }
    if (!this.editorOpen()) return;
    if (this.hasEditorPendingChanges() && !this.confirmDiscardChanges()) {
      this.setEditorUrl(true, true);
      return;
    }
    this.closeEditorState();
  }

  private setEditorUrl(open: boolean, replaceUrl = false): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { modal: open ? 'expense' : null },
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }

  selectExpense(expense: Expense): void {
    this.selectedExpense.set(expense);
    this.editorOpen.set(false);
    this.paymentForm.patchValue({ amount: expense.balance.toFixed(2), paid_at: this.today(), method: 'transfer', reference: '' });
    this.cancellationForm.reset({ reason: '' });
    this.reversalForm.reset({ reason: '' });
    this.reversalTarget.set(null);
  }

  submitExpense(): void {
    if (this.expenseForm.invalid) {
      this.expenseForm.markAllAsTouched();
      return;
    }
    const value = this.expenseForm.getRawValue();
    const payload: ExpensePayload = {
      expense_category_id: value.expense_category_id,
      partner_id: value.partner_id || null,
      cost_center_id: value.cost_center_id || null,
      reference_number: value.reference_number || null,
      description: value.description,
      expense_date: value.expense_date,
      due_date: value.due_date || null,
      currency: 'USD', subtotal: value.subtotal, tax_total: value.tax_total, notes: value.notes || null,
      recurrence: value.recurring ? {
        enabled: true,
        frequency: value.recurrence_frequency as 'weekly' | 'monthly' | 'yearly',
        interval: value.recurrence_interval,
        due_days: value.recurrence_due_days,
        next_run_date: value.recurrence_next_run_date || value.expense_date,
        ends_at: value.recurrence_ends_at || null,
      } : undefined,
    };
    const fingerprint = JSON.stringify(payload);
    if (this.createFingerprint !== fingerprint) {
      this.createFingerprint = fingerprint;
      this.createKey = crypto.randomUUID();
    }
    this.expenseService.create(payload, this.createKey ?? crypto.randomUUID())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((expense) => this.finishCreate(expense));
  }

  applyPayment(): void {
    const expense = this.selectedExpense();
    if (!expense || this.paymentForm.invalid) { this.paymentForm.markAllAsTouched(); return; }
    this.expenseService.pay(expense.id, this.paymentForm.getRawValue(), crypto.randomUUID())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated) => {
        this.selectedExpense.set(updated);
        this.paymentForm.patchValue({ amount: updated.balance.toFixed(2) });
        this.reloadFilteredView();
      });
  }

  beginReverse(paymentId: string): void {
    this.reversalTarget.set(paymentId);
    this.reversalForm.reset({ reason: '' });
  }

  reversePayment(): void {
    const expense = this.selectedExpense();
    const paymentId = this.reversalTarget();
    if (!expense || !paymentId || this.reversalForm.invalid) {
      this.reversalForm.markAllAsTouched();
      return;
    }
    this.expenseService.reversePayment(expense.id, paymentId, this.reversalForm.getRawValue().reason)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated) => {
        this.selectedExpense.set(updated);
        this.reversalTarget.set(null);
        this.reversalForm.reset({ reason: '' });
        this.reloadFilteredView();
      });
  }

  cancelSelected(): void {
    const expense = this.selectedExpense();
    if (!expense || this.cancellationForm.invalid) { this.cancellationForm.markAllAsTouched(); return; }
    this.expenseService.cancel(expense.id, this.cancellationForm.getRawValue().reason)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated) => { this.selectedExpense.set(updated); this.reloadFilteredView(); });
  }

  createCategory(): void {
    if (this.categoryForm.invalid) return;
    this.expenseService.createCategory(this.categoryForm.getRawValue().name)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((category) => { this.expenseForm.patchValue({ expense_category_id: category.id }); this.categoryForm.reset({ name: '' }); });
  }

  createCostCenter(): void {
    if (this.costCenterForm.invalid) return;
    const value = this.costCenterForm.getRawValue();
    this.expenseService.createCostCenter(value.code, value.name)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((center) => { this.expenseForm.patchValue({ cost_center_id: center.id }); this.costCenterForm.reset({ code: '', name: '' }); });
  }

  cancelRecurrence(id: string): void {
    this.expenseService.cancelRecurrence(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  handleFiles(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedFiles.set(this.canAttach() ? Array.from(input.files ?? []) : []);
  }

  downloadAttachment(expense: Expense, attachmentId: string, fileName: string): void {
    this.expenseService.downloadAttachment(expense.id, attachmentId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((blob) => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url; anchor.download = fileName; anchor.click();
        URL.revokeObjectURL(url);
      });
  }

  statusLabel(status: ExpenseStatus): string {
    return ({ pending: 'Pendiente', partial: 'Pago parcial', paid: 'Pagado', overdue: 'Vencido', cancelled: 'Anulado' })[status];
  }

  private finishCreate(expense: Expense): void {
    const files = this.canAttach() ? this.selectedFiles() : [];
    if (files.length === 0) { this.closeEditor(true); this.loadAll(); return; }
    this.savingAttachments.set(true);
    from(files).pipe(
      concatMap((file) => this.expenseService.uploadAttachment(expense.id, file)),
      toArray(),
      finalize(() => this.savingAttachments.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => { this.closeEditor(true); this.loadAll(); },
      error: () => this.alerts.warning('El gasto se guardó, pero uno o más adjuntos no pudieron cargarse.'),
    });
  }

  private today(): string {
    const date = new Date();
    const offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10);
  }

  private currentFilters(): ExpenseFilters {
    const filters = this.filterForm.getRawValue();
    return { ...filters, status: filters.status as ExpenseStatus | '', per_page: 10, page: this.expensePage() };
  }

  private reloadFilteredView(): void {
    const filters = this.currentFilters();
    forkJoin({ expenses: this.expenseService.list(filters), summary: this.expenseService.loadSummary(filters) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ expenses }) => {
        const selected = this.selectedExpense();
        if (selected && !expenses.some((expense) => expense.id === selected.id)) {
          this.selectedExpense.set(null);
        }
      });
  }
}
