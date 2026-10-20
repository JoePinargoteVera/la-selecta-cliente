import { AppIcon } from '../app-icon/app-icon';
import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

@Component({
  selector: 'app-access-denied',
  imports: [AppIcon, RouterLink],
  templateUrl: './access-denied.html',
  styleUrl: './access-denied.css',
})
export class AccessDenied {
  private readonly route = inject(ActivatedRoute);

  protected readonly requestedModule = this.resolveModule(
    this.route.snapshot.queryParamMap.get('from') ?? '',
  );

  private resolveModule(path: string): string {
    const segment = path.split('?')[0].split('/').filter(Boolean)[0] ?? '';
    const labels: Record<string, string> = {
      reports: 'Reportes',
      products: 'Productos',
      categories: 'Categor\u00edas',
      inventory: 'Inventario',
      purchases: 'Compras y cuentas por pagar',
      expenses: 'Gastos',
      receivables: 'Cartera y cobros',
      settings: 'Configuraci\u00f3n',
      'access-control': 'Roles y permisos',
      'audit-logs': 'Auditor\u00eda',
      customers: 'Clientes',
      suppliers: 'Proveedores',
      invoices: 'Facturaci\u00f3n',
    };

    return labels[segment] ?? 'este m\u00f3dulo';
  }
}
