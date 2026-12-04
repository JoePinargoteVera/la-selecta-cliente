import { Routes } from '@angular/router';
import { authGuard } from './modules/auth/guards/auth-guard';
import { guestGuard } from './modules/auth/guards/guest-guard';
import { pendingChangesGuard } from './shared/guards/pending-changes.guard';
import { adminGuard } from './modules/auth/guards/admin-guard';
import { permissionGuard } from './modules/auth/guards/permission-guard';
import { desktopSetupGuard } from './modules/auth/guards/desktop-setup.guard';
import { MODULE_PERMISSIONS, PERMISSIONS } from './core/constants/permissions.constants';
import {
  customerPortalAuthGuard,
  customerPortalGuestGuard,
} from './modules/customer-portal/guards/customer-portal-auth.guard';
import { webPortalOnlyGuard } from './modules/customer-portal/guards/web-portal-only.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    path: '',
    loadComponent: () =>
      import('./layout/auth-layout/auth-layout').then((module) => module.AuthLayout),
    canActivate: [guestGuard],
    children: [
      {
        path: 'login',
        canActivate: [desktopSetupGuard],
        loadComponent: () =>
          import('./modules/auth/components/login/login').then((module) => module.Login),
        title: 'Iniciar sesión | La Selecta',
      },
      {
        path: 'register',
        canActivate: [desktopSetupGuard],
        loadComponent: () =>
          import('./modules/auth/components/register/register').then((module) => module.Register),
        title: 'Crear cuenta | La Selecta',
      },
      {
        path: 'forgot-password',
        loadComponent: () =>
          import('./modules/auth/components/forgot-password/forgot-password').then(
            (module) => module.ForgotPassword,
          ),
        title: 'Recuperar contraseña | La Selecta',
      },
      {
        path: 'reset-password',
        loadComponent: () =>
          import('./modules/auth/components/reset-password/reset-password').then(
            (module) => module.ResetPassword,
          ),
        title: 'Nueva contraseña | La Selecta',
      },
      {
        path: 'invite/:token',
        loadComponent: () =>
          import('./modules/auth/components/accept-invitation/accept-invitation').then(
            (module) => module.AcceptInvitation,
          ),
        title: 'Aceptar invitación | La Selecta',
      },
    ],
  },

  {
    path: '',
    loadComponent: () =>
      import('./layout/main-layout/main-layout').then((module) => module.MainLayout),
    canActivate: [authGuard],
    children: [
      {
        path: 'notifications',
        loadComponent: () =>
          import('./modules/notifications/components/notifications/notifications').then((module) => module.Notifications),
        title: 'Notificaciones | La Selecta',
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./modules/auth/components/profile/profile').then((module) => module.Profile),
        title: 'Perfil y seguridad | La Selecta',
      },
      {
        path: 'forbidden',
        loadComponent: () =>
          import('./shared/components/access-denied/access-denied').then(
            (module) => module.AccessDenied,
          ),
        title: 'Acceso restringido | La Selecta',
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./modules/dashboard/components/dashboard/dashboard').then(
            (module) => module.Dashboard,
          ),
        title: 'Panel ejecutivo | La Selecta',
      },
      {
        path: 'customers',
        loadComponent: () =>
          import('./modules/customers/components/customer/customer').then(
            (module) => module.Customer,
          ),
        canActivate: [permissionGuard],
        data: { permissions: MODULE_PERMISSIONS.PARTNERS },
        title: 'Clientes | La Selecta',
        children: [
          {
            path: 'new',
            loadComponent: () =>
              import('./modules/customers/components/customer-new/customer-new').then(
                (module) => module.CustomerNew,
              ),
            canActivate: [permissionGuard],
            canDeactivate: [pendingChangesGuard],
            data: { permission: PERMISSIONS.PARTNERS_CREATE },
            title: 'Nuevo cliente | La Selecta',
          },
          {
            path: ':id',
            loadComponent: () =>
              import('./modules/customers/components/customer-view/customer-view').then(
                (module) => module.CustomerView,
              ),
            canActivate: [permissionGuard],
            data: { permission: PERMISSIONS.PARTNERS_READ },
            canDeactivate: [pendingChangesGuard],
            title: 'Detalle de cliente | La Selecta',
          },
        ],
      },
      {
        path: 'suppliers',
        loadComponent: () =>
          import('./modules/customers/components/customer/customer').then(
            (module) => module.Customer,
          ),
        canActivate: [permissionGuard],
        data: { permissions: MODULE_PERMISSIONS.PARTNERS, partnerRole: 'supplier' },
        title: 'Proveedores | La Selecta',
        children: [
          {
            path: 'new',
            loadComponent: () =>
              import('./modules/customers/components/customer-new/customer-new').then(
                (module) => module.CustomerNew,
              ),
            canActivate: [permissionGuard],
            canDeactivate: [pendingChangesGuard],
            data: { permission: PERMISSIONS.PARTNERS_CREATE, partnerRole: 'supplier' },
            title: 'Nuevo proveedor | La Selecta',
          },
          {
            path: ':id',
            loadComponent: () =>
              import('./modules/customers/components/customer-view/customer-view').then(
                (module) => module.CustomerView,
              ),
            canActivate: [permissionGuard],
            data: { permission: PERMISSIONS.PARTNERS_READ, partnerRole: 'supplier' },
            canDeactivate: [pendingChangesGuard],
            title: 'Detalle de proveedor | La Selecta',
          },
        ],
      },
      {
        path: 'pos',
        loadComponent: () =>
          import('./modules/pos/components/pos/pos').then((module) => module.Pos),
        canActivate: [permissionGuard],
        data: { permission: PERMISSIONS.POS_USE },
        title: 'Punto de venta | La Selecta',
      },
      {
        path: 'promotions',
        loadComponent: () => import('./modules/promotions/promotions').then((module) => module.Promotions),
        canActivate: [permissionGuard],
        data: { permission: PERMISSIONS.PROMOTIONS_READ },
        title: 'Promociones | La Selecta',
      },
      {
        path: 'cash-management',
        loadComponent: () =>
          import('./modules/pos/components/cash-management/cash-management').then(
            (module) => module.CashManagement,
          ),
        canActivate: [permissionGuard],
        data: { permission: PERMISSIONS.CASH_SESSIONS_READ },
        title: 'Cajas y turnos | La Selecta',
      },
      {
        path: 'invoices/new',
        redirectTo: 'pos',
        pathMatch: 'full',
      },
      {
        path: 'invoices',
        loadComponent: () =>
          import('./modules/invoices/components/invoice/invoice').then((module) => module.Invoice),
        canActivate: [permissionGuard],
        data: { permissions: MODULE_PERMISSIONS.DOCUMENTS },
        title: 'Facturas | La Selecta',
      },
      {
        path: 'credit-notes/new',
        loadComponent: () => import('./modules/credit-notes/components/credit-notes/credit-notes').then(module => module.CreditNotes),
        canActivate: [permissionGuard],
        canDeactivate: [pendingChangesGuard],
        data: { permission: PERMISSIONS.DOCUMENTS_CREATE, mode: 'new' },
        title: 'Nueva nota de crédito | La Selecta',
      },
      {
        path: 'credit-notes/:id',
        loadComponent: () => import('./modules/credit-notes/components/credit-notes/credit-notes').then(module => module.CreditNotes),
        canActivate: [permissionGuard],
        data: { permission: PERMISSIONS.DOCUMENTS_READ, mode: 'detail' },
        title: 'Nota de crédito | La Selecta',
      },
      {
        path: 'credit-notes',
        loadComponent: () => import('./modules/credit-notes/components/credit-notes/credit-notes').then(module => module.CreditNotes),
        canActivate: [permissionGuard],
        data: { permission: PERMISSIONS.DOCUMENTS_READ, mode: 'list' },
        title: 'Notas de crédito | La Selecta',
      },
      {
        path: 'receivables',
        loadComponent: () =>
          import('./modules/receivables/components/receivables/receivables').then(
            (module) => module.Receivables,
          ),
        canActivate: [permissionGuard],
        canDeactivate: [pendingChangesGuard],
        data: { permissions: MODULE_PERMISSIONS.RECEIVABLES },
        title: 'Cartera y cobros | La Selecta',
      },
      {
        path: 'purchases',
        loadComponent: () =>
          import('./modules/procurement/components/procurement/procurement').then(
            (module) => module.Procurement,
          ),
        canActivate: [permissionGuard],
        canDeactivate: [pendingChangesGuard],
        data: { permissions: MODULE_PERMISSIONS.PROCUREMENT },
        title: 'Compras y cuentas por pagar | La Selecta',
      },
      {
        path: 'inventory',
        loadComponent: () =>
          import('./modules/inventory/components/inventory/inventory').then(
            (module) => module.InventoryPage,
          ),
        canActivate: [permissionGuard],
        data: { permission: PERMISSIONS.INVENTORY_READ },
        title: 'Inventario | La Selecta',
      },
      {
        path: 'products',
        loadComponent: () =>
          import('./modules/products/components/product/product').then((module) => module.Product),
        canActivate: [permissionGuard],
        data: { permissions: MODULE_PERMISSIONS.PRODUCTS },
        title: 'Productos | La Selecta',
        children: [
          {
            path: 'new',
            loadComponent: () =>
              import('./modules/products/components/product-new/product-new').then(
                (module) => module.ProductNew,
              ),
            canActivate: [permissionGuard],
            canDeactivate: [pendingChangesGuard],
            data: { permission: PERMISSIONS.PRODUCTS_CREATE },
            title: 'Nuevo producto | La Selecta',
          },
          {
            path: ':id',
            loadComponent: () =>
              import('./modules/products/components/product-view/product-view').then(
                (module) => module.ProductView,
              ),
            canActivate: [permissionGuard],
            data: { permission: PERMISSIONS.PRODUCTS_READ },
            canDeactivate: [pendingChangesGuard],
            title: 'Detalle de producto | La Selecta',
          },
        ],
      },
      {
        path: 'access-control',
        loadComponent: () =>
          import('./modules/settings/components/access-control/access-control').then(
            (module) => module.AccessControl,
          ),
        canActivate: [adminGuard],
        title: 'Roles y permisos | La Selecta',
      },
      { path: 'settings/access-control', redirectTo: 'access-control' },
      {
        path: 'devices-printers',
        loadComponent: () =>
          import('./modules/settings/components/devices-printers/devices-printers').then(
            (module) => module.DevicesPrinters,
          ),
        canActivate: [adminGuard],
        title: 'Dispositivos e impresoras | La Selecta',
      },
      {
        path: 'audit-logs',
        loadComponent: () =>
          import('./modules/audit-logs/components/audit-logs/audit-logs').then(
            (module) => module.AuditLogs,
          ),
        canActivate: [adminGuard],
        title: 'Auditoría | La Selecta',
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./modules/settings/components/setting/setting').then((module) => module.Setting),
        canActivate: [permissionGuard],
        data: { permissions: MODULE_PERMISSIONS.SETTINGS },
        title: 'Configuración | La Selecta',
      },
      {
        path: 'reports',
        loadComponent: () =>
          import('./modules/reports/components/report/report').then((module) => module.Report),
        canActivate: [permissionGuard],
        data: { permission: PERMISSIONS.REPORTS_VIEW },
        title: 'Análisis del negocio | La Selecta',
      },
      {
        path: 'expenses',
        loadComponent: () =>
          import('./modules/expenses/components/expenses/expenses').then(
            (module) => module.Expenses,
          ),
        canActivate: [permissionGuard],
        canDeactivate: [pendingChangesGuard],
        data: { permissions: MODULE_PERMISSIONS.EXPENSES },
        title: 'Gastos | La Selecta',
      },
      {
        path: 'categories',
        loadComponent: () =>
          import('./modules/categories/components/categorie/categorie').then(
            (module) => module.Categorie,
          ),
        canActivate: [permissionGuard],
        data: { permissions: MODULE_PERMISSIONS.CATEGORIES },
        title: 'Categorías | La Selecta',
        children: [
          {
            path: 'new',
            loadComponent: () =>
              import('./modules/categories/components/category-new/category-new').then(
                (module) => module.CategoryNew,
              ),
            canActivate: [permissionGuard],
            canDeactivate: [pendingChangesGuard],
            data: { permission: PERMISSIONS.CATEGORIES_CREATE },
            title: 'Nueva categoría | La Selecta',
          },
          {
            path: ':id',
            loadComponent: () =>
              import('./modules/categories/components/category-view/category-view').then(
                (module) => module.CategoryView,
              ),
            canActivate: [permissionGuard],
            data: { permission: PERMISSIONS.CATEGORIES_READ },
            canDeactivate: [pendingChangesGuard],
            title: 'Detalle de categoría | La Selecta',
          },
        ],
      },
    ],
  },
  {
    path: 'portal',
    pathMatch: 'full',
    canMatch: [webPortalOnlyGuard],
    canActivate: [customerPortalGuestGuard],
    loadComponent: () =>
      import('./modules/customer-portal/components/portal-access/portal-access').then(
        (module) => module.PortalAccess,
      ),
    title: 'Portal de comprobantes | La Selecta',
  },
  {
    path: 'portal/verify',
    canMatch: [webPortalOnlyGuard],
    loadComponent: () =>
      import('./modules/customer-portal/components/portal-verify/portal-verify').then(
        (module) => module.PortalVerify,
      ),
    title: 'Verificar correo | La Selecta',
  },
  {
    path: 'portal',
    canMatch: [webPortalOnlyGuard],
    canActivate: [customerPortalAuthGuard],
    loadComponent: () =>
      import('./modules/customer-portal/components/portal-shell/portal-shell').then(
        (m) => m.PortalShell,
      ),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./modules/customer-portal/components/portal-dashboard/portal-dashboard').then(
            (m) => m.PortalDashboard,
          ),
        title: 'Resumen | La Selecta',
      },
      {
        path: 'documents',
        loadComponent: () =>
          import('./modules/customer-portal/components/portal-documents/portal-documents').then(
            (m) => m.PortalDocuments,
          ),
        title: 'Mis comprobantes | La Selecta',
      },
      {
        path: 'documents/:id',
        loadComponent: () =>
          import('./modules/customer-portal/components/portal-document-detail/portal-document-detail').then(
            (m) => m.PortalDocumentDetail,
          ),
        title: 'Detalle de comprobante | La Selecta',
      },
      {
        path: 'payments',
        loadComponent: () =>
          import('./modules/customer-portal/components/portal-payments/portal-payments').then(
            (m) => m.PortalPayments,
          ),
        title: 'Mis pagos | La Selecta',
      },
      {
        path: 'catalog',
        loadComponent: () =>
          import('./modules/customer-portal/components/portal-catalog/portal-catalog').then(
            (m) => m.PortalCatalog,
          ),
        title: 'Catálogo | La Selecta',
      },
      {
        path: 'catalog/:id',
        loadComponent: () =>
          import('./modules/customer-portal/components/portal-product-detail/portal-product-detail').then(
            (m) => m.PortalProductDetail,
          ),
        title: 'Detalle de producto | La Selecta',
      },
      {
        path: 'quote',
        loadComponent: () =>
          import('./modules/customer-portal/components/portal-quote/portal-quote').then(
            (m) => m.PortalQuote,
          ),
        title: 'Mi cotización | La Selecta',
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./modules/customer-portal/components/portal-profile/portal-profile').then(
            (m) => m.PortalProfile,
          ),
        title: 'Mi perfil | La Selecta',
      },
    ],
  },
  {
    path: '**',
    loadComponent: () =>
      import('./shared/components/not-found/not-found').then((module) => module.NotFound),
    title: 'Página no encontrada | La Selecta',
  },
];
