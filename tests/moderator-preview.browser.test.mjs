import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const origin = 'http://127.0.0.1:4173';
const require = createRequire(process.env.PLAYWRIGHT_BASE ?? import.meta.url);
const { chromium, expect } = require('@playwright/test');

test('simulated room honors consent, turn control, takeover and reload', async () => {
  const browser = await chromium.launch({
    headless: true,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const blocked = [];
    await context.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === origin) return route.continue();
      if (url.origin === 'https://fonts.googleapis.com' && url.pathname === '/css2' &&
          request.resourceType() === 'stylesheet' && request.method() === 'GET') {
        return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
      }
      blocked.push(url.origin);
      return route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const response = await page.goto(origin + '/labs/ai-moderator');
    assert.equal(response.status(), 200);
    await expect(page.getByRole('heading', { name: 'Ruang stand-up dengan moderator AI' })).toBeVisible();
    const actor = page.getByLabel('Simulasikan sebagai');
    const sample = page.getByRole('button', { name: 'Kirim ucapan contoh' });
    const listen = page.getByLabel('Moderator boleh mendengar saat giliranku');
    const transcribe = page.getByLabel('Sertakan ucapanku dalam transkrip');
    const next = page.getByRole('button', { name: 'Giliran berikutnya' });
    const moderator = page.getByRole('region', { name: 'Kontrol host' }).locator('ul li');
    const transcript = page.getByRole('region', { name: 'Transkrip simulasi' }).locator('ol li');

    await expect(listen).not.toBeChecked();
    await expect(transcribe).not.toBeChecked();
    await sample.click();
    await expect(moderator).toHaveText('Belum ada respons.');
    await expect(transcript).toHaveText('Belum ada ucapan yang disetujui untuk transkrip.');
    await listen.check();
    await sample.click();
    await expect(moderator).toContainText('Ke Ayu');
    await expect(transcript).toHaveText('Belum ada ucapan yang disetujui untuk transkrip.');

    await actor.selectOption('bima');
    await expect(next).toBeDisabled();
    await transcribe.check();
    await listen.check();
    await sample.click();
    await expect(transcript).toContainText('Bima');
    await expect(moderator).toHaveCount(1);

    await actor.selectOption('ayu');
    await next.click();
    await actor.selectOption('bima');
    await sample.click();
    await expect(moderator).toHaveCount(2);
    await expect(moderator.last()).toContainText('Ke Bima');

    await actor.selectOption('ayu');
    await page.getByRole('button', { name: 'Ambil alih' }).click();
    await expect(page.getByRole('status')).toContainText('manual');
    await actor.selectOption('bima');
    await sample.click();
    await expect(moderator).toHaveCount(2);
    await expect(transcript).toHaveCount(3);

    await page.reload();
    await expect(transcript).toHaveText('Belum ada ucapan yang disetujui untuk transkrip.');
    assert.deepEqual(errors, []);
    assert.deepEqual(blocked, []);
  } finally {
    await browser.close();
  }
});
