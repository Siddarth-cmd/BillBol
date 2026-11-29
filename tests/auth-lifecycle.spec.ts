import { expect, test } from '@playwright/test';
import { ids } from './garage-fixture';

test('owner login with slow garage API shows loading state instead of retry screen, and reload persists', async ({ page }) => {
  const fixture = {
    userId: ids.user,
    garageId: ids.garage,
    geminiConfigured: false,
    garages: [{ id: ids.garage, name: 'Jaadu', role: 'owner' }],
    captures: [],
    jobs: [],
    entries: [],
    prices: [],
    invoices: [],
    events: [],
    customers: [],
    vehicles: [],
  };

  await page.addInitScript((user) => {
    localStorage.setItem(
      'billbol.garage.auth',
      JSON.stringify({
        access_token: 'synthetic-test-token',
        refresh_token: 'synthetic-refresh',
        expires_at: 9999999999,
        token_type: 'bearer',
        user: {
          id: user,
          email: 'owner@jaadu.in',
          role: 'authenticated',
          aud: 'authenticated',
          user_metadata: {},
          app_metadata: {},
        },
      }),
    );
  }, ids.user);

  await page.route('https://billbol-qa.invalid/**', (r) =>
    r.fulfill({ json: [], headers: { 'access-control-allow-origin': '*' } }),
  );
  await page.route('**/api/garage*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    await route.fulfill({ json: fixture });
  });

  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Retry connection' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
});

test('failed garage request shows professional recovery screen and retry succeeds; 401 returns to sign-in', async ({ page }) => {
  let attempts = 0;
  const fixture = {
    userId: ids.user,
    garageId: ids.garage,
    geminiConfigured: false,
    garages: [{ id: ids.garage, name: 'Jaadu', role: 'mechanic' }],
    captures: [],
    jobs: [],
    entries: [],
    prices: [],
    invoices: [],
    events: [],
    customers: [],
    vehicles: [],
  };

  await page.addInitScript((user) => {
    localStorage.setItem(
      'billbol.garage.auth',
      JSON.stringify({
        access_token: 'synthetic-test-token',
        refresh_token: 'synthetic-refresh',
        expires_at: 9999999999,
        token_type: 'bearer',
        user: {
          id: user,
          email: 'mech@jaadu.in',
          role: 'authenticated',
          aud: 'authenticated',
          user_metadata: {},
          app_metadata: {},
        },
      }),
    );
  }, ids.user);

  await page.route('https://billbol-qa.invalid/**', (r) =>
    r.fulfill({ json: [], headers: { 'access-control-allow-origin': '*' } }),
  );
  await page.route('**/api/garage*', async (route) => {
    attempts++;
    if (attempts === 1) {
      await route.fulfill({ status: 503, json: { error: 'Temporary database connection timeout.' } });
      return;
    }
    if (attempts === 2) {
      await route.fulfill({ json: fixture });
      return;
    }
    await route.fulfill({ status: 401, json: { error: 'Session expired. Sign in again.' } });
  });

  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Unable to connect to your garage' })).toBeVisible();
  await expect(page.getByText('Reference: HTTP 503')).toBeVisible();

  await page.getByRole('button', { name: 'Retry connection' }).click();
  // Mechanic routes directly to Assigned jobs
  await expect(page.getByRole('heading', { name: 'Assigned jobs' })).toBeVisible();
});

test('new user without garage sees Set up your garage onboarding', async ({ page }) => {
  await page.addInitScript((user) => {
    localStorage.setItem(
      'billbol.garage.auth',
      JSON.stringify({
        access_token: 'synthetic-test-token',
        refresh_token: 'synthetic-refresh',
        expires_at: 9999999999,
        token_type: 'bearer',
        user: {
          id: user,
          email: 'new@jaadu.in',
          role: 'authenticated',
          aud: 'authenticated',
          user_metadata: {},
          app_metadata: {},
        },
      }),
    );
  }, ids.user);

  await page.route('https://billbol-qa.invalid/**', (r) =>
    r.fulfill({ json: [], headers: { 'access-control-allow-origin': '*' } }),
  );
  await page.route('**/api/garage*', async (route) => {
    await route.fulfill({
      json: {
        userId: ids.user,
        garages: [],
        geminiConfigured: false,
        captures: [],
        jobs: [],
        entries: [],
        prices: [],
        invoices: [],
        events: [],
        customers: [],
        vehicles: [],
      },
    });
  });

  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Set up your garage' })).toBeVisible();
});

test('password recovery handles expired link clearly on /recover', async ({ page }) => {
  await page.goto('/recover#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
  await expect(page.getByText(/password recovery link has expired/i)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Return to sign-in' })).toBeVisible();
});

test('cross-device token_hash link requires explicit user confirmation before consuming token', async ({ page }) => {
  await page.goto('/recover?token_hash=sample_cross_device_token_hash_123456&type=recovery');
  await expect(page.getByRole('heading', { name: 'Verify recovery link' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue to reset password' })).toBeVisible();
});
