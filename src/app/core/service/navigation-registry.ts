import { Injectable, computed, inject } from '@angular/core';
import { Auth } from '../../modules/auth/service/auth';
import { PERMISSIONS, PermissionName } from '../constants/permissions.constants';

export type NavigationItem = {
  readonly label: string;
  readonly path: string;
  readonly icon: string;
  readonly exact?: boolean;
  readonly adminOnly?: boolean;
  readonly permission?: PermissionName;
};

export type NavigationGroup = {
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  readonly items: readonly NavigationItem[];
};

@Injectable({ providedIn: 'root' })
export class NavigationRegistry {
  private readonly auth = inject(Auth);
  readonly groups: readonly NavigationGroup[] = [
    {
      id: 'summary',
      label: 'Resumen',
      icon: 'dashboard',
      items: [
        {
          label: 'Panel',
          path: '/dashboard',
          icon: 'dashboard',
          exact: true,
          permission: PERMISSIONS.DASHBOARD_VIEW,
        },
      ],
    },
    {
      id: 'sales',
      label: 'Ventas',
      icon: 'point_of_sale',
      items: [
        {
          label: 'Punto de venta',
          path: '/pos',
          icon: 'storefront',
          exact: true,
          permission: PERMISSIONS.POS_USE,
        },
        {
          label: 'Promociones',
          path: '/promotions',
          icon: 'local_offer',
          exact: true,
          permission: PERMISSIONS.PROMOTIONS_READ,
        },
        {
          label: 'Facturas',
          path: '/invoices',
          icon: 'receipt_long',
          exact: true,
          permission: PERMISSIONS.DOCUMENTS_READ,
        },
        {
          label: 'Clientes',
          path: '/customers',
          icon: 'group',
          permission: PERMISSIONS.PARTNERS_READ,
        },
        {
          label: 'Notas de crédito',
          path: '/credit-notes',
          icon: 'receipt_long',
          permission: PERMISSIONS.DOCUMENTS_READ,
        },
        {
          label: 'Proveedores',
          path: '/suppliers',
          icon: 'local_shipping',
          permission: PERMISSIONS.PARTNERS_READ,
        },
        {
          label: 'Cartera',
          path: '/receivables',
          icon: 'account_balance_wallet',
          exact: true,
          permission: PERMISSIONS.RECEIVABLES_READ,
        },
      ],
    },
    {
      id: 'operations',
      label: 'Operación',
      icon: 'precision_manufacturing',
      items: [
        {
          label: 'Productos',
          path: '/products',
          icon: 'inventory_2',
          permission: PERMISSIONS.PRODUCTS_READ,
        },
        {
          label: 'Inventario',
          path: '/inventory',
          icon: 'warehouse',
          exact: true,
          permission: PERMISSIONS.INVENTORY_READ,
        },
        {
          label: 'Compras y CxP',
          path: '/purchases',
          icon: 'shopping_cart',
          exact: true,
          permission: PERMISSIONS.PURCHASES_READ,
        },
        {
          label: 'Gastos',
          path: '/expenses',
          icon: 'payments',
          exact: true,
          permission: PERMISSIONS.EXPENSES_READ,
        },
        {
          label: 'Categorías',
          path: '/categories',
          icon: 'category',
          exact: true,
          permission: PERMISSIONS.CATEGORIES_READ,
        },
      ],
    },
    {
      id: 'analytics',
      label: 'Análisis',
      icon: 'analytics',
      items: [
        {
          label: 'Reportes',
          path: '/reports',
          icon: 'analytics',
          exact: true,
          permission: PERMISSIONS.REPORTS_VIEW,
        },
      ],
    },
    {
      id: 'administration',
      label: 'Administración',
      icon: 'corporate_fare',
      items: [
        {
          label: 'Configuración',
          path: '/settings',
          icon: 'settings',
          permission: PERMISSIONS.SETTINGS_READ,
        },
        {
          label: 'Dispositivos e impresoras',
          path: '/devices-printers',
          icon: 'devices',
          adminOnly: true,
        },
        {
          label: 'Roles y permisos',
          path: '/access-control',
          icon: 'admin_panel_settings',
          adminOnly: true,
        },
        {
          label: 'Auditoría',
          path: '/audit-logs',
          icon: 'manage_search',
          adminOnly: true,
          permission: PERMISSIONS.AUDIT_LOGS_READ,
        },
        {
          label: 'Cajas y turnos',
          path: '/cash-management',
          icon: 'point_of_sale',
          permission: PERMISSIONS.CASH_REGISTERS_MANAGE,
        },
      ],
    },
  ];

  readonly visibleGroups = computed(() =>
    this.groups
      .map((group) => ({ ...group, items: group.items.filter((item) => this.canAccess(item)) }))
      .filter((group) => group.items.length > 0),
  );
  canAccess(item: NavigationItem): boolean {
    if (item.adminOnly && !this.auth.isAdmin()) return false;
    return this.auth.isAdmin() || !item.permission || this.auth.hasPermission(item.permission);
  }
  labelFor(url: string): string {
    const segment = url.split('?')[0].split('/').filter(Boolean)[0] ?? 'dashboard';
    const labels: Record<string, string> = {
      pos: 'Punto de venta',
      promotions: 'Promociones',
      'cash-management': 'Cajas y turnos',
      dashboard: 'Estado del negocio',
      invoices: 'Facturación',
      customers: 'Clientes',
      suppliers: 'Proveedores',
      receivables: 'Cartera y cobros',
      purchases: 'Compras y cuentas por pagar',
      expenses: 'Gastos',
      products: 'Productos',
      inventory: 'Inventario',
      categories: 'Categorías',
      reports: 'Reportes',
      settings: 'Configuración',
      'access-control': 'Roles y permisos',
      forbidden: 'Acceso restringido',
      'audit-logs': 'Auditoría',
      notifications: 'Notificaciones',
    };

    return labels[segment] ?? 'La Selecta';
  }
}
