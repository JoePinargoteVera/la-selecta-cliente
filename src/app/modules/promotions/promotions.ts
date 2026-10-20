import { AppIcon } from '../../shared/components/app-icon/app-icon';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { APP_API } from '../../core/constants/app.constants';
import { FocusTrapDirective } from '../../shared/directives/focus-trap.directive';
import { PERMISSIONS } from '../../core/constants/permissions.constants';
import { Auth } from '../auth/service/auth';
import { Category } from '../categories/models/category.model';
import { Product } from '../products/models/product.models';

interface Festivity {
  id: string;
  name: string;
  starts_on: string;
  ends_on: string;
  active: boolean;
  description?: string;
}
interface Promotion {
  id: string;
  name: string;
  description: string;
  active: boolean;
  scope: 'all' | 'product' | 'category';
  product_id: string | null;
  category_id: string | null;
  festivity_id: string | null;
  kind: 'percent' | 'fixed' | 'bundle' | 'loyalty';
  value: number;
  buy_quantity: number | null;
  get_quantity: number | null;
  required_purchases: number | null;
  starts_at: string;
  ends_at: string;
  weekdays: number[] | null;
  time_from: string | null;
  time_to: string | null;
  priority: number;
}

@Component({
  selector: 'app-promotions',
  imports: [AppIcon, CommonModule, FormsModule, FocusTrapDirective],
  templateUrl: './promotions.html',
  styleUrl: './promotions.css',
})
export class Promotions implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(Auth);
  readonly canManage = this.auth.hasPermission(PERMISSIONS.PROMOTIONS_MANAGE);
  private readonly endpoint = `${APP_API.BASE_URL}/promotions`;
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly enabled = signal(false);
  readonly promotions = signal<Promotion[]>([]);
  readonly festivities = signal<Festivity[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly products = signal<Product[]>([]);
  readonly selectedPromotion = signal<Promotion | null>(null);
  readonly activeCount = computed(
    () => this.promotions().filter((promotion) => promotion.active).length,
  );
  readonly weekdayNames = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  showForm = false;
  showFestivityForm = false;
  draft = this.emptyPromotion();
  festival: {
    id?: string;
    name: string;
    description: string;
    starts_on: string;
    ends_on: string;
    active: boolean;
  } = { name: '', description: '', starts_on: '', ends_on: '', active: true };

  ngOnInit(): void {
    void this.load();
  }

  private emptyPromotion(): Promotion {
    return {
      id: '',
      name: '',
      description: '',
      active: false,
      scope: 'all',
      product_id: null,
      category_id: null,
      festivity_id: null,
      kind: 'percent',
      value: 10,
      buy_quantity: null,
      get_quantity: null,
      required_purchases: null,
      starts_at: '',
      ends_at: '',
      weekdays: null,
      time_from: null,
      time_to: null,
      priority: 0,
    };
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const response = await firstValueFrom(
        this.http.get<{
          data: {
            enabled: boolean;
            promotions: Promotion[];
            festivities: Festivity[];
            categories: Category[];
            products: Product[];
          };
        }>(this.endpoint),
      );
      this.enabled.set(response.data.enabled);
      this.promotions.set(response.data.promotions);
      this.festivities.set(response.data.festivities);
      this.categories.set(response.data.categories);
      this.products.set(response.data.products);
    } catch (error) {
      this.fail(error);
    } finally {
      this.loading.set(false);
    }
  }

  create(): void {
    this.draft = this.emptyPromotion();
    this.showForm = true;
  }
  view(promotion: Promotion): void {
    this.selectedPromotion.set(promotion);
  }
  closeDetail(): void {
    this.selectedPromotion.set(null);
  }
  closeEditor(): void {
    if (!this.saving()) this.showForm = false;
  }
  closeFestivity(): void {
    if (!this.saving()) this.showFestivityForm = false;
  }
  benefit(promotion: Promotion): string {
    if (promotion.kind === 'bundle')
      return `Paga ${promotion.buy_quantity ?? '—'} y lleva ${promotion.get_quantity ?? '—'}`;
    if (promotion.kind === 'fixed')
      return `${new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(promotion.value)} por unidad`;
    return `${promotion.value}% de descuento`;
  }
  scopeLabel(promotion: Promotion): string {
    if (promotion.scope === 'product')
      return (
        this.products().find((product) => product.id === promotion.product_id)?.name ??
        'Producto seleccionado'
      );
    if (promotion.scope === 'category')
      return (
        this.categories().find((category) => category.id === promotion.category_id)?.name ??
        'Categoría seleccionada'
      );
    return 'Todo el catálogo';
  }
  daysLabel(promotion: Promotion): string {
    return promotion.weekdays?.length
      ? promotion.weekdays.map((day) => this.weekdayNames[day - 1]).join(' · ')
      : 'Todos los días';
  }
  festivityLabel(promotion: Promotion): string {
    return (
      this.festivities().find((festivity) => festivity.id === promotion.festivity_id)?.name ??
      'Sin festividad'
    );
  }
  edit(promotion: Promotion): void {
    this.closeDetail();
    this.draft = {
      ...promotion,
      starts_at: promotion.starts_at?.slice(0, 16),
      ends_at: promotion.ends_at?.slice(0, 16),
      weekdays: promotion.weekdays ? [...promotion.weekdays] : null,
      time_from: promotion.time_from?.slice(0, 5) ?? null,
      time_to: promotion.time_to?.slice(0, 5) ?? null,
    };
    this.showForm = true;
  }
  hasDay(day: number): boolean {
    return this.draft.weekdays?.includes(day) ?? false;
  }
  toggleDay(day: number): void {
    const days = this.draft.weekdays ?? [];
    this.draft.weekdays = days.includes(day)
      ? days.filter((value) => value !== day)
      : [...days, day].sort();
    if (!this.draft.weekdays.length) this.draft.weekdays = null;
  }

  async save(): Promise<void> {
    this.saving.set(true);
    this.error.set('');
    try {
      const payload = {
        ...this.draft,
        product_id: this.draft.scope === 'product' ? this.draft.product_id : null,
        category_id: this.draft.scope === 'category' ? this.draft.category_id : null,
        festivity_id: this.draft.festivity_id || null,
        buy_quantity: this.draft.kind === 'bundle' ? this.draft.buy_quantity : null,
        get_quantity: this.draft.kind === 'bundle' ? this.draft.get_quantity : null,
        required_purchases: this.draft.kind === 'loyalty' ? this.draft.required_purchases : null,
        time_from: this.draft.time_from || null,
        time_to: this.draft.time_to || null,
      };
      if (this.draft.id)
        await firstValueFrom(this.http.put(`${this.endpoint}/${this.draft.id}`, payload));
      else await firstValueFrom(this.http.post(this.endpoint, payload));
      this.showForm = false;
      this.message.set('Promoción guardada.');
      await this.load();
    } catch (error) {
      this.fail(error);
    } finally {
      this.saving.set(false);
    }
  }

  async toggle(promotion: Promotion): Promise<void> {
    try {
      await firstValueFrom(
        this.http.patch(`${this.endpoint}/${promotion.id}/active`, { active: !promotion.active }),
      );
      this.promotions.update((list) =>
        list.map((row) => (row.id === promotion.id ? { ...row, active: !row.active } : row)),
      );
    } catch (error) {
      this.fail(error);
    }
  }

  async toggleAll(): Promise<void> {
    try {
      const enabled = !this.enabled();
      await firstValueFrom(this.http.put(`${this.endpoint}/enabled`, { enabled }));
      this.enabled.set(enabled);
    } catch (error) {
      this.fail(error);
    }
  }

  async saveFestivity(): Promise<void> {
    this.saving.set(true);
    try {
      if (this.festival.id)
        await firstValueFrom(
          this.http.put(`${APP_API.BASE_URL}/festivities/${this.festival.id}`, this.festival),
        );
      else await firstValueFrom(this.http.post(`${APP_API.BASE_URL}/festivities`, this.festival));
      this.showFestivityForm = false;
      this.festival = { name: '', description: '', starts_on: '', ends_on: '', active: true };
      await this.load();
    } catch (error) {
      this.fail(error);
    } finally {
      this.saving.set(false);
    }
  }

  private fail(error: unknown): void {
    this.error.set(
      error instanceof HttpErrorResponse
        ? error.error?.message || 'No se pudo guardar. Revisa los datos e inténtalo de nuevo.'
        : 'No se pudo completar la operación.',
    );
  }

  editFestivity(festivity: Festivity): void {
    this.festival = {
      ...festivity,
      description: festivity.description ?? '',
      starts_on: festivity.starts_on.slice(0, 10),
      ends_on: festivity.ends_on.slice(0, 10),
    };
    this.showFestivityForm = true;
  }
}
