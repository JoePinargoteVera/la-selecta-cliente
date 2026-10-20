import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterOutlet, RouterLinkWithHref } from '@angular/router';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { Auth } from '../../../auth/service/auth';
import { Partner } from '../../models/customer.models';
import { CustomerService } from '../../services/customer';

@Component({
  selector: 'app-customer',
  imports: [AppIcon, PaginateTableDirective, RouterOutlet, RouterLinkWithHref],
  templateUrl: './customer.html',
  styleUrl: './customer.css',
})
export class Customer implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(Auth);
  private readonly customerService = inject(CustomerService);

  readonly customers = this.customerService.partners;
  readonly isLoading = this.customerService.isLoading;
  readonly error = this.customerService.error;
  readonly partnerRole =
    this.route.snapshot.data['partnerRole'] === 'supplier' ? 'supplier' : 'customer';
  readonly search = signal('');
  readonly filteredPartners = computed(() => {
    const query = this.search().trim().toLocaleLowerCase('es-EC');
    if (!query) return this.customers();

    return this.customers().filter((partner) =>
      [
        this.getCustomerName(partner),
        this.getCustomerIdentification(partner),
        this.getCustomerEmail(partner),
      ]
        .join(' ')
        .toLocaleLowerCase('es-EC')
        .includes(query),
    );
  });
  readonly totalCustomers = computed(() => this.customers().length.toLocaleString('es-EC'));
  readonly emailCount = computed(
    () =>
      this.customers().filter((partner) => this.getCustomerEmail(partner) !== 'No registrado')
        .length,
  );
  readonly completeContactCount = computed(
    () =>
      this.customers().filter(
        (partner) =>
          this.getCustomerEmail(partner) !== 'No registrado' &&
          this.getCustomerPhone(partner) !== 'No registrado',
      ).length,
  );
  readonly pluralLabel = this.partnerRole === 'supplier' ? 'Proveedores' : 'Clientes';
  readonly singularLabel = this.partnerRole === 'supplier' ? 'proveedor' : 'cliente';
  readonly roleIcon = this.partnerRole === 'supplier' ? 'local_shipping' : 'group';
  readonly description =
    this.partnerRole === 'supplier'
      ? 'Administra proveedores y abre su operación de compras y cuentas por pagar.'
      : 'Administra clientes y abre su operación de facturación y cartera.';
  readonly canCreateCustomer = computed(() => this.auth.hasPermission(PERMISSIONS.PARTNERS_CREATE));

  ngOnInit(): void {
    this.loadCustomers();
  }

  loadCustomers(): void {
    this.customerService
      .list({ role: this.partnerRole })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  updateSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  clearSearch(): void {
    this.search.set('');
  }

  getCustomerName(customer: Partner): string {
    return (
      this.resolveText(customer, ['name', 'full_name', 'business_name', 'company_name']) ||
      'Sin nombre'
    );
  }

  getCustomerIdentification(customer: Partner): string {
    return this.resolveText(customer, ['identification', 'document', 'ruc']) || 'No registrado';
  }

  getCustomerPhone(customer: Partner): string {
    return this.resolveText(customer, ['phone', 'phone_number']) || 'No registrado';
  }

  getCustomerEmail(customer: Partner): string {
    return this.resolveText(customer, ['email']) || 'No registrado';
  }

  getCustomerInitials(customer: Partner): string {
    const name = this.getCustomerName(customer);
    const words = name
      .split(' ')
      .map((word) => word.trim())
      .filter((word) => word.length > 0);

    const firstInitial = words[0]?.charAt(0) || 'S';
    const secondInitial = words[1]?.charAt(0) || '';

    return `${firstInitial}${secondInitial}`.toUpperCase();
  }

  isCustomerActive(customer: Partner): boolean {
    return customer.active !== false;
  }

  private resolveText(customer: Partner, keys: string[]): string | null {
    for (const key of keys) {
      const value = customer[key];

      if (typeof value === 'string' && value.trim().length > 0) {
        return value.trim();
      }
    }

    return null;
  }
}
