import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const formatViolations = (violations) =>
  violations
    .map(
      (v) =>
        `[${v.impact}] ${v.id}: ${v.help} (nodes: ${v.nodes.map((n) => n.target.join(' ')).join(', ')})`
    )
    .join('\n');

test.describe('NexusFlow Accessibility Audit (@axe-core/playwright)', () => {
  test('Landing page has zero serious or critical accessibility violations', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Build IoT Telemetry Rules/i })).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    const seriousOrCritical = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(seriousOrCritical, formatViolations(seriousOrCritical)).toEqual([]);
  });

  test('Login page has zero serious or critical accessibility violations', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /Welcome Back/i })).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    const seriousOrCritical = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(seriousOrCritical, formatViolations(seriousOrCritical)).toEqual([]);
  });

  test('Register page has zero serious or critical accessibility violations', async ({ page }) => {
    await page.goto('/register');
    await expect(page.getByRole('heading', { name: /Create Engineer Account/i })).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    const seriousOrCritical = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(seriousOrCritical, formatViolations(seriousOrCritical)).toEqual([]);
  });

  test('Dashboard and React Flow canvas have zero serious or critical accessibility violations', async ({
    page,
  }) => {
    // Log in with seeded demo user
    await page.goto('/login');
    await page.locator('#email').fill('demo@nexusflow.io');
    await page.locator('#password').fill('DemoUser2026!');
    await page.getByRole('button', { name: /sign in to workspace/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.locator('.nexus-canvas-container')).toBeVisible();
    await expect(page.locator('.react-flow__node').first()).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    const seriousOrCritical = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(seriousOrCritical, formatViolations(seriousOrCritical)).toEqual([]);

    // Also open Telemetry drawer (lazy-loaded LiveLineChart + LiveStatCards) and verify WCAG compliance
    await page.getByRole('button', { name: /Telemetry/i }).click();
    await expect(page.locator('[data-testid="live-chart-panel"]')).toBeVisible();
    const drawerResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const drawerViolations = drawerResults.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(drawerViolations, formatViolations(drawerViolations)).toEqual([]);
  });
});
