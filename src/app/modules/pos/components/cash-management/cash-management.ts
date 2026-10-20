import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, Injector, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormField, form, min, required, submit } from '@angular/forms/signals';
import { finalize, firstValueFrom, forkJoin, Subscription } from 'rxjs';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { FocusTrapDirective } from '../../../../shared/directives/focus-trap.directive';
import { Auth } from '../../../auth/service/auth';
import { Warehouse } from '../../../settings/models/setup.models';
import { SetupCatalogService } from '../../../settings/services/setup-catalog.service';
import { CashDashboard, CashRegister, CashSession } from '../../models/pos.models';
import { PosService } from '../../services/pos.service';

import { AutoFilterDirective } from '../../../../shared/directives/auto-filter.directive';

@Component({
  selector: 'app-cash-management',
  imports: [AppIcon, PaginateTableDirective, AutoFilterDirective, CommonModule, FormField, FocusTrapDirective],
  templateUrl: './cash-management.html',
  styleUrl: './cash-management.css',
})
export class CashManagement implements OnInit {
  private readonly pos = inject(PosService);
  private readonly setupCatalog = inject(SetupCatalogService);
  private readonly auth = inject(Auth);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private queryRequest?: Subscription;

  readonly registers = signal<CashRegister[]>([]);
  readonly warehouses = signal<Warehouse[]>([]);
  readonly dashboard = signal<CashDashboard | null>(null);
  readonly selectedTurn = signal<CashDashboard['rows'][number] | null>(null);
  readonly isLoading = signal(false);
  readonly error = signal<string | null>(null);
  readonly editorOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly canManage = computed(() => this.auth.hasPermission(PERMISSIONS.CASH_REGISTERS_MANAGE));
  readonly canApprove = computed(() => this.auth.hasPermission(PERMISSIONS.CASH_APPROVE_DIFFERENCE));

  readonly filterModel = signal({ cash_register_id: '', user_id: '', status: '', from: this.monthStart(), to: this.today() });
  readonly filterForm = form(this.filterModel, () => {}, { injector: this.injector });

  readonly registerModel = signal({
    name: '', code: '', warehouse_id: '', establishment: '', emission_point: '', active: true,
    difference_tolerance: 0, denominations: '0.01, 0.05, 0.10, 0.25, 0.50, 1, 5, 10, 20, 50, 100', receipt_width_mm: '80',
  });
  readonly registerForm = form(this.registerModel, (schema) => {
    required(schema.name, { message: 'Ingresa el nombre de la caja.' });
    min(schema.difference_tolerance, 0);
  }, { injector: this.injector });

  ngOnInit(): void { this.reload(); }

  reload(): void {
    this.queryRequest?.unsubscribe();
    this.isLoading.set(true);
    this.error.set(null);
    this.queryRequest = forkJoin({ registers: this.pos.registers(), warehouses: this.setupCatalog.listWarehouses(), dashboard: this.pos.dashboard(this.cleanFilters()) })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: ({ registers, warehouses, dashboard }) => {
          this.registers.set(registers);
          this.warehouses.set(warehouses);
          this.dashboard.set(dashboard);
        },
        error: (error) => this.error.set(error?.error?.message ?? 'No se pudo cargar la operación de cajas.'),
      });
  }

  applyFilters(): void {
    this.queryRequest?.unsubscribe();
    this.error.set(null);
    this.isLoading.set(true);
    this.queryRequest = this.pos.dashboard(this.cleanFilters()).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.isLoading.set(false))).subscribe({
      next: (dashboard) => this.dashboard.set(dashboard),
      error: (error) => this.error.set(error?.error?.message ?? 'No se pudo actualizar el reporte.'),
    });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.registerModel.set({ name: '', code: '', warehouse_id: this.warehouses().find((item) => item.active)?.id ?? '', establishment: '', emission_point: '', active: true, difference_tolerance: 0, denominations: '0.01, 0.05, 0.10, 0.25, 0.50, 1, 5, 10, 20, 50, 100', receipt_width_mm: '80' });
    this.editorOpen.set(true);
  }

  openEdit(register: CashRegister): void {
    this.editingId.set(register.id);
    this.registerModel.set({
      name: register.name, code: register.code, warehouse_id: register.warehouse_id ?? '',
      establishment: register.establishment ?? '', emission_point: register.emission_point ?? '', active: register.active,
      difference_tolerance: Number(register.settings?.difference_tolerance ?? 0),
      denominations: (register.settings?.denominations ?? [0.01, 0.05, 0.1, 0.25, 0.5, 1, 5, 10, 20, 50, 100]).join(', '),
      receipt_width_mm: String(register.settings?.receipt_width_mm ?? 80),
    });
    this.editorOpen.set(true);
  }

  saveRegister(): void {
    submit(this.registerForm, async () => {
      this.isLoading.set(true);
      this.error.set(null);
      try {
        const model = this.registerModel();
        const denominations = [...new Set(model.denominations.split(',').map((value) => Number(value.trim())).filter((value) => Number.isFinite(value) && value > 0))].sort((a, b) => a - b);
        const payload = {
          name: model.name.trim(), code: this.editingId() ? model.code : undefined, warehouse_id: model.warehouse_id || null,
          establishment: model.establishment || null, emission_point: model.emission_point || null, active: model.active,
          settings: { difference_tolerance: model.difference_tolerance.toFixed(2), denominations, receipt_width_mm: Number(model.receipt_width_mm) as 58 | 80 },
        };
        const saved = this.editingId()
          ? await firstValueFrom(this.pos.updateRegister(this.editingId()!, payload))
          : await firstValueFrom(this.pos.createRegister(payload));
        this.registers.update((items) => [saved, ...items.filter((item) => item.id !== saved.id)]);
        this.editorOpen.set(false);
        this.applyFilters();
      } catch (error: any) {
        this.error.set(error?.error?.message ?? 'No se pudo guardar la caja.');
      } finally {
        this.isLoading.set(false);
      }
    });
  }

  async approve(session: CashSession): Promise<void> {
    this.isLoading.set(true);
    try {
      await firstValueFrom(this.pos.approveClose(session.id));
      this.selectedTurn.set(null);
      this.reload();
    } catch (error: any) {
      this.error.set(error?.error?.message ?? 'No se pudo aprobar el cierre.');
    } finally {
      this.isLoading.set(false);
    }
  }

  async deleteRegister(register: CashRegister): Promise<void> {
    if (!window.confirm(`¿Eliminar la caja ${register.name} (${register.code})? Esta acción no se puede deshacer.`)) return;

    this.isLoading.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.pos.deleteRegister(register.id));
      this.registers.update((items) => items.filter((item) => item.id !== register.id));
      if (this.filterModel().cash_register_id === register.id) {
        this.filterModel.update((filters) => ({ ...filters, cash_register_id: '' }));
      }
    } catch (error: any) {
      this.error.set(error?.error?.message ?? 'No se pudo eliminar la caja.');
    } finally {
      this.isLoading.set(false);
    }
  }

  showRegisterTurns(register: CashRegister): void {
    this.filterModel.update((filters) => ({ ...filters, cash_register_id: register.id }));
    this.applyFilters();
    document.getElementById('turns-title')?.scrollIntoView({ block: 'start' });
  }

  private cleanFilters(): Record<string, string | undefined> {
    const model = this.filterModel();
    return Object.fromEntries(Object.entries(model).map(([key, value]) => [key, value || undefined]));
  }

  private today(): string { return new Date().toISOString().slice(0, 10); }
  private monthStart(): string { const date = new Date(); return new Date(date.getFullYear(), date.getMonth(), 1).toISOString().slice(0, 10); }
}
