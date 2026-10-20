import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { CommonModule, DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { FocusTrapDirective } from '../../../../shared/directives/focus-trap.directive';
import { AuditLog } from '../../models/audit-log.models';
import { AuditLogService } from '../../services/audit-log.service';

@Component({
  selector: 'app-audit-logs',
  imports: [AppIcon, PaginateTableDirective, CommonModule, DatePipe, FormsModule, FocusTrapDirective],
  templateUrl: './audit-logs.html',
  styleUrl: './audit-logs.css',
})
export class AuditLogs implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly auditLogService = inject(AuditLogService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly logs = this.auditLogService.logs;
  readonly isLoading = this.auditLogService.isLoading;
  readonly error = this.auditLogService.error;
  readonly query = signal('');
  readonly actionFilter = signal('');
  readonly tableFilter = signal('');
  readonly selectedLog = signal<AuditLog | null>(null);
  readonly actionOptions = computed(() => this.uniqueValues(this.logs().map((log) => log.action)));
  readonly tableOptions = computed(() =>
    this.uniqueValues(this.logs().map((log) => log.table_name)),
  );
  readonly filteredLogs = computed(() => {
    const query = this.query().trim().toLocaleLowerCase('es');
    return this.logs().filter((log) => {
      const matchesAction = !this.actionFilter() || log.action === this.actionFilter();
      const matchesTable = !this.tableFilter() || log.table_name === this.tableFilter();
      const searchable = [
        log.action,
        log.table_name,
        log.record_id,
        log.user_id,
        log.user?.name,
        log.user?.email,
        this.serializePayload(log.old_data),
        this.serializePayload(log.new_data),
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('es');
      return matchesAction && matchesTable && (!query || searchable.includes(query));
    });
  });
  readonly totalLogs = computed(() => this.logs().length);
  readonly visibleLogs = computed(() => this.filteredLogs().length);

  ngOnInit(): void {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => this.syncDetailFromUrl(params.get('modal'), params.get('modalId')));
    this.loadLogs();
  }

  loadLogs(): void {
    this.auditLogService
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() =>
        this.syncDetailFromUrl(
          this.route.snapshot.queryParamMap.get('modal'),
          this.route.snapshot.queryParamMap.get('modalId'),
        ),
      );
  }

  trackByLogId(_index: number, log: AuditLog): string {
    return log.id;
  }

  responsibleName(log: AuditLog): string {
    return log.user?.name || (log.user_id ? 'Usuario no disponible' : 'Sistema');
  }

  payloadEntries(
    value: AuditLog['old_data'] | AuditLog['new_data'],
  ): Array<{ label: string; value: string }> {
    if (!value) return [];
    return this.flattenPayload(this.redactSensitiveData(value));
  }

  clearFilters(): void {
    this.query.set('');
    this.actionFilter.set('');
    this.tableFilter.set('');
  }

  openDetail(log: AuditLog): void {
    this.selectedLog.set(log);
    this.setDetailUrl(log.id);
  }

  closeDetail(): void {
    this.selectedLog.set(null);
    this.setDetailUrl(null);
  }

  private syncDetailFromUrl(modal: string | null, modalId: string | null): void {
    if (modal !== 'audit-log' || !modalId) {
      this.selectedLog.set(null);
      return;
    }
    if (this.selectedLog()?.id === modalId) return;
    const log = this.logs().find((row) => row.id === modalId);
    if (log) this.selectedLog.set(log);
  }

  private setDetailUrl(logId: string | null): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        modal: logId ? 'audit-log' : null,
        modalId: logId,
      },
      queryParamsHandling: 'merge',
    });
  }

  private uniqueValues(values: Array<string | null | undefined>): string[] {
    return Array.from(new Set(values.filter((value): value is string => Boolean(value)))).sort(
      (a, b) => a.localeCompare(b, 'es'),
    );
  }

  private serializePayload(value: AuditLog['old_data'] | AuditLog['new_data']): string {
    if (!value) {
      return 'Sin datos';
    }

    try {
      return JSON.stringify(this.redactSensitiveData(value));
    } catch {
      return 'Datos no disponibles';
    }
  }

  private redactSensitiveData(value: unknown): unknown {
    if (Array.isArray(value)) {
      return value.map((item) => this.redactSensitiveData(item));
    }

    if (!value || typeof value !== 'object') {
      return value;
    }

    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        /password|token|secret|authorization/i.test(key)
          ? '[dato protegido]'
          : this.redactSensitiveData(item),
      ]),
    );
  }

  private flattenPayload(value: unknown, path = ''): Array<{ label: string; value: string }> {
    if (Array.isArray(value)) {
      if (value.length === 0) return [{ label: this.fieldLabel(path), value: 'Lista vacía' }];
      return value.flatMap((item, index) => this.flattenPayload(item, `${path}[${index + 1}]`));
    }
    if (value && typeof value === 'object') {
      const entries = Object.entries(value as Record<string, unknown>);
      if (entries.length === 0) return [{ label: this.fieldLabel(path), value: 'Sin datos' }];
      return entries.flatMap(([key, item]) =>
        this.flattenPayload(item, path ? `${path}.${key}` : key),
      );
    }
    return [{ label: this.fieldLabel(path), value: this.readableValue(value) }];
  }

  private fieldLabel(path: string): string {
    const labels: Record<string, string> = {
      id: 'Identificador',
      company_id: 'Empresa',
      partner_id: 'Cliente',
      user_id: 'Usuario',
      payment_method_id: 'Método de pago',
      payment_term_id: 'Plazo de pago',
      cash_register_id: 'Caja',
      cash_session_id: 'Turno de caja',
      warehouse_id: 'Bodega',
      issue_date: 'Fecha de emisión',
      due_date: 'Fecha de vencimiento',
      created_at: 'Creado',
      updated_at: 'Actualizado',
      is_pos: 'Proviene del POS',
      pos_status: 'Estado en POS',
      parked_at: 'Suspendido el',
      sale_condition: 'Condición de venta',
      is_final_consumer: 'Consumidor final',
      discount_total: 'Descuento',
      subtotal: 'Subtotal',
      tax_total: 'Impuestos',
      total: 'Total',
      paid_amount: 'Pagado',
      balance: 'Saldo',
      payment_status: 'Estado del pago',
    };
    const parts = path.split('.');
    const field = parts.at(-1) || path;
    const translated =
      labels[field] ?? field.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());
    return parts.length > 1 ? `${parts.slice(0, -1).join(' › ')} › ${translated}` : translated;
  }

  private readableValue(value: unknown): string {
    if (value === null || value === undefined || value === '') return 'Sin valor';
    if (typeof value === 'boolean') return value ? 'Sí' : 'No';
    return String(value);
  }
}
