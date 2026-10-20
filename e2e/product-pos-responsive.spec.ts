import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

const widths = [360, 390, 768, 1024, 1366, 1440, 1920] as const;
const product = {
  id: 'p1',
  company_id: 'c1',
  name: 'Café de especialidad',
  description: 'Producto medido por peso',
  sku: 'CAFE-001',
  barcode: '786000000001',
  category_id: 'cat1',
  category_name: 'Alimentos',
  type: 'product',
  base_unit_id: 'u-kg',
  base_unit: {
    id: 'u-kg',
    code: 'kg',
    name: 'Kilogramo',
    symbol: 'kg',
    dimension: 'mass',
    decimal_precision: 3,
  },
  track_inventory: true,
  allow_fractional_quantity: true,
  track_batches: false,
  track_expiration: false,
  track_serial_numbers: false,
  active: true,
  tax_id: 'tax1',
  tax_included: false,
  price: '12.500000',
  cost: '8.000000',
  currency: 'USD',
  available_stock: '4.250000',
};
const unit = product.base_unit;

async function mockSession(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('auth_token', 'eyJhbGciOiJub25lIn0.eyJleHAiOjQxMDI0NDQ4MDB9.');
    localStorage.setItem('refresh_token', 'e2e-refresh');
    localStorage.setItem(
      'user',
      JSON.stringify({
        id: 'user1',
        company_id: 'c1',
        name: 'Pruebas E2E',
        email: 'e2e@example.test',
        is_admin: true,
        permissions: [],
      }),
    );
  });

  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    let data: unknown = [];
    if (path.endsWith('/units-of-measure'))
      data = [
        unit,
        {
          id: 'u-unit',
          code: 'unit',
          name: 'Unidad',
          symbol: 'und',
          dimension: 'count',
          decimal_precision: 0,
        },
      ];
    else if (path.endsWith('/categories'))
      data = [{ id: 'cat1', company_id: 'c1', name: 'Alimentos', active: true }];
    else if (path.endsWith('/setup/taxes') || path.endsWith('/taxes'))
      data = [{ id: 'tax1', name: 'IVA 15%', percentage: 15, sri_code: '4', active: true }];
    else if (path.endsWith('/setup/companies'))
      data = [
        {
          id: 'c1',
          name: 'Comercio E2E',
          ruc: '1790012345001',
          currency: 'USD',
          active: true,
          allow_credit_sales: true,
        },
      ];
    else if (path.endsWith('/setup/payment-methods'))
      data = [{ id: 'cash', name: 'Efectivo', code: 'cash', active: true }];
    else if (path.endsWith('/setup/payment-terms')) data = [];
    else if (path.endsWith('/partners')) data = [];
    else if (path.includes('/products/p1/inventory'))
      data = {
        summary: {
          stock: '5.000000',
          reserved_stock: '0.750000',
          available_stock: '4.250000',
          min_stock: '1.000000',
          average_unit_cost: '8.000000',
          inventory_value: '40.00',
          cost_is_estimated: false,
          rows: [],
        },
        movements: [],
      };
    else if (path.endsWith('/products/p1')) data = product;
    else if (path.includes('/products/search') || path.includes('/products/by-barcode/'))
      data = path.includes('/by-barcode/') ? product : [product];
    else if (path.endsWith('/products')) data = [product];
    else if (path.endsWith('/invoices/preview'))
      data = { subtotal: 0, discount_total: 0, tax_total: 0, total: 0, lines: [] };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, message: 'E2E', data }),
    });
  });
}

async function assertResponsive(page: Page): Promise<void> {
  await expect(page.locator('main').first()).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
}

for (const width of widths) {
  test(`producto responde sin desborde a ${width}px`, async ({ page }) => {
    await mockSession(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/products/new');
    await assertResponsive(page);
    await expect(page.getByText('Unidad base')).toBeVisible();
  });

  test(`POS responde y conserva búsqueda a ${width}px`, async ({ page }) => {
    await mockSession(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/invoices/new');
    await assertResponsive(page);
    await expect(page.getByLabel('Buscar producto')).toBeVisible();
  });
}

test('alta y detalle de producto no tienen violaciones axe', async ({ page }) => {
  await mockSession(page);
  for (const path of ['/products/new', '/products/p1']) {
    await page.goto(path);
    await expect(page.locator('main, [role="dialog"]').first()).toBeVisible();
    const results = await new AxeBuilder({ page }).exclude('.material-symbols-outlined').analyze();
    expect(
      results.violations,
      `${path}: ${results.violations.map((violation) => violation.id).join(', ')}`,
    ).toEqual([]);
  }
});

test('POS no tiene violaciones axe', async ({ page }) => {
  await mockSession(page);
  await page.goto('/invoices/new');
  await expect(page.getByLabel('Buscar producto')).toBeVisible();
  const results = await new AxeBuilder({ page }).exclude('.material-symbols-outlined').analyze();
  expect(
    results.violations,
    results.violations.map((violation) => violation.id).join(', '),
  ).toEqual([]);
});
