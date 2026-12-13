import { expect, test, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const origin = 'https://vk-menu.test';
const ui = new URL('../../../mysql/runtime/ui/', import.meta.url);
const tokens = new URL('../../../packages/ui/tokens.css', import.meta.url);

// Real local runtime HTML, CSS and JS, with synthetic read-only API responses.
// No actual household, provider content, credentials, Supabase or upstream traffic.
async function fixture(page: Page) {
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const path = url.pathname;
    if (path === '/app') return route.fulfill({ contentType: 'text/html', body: readFileSync(new URL('index.html', ui)) });
    if (path === '/assets/tokens.css') return route.fulfill({ contentType: 'text/css', body: readFileSync(tokens) });
    if (/^\/assets\/[a-z0-9-]+\.(js|css|svg)$/.test(path)) {
      const file = path.split('/').pop()!;
      const contentType = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'image/svg+xml';
      return route.fulfill({ contentType, body: readFileSync(new URL(file, ui)) });
    }
    if (path === '/api/households') return route.fulfill({ json: { data: [{ id: '00000000-0000-4000-8000-000000000001', name: 'Testkøkken', role: 'owner' }] } });
    if (path === '/api/account/shortcuts') return route.fulfill({ json: { data: { shortcuts: ['plan', 'shopping'] } } });
    if (path.startsWith('/api/households/')) return route.fulfill({ json: { data: [] } });
    return route.fulfill({ status: 403, json: { error: 'fixture_unavailable' } });
  });
  await page.goto(origin + '/app');
  await expect(page.locator('#layout')).toBeVisible();
  await expect(page.locator('#nav > details')).toHaveCount(5);
}
async function bounded(panel: Locator, width: number) {
  await expect(panel).toBeVisible();
  const b = await panel.boundingBox();
  expect(b).not.toBeNull();
  expect(b!.x).toBeGreaterThanOrEqual(-1);
  expect(b!.x + b!.width).toBeLessThanOrEqual(width + 1);
}
test('desktop local navigation is stable, exclusive and keyboard dismissible', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await fixture(page);
  const group = page.locator('#nav > details').first();
  const summary = group.locator('summary');
  const panel = group.locator('.menu-panel');
  const profile = page.locator('.profile-menu');
  const baseline = await summary.boundingBox();
  await expect(panel).toBeHidden();
  await summary.click();
  await bounded(panel, 1024);
  expect(await summary.boundingBox()).toEqual(baseline);
  await expect(panel.locator('.nav-link').first()).toHaveCSS('border-bottom-width', '0px');
  await profile.locator('summary').click();
  await expect(panel).toBeHidden();
  await bounded(profile.locator('.menu-panel'), 1024);
  await summary.click();
  await expect(profile.locator('.menu-panel')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(summary).toBeFocused();
  await summary.press('Enter');
  await expect(panel).toBeVisible();
  await page.locator('#theme').click();
  await expect(panel).toBeHidden();
  await summary.click();
  await panel.getByRole('button', { name: 'Opskrifter', exact: true }).click();
  await expect(page.locator('#nav > details[open]')).toHaveCount(0);
  await expect(page.locator('#nav > details').first().locator('summary')).toHaveClass('nav-active');
  await page.locator('#nav > details').first().locator('summary').click();
  const active = page.locator('#nav .menu-panel .nav-link[aria-current="page"]');
  await expect(active).toHaveCSS('font-weight', '700');
  await expect(active).toHaveCSS('border-bottom-width', '0px');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.app-header details[open]')).toHaveCount(0);
});
test('mobile more and profile stay inside the viewport and close each other', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await fixture(page);
  const more = page.locator('#mobile-nav > details');
  const profile = page.locator('.profile-menu');
  for (const width of [320, 390, 834, 900]) {
    await page.setViewportSize({ width, height: 844 });
    const panel = more.locator('.menu-panel');
    await more.locator('summary').click();
    await bounded(panel, width);
    await expect(panel).toHaveCSS('overflow-y', 'auto');
    await profile.locator('summary').click();
    await expect(panel).toBeHidden();
    await bounded(profile.locator('.menu-panel'), width);
    await page.keyboard.press('Escape');
    await expect(profile.locator('.menu-panel')).toBeHidden();
    await expect(profile.locator('summary')).toBeFocused();
  }
});
