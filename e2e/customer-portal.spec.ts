import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('customer_portal_token', 'e2e-token');
    localStorage.setItem('customer_portal_refresh_token', 'e2e-refresh');
    localStorage.setItem(
      'customer_portal_expires_at',
      new Date(Date.now() + 3_600_000).toISOString(),
    );
    localStorage.setItem(
      'customer_portal_customer',
      JSON.stringify({
        id: 'account',
        identification: '1712345678',
        email: 'cliente@example.test',
        email_verified_at: new Date().toISOString(),
      }),
    );
  });
  await page.route('**/api/portal/dashboard', (route) =>
    route.fulfill({
      json: {
        data: {
          authorized_documents: 1,
          billed_total: '23.00',
          outstanding_balance: '10.00',
          overdue_balance: '0.00',
          currency: 'USD',
          recent_documents: [
            {
              id: 'invoice-1',
              type: 'invoice',
              number: '001-001-000000001',
              access_key: '1'.repeat(49),
              issue_date: '2026-09-08',
              authorization_date: '2026-09-08T12:00:00Z',
              subtotal: '20.00',
              discount_total: '0.00',
              tax_total: '3.00',
              total: '23.00',
              paid_amount: '13.00',
              balance: '10.00',
              payment_status: 'partial',
              currency: 'USD',
              issuer: { name: 'Empresa demo', ruc: '1790012345001' },
            },
          ],
        },
      },
    }),
  );
});

test('navigates the protected customer portal without exposing admin navigation', async ({
  page,
}) => {
  await page.goto('/portal/dashboard');
  await expect(page.getByRole('heading', { name: 'Resumen de tu cuenta' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Navegación del portal' })).toContainText(
    'Comprobantes',
  );
  await expect(page.getByText('Configuración')).toHaveCount(0);
  await page.screenshot({
    path: '../.impeccable/review/customer-portal-desktop.png',
    fullPage: true,
  });
});

test('keeps portal navigation and totals usable on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/portal/dashboard');
  await page.getByRole('button', { name: 'Abrir navegación' }).click();
  await expect(page.getByRole('dialog', { name: 'The Precision' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Facturado autorizado')).toBeVisible();
  await page.screenshot({
    path: '../.impeccable/review/customer-portal-mobile.png',
    fullPage: true,
  });
});
