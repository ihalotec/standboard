import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { startConferenceFixture } from './fixtures/conference-room.mjs';

const require = createRequire(process.env.PLAYWRIGHT_BASE ?? import.meta.url);
const { chromium, expect } = require('@playwright/test');
const participants = ['ayu', 'bima', 'citra'];

test('three private browser contexts share one synthetic conference', { timeout: 30000 }, async t => {
  const room = await startConferenceFixture();
  t.after(() => room.close());
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const contexts = new Map(), pages = new Map(), remoteRequests = [], pageErrors = [];
  for (const id of participants) {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    contexts.set(id, context);
    await context.route('**/*', route => {
      const origin = new URL(route.request().url()).origin;
      if (origin === room.origin) return route.continue();
      remoteRequests.push(origin); return route.abort();
    });
    const page = await context.newPage();
    pages.set(id, page);
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto(room.origin);
  }
  const [ayu, bima, citra] = participants.map(id => pages.get(id));
  const join = async (page, pass) => {
    await page.getByLabel('Fixture invitation').fill(pass);
    await page.getByRole('button', { name: 'Join fixture' }).click();
  };
  const send = async (page, sample) => {
    await page.getByLabel('Sample', { exact: true }).fill(sample);
    const saved = page.waitForResponse(response => response.url() === room.origin + '/fixture/event' &&
      response.request().postDataJSON()?.action === 'sample');
    await page.getByRole('button', { name: 'Send sample' }).click();
    assert.equal((await saved).status(), 200);
  };
  const checkEvery = (selector, text, chosen = [...pages.values()]) => Promise.all(
    chosen.map(page => expect(page.locator(selector)).toHaveText(text)),
  );
  await join(citra, 'synthetic-invalid');
  await expect(citra.getByRole('alert')).toHaveText('Fixture request denied');
  await expect(citra.locator('#room')).toBeHidden();
  for (const id of participants) {
    const page = pages.get(id);
    await join(page, room.pass(id));
    await expect(page.locator('#status')).toContainText('Joined as');
  }
  await checkEvery('#members', 'Participants: Ayu, Bima, Citra');
  await checkEvery('#turn', 'Current speaker: Ayu');
  await checkEvery('#moderator', 'Moderator online (1)');
  await expect(bima.getByRole('button', { name: 'Next speaker' })).toBeDisabled();
  await expect(citra.getByRole('button', { name: 'Simulate moderator disconnect' })).toBeDisabled();
  const forgedControl = await contexts.get('bima').request.post(room.origin + '/fixture/event', {
    headers: { Authorization: 'Bearer ' + room.pass('bima') },
    data: { action: 'next' },
  });
  assert.equal(forgedControl.status(), 403);

  const consent = async (page, label) => {
    const saved = page.waitForResponse(response => response.url() === room.origin + '/fixture/event' &&
      response.request().postDataJSON()?.action === 'consent');
    await page.getByLabel(label).check();
    assert.equal((await saved).status(), 200);
  };
  await consent(ayu, 'Allow moderator processing');
  await send(ayu, 'Moderator only');
  await checkEvery('#responses li', ['Moderator → Ayu']);
  await Promise.all([...pages.values()].map(page => expect(page.locator('#transcript li')).toHaveCount(0)));

  await ayu.getByRole('button', { name: 'Next speaker' }).click();
  await checkEvery('#turn', 'Current speaker: Bima');
  await consent(bima, 'Allow transcript');
  await send(bima, 'Synthetic build blocker');
  await checkEvery('#transcript li', ['Bima: Synthetic build blocker']);
  await checkEvery('#responses li', ['Moderator → Ayu']);

  await bima.getByRole('button', { name: 'Leave fixture' }).click();
  await expect(bima.locator('#room')).toBeHidden();
  await checkEvery('#members', 'Participants: Ayu, Citra', [ayu, citra]);
  await checkEvery('#turn', 'Current speaker: Citra', [ayu, citra]);
  await join(bima, room.pass('bima'));
  await expect(bima.locator('#status')).toContainText('Bima');
  await expect(bima.getByLabel('Allow transcript')).not.toBeChecked();
  await checkEvery('#members', 'Participants: Ayu, Bima, Citra');
  await checkEvery('#turn', 'Current speaker: Citra');

  await ayu.getByRole('button', { name: 'Simulate moderator disconnect' }).click();
  await checkEvery('#moderator', 'Moderator offline (0)');
  await checkEvery('#members', 'Participants: Ayu, Bima, Citra');
  await consent(citra, 'Allow transcript');
  await consent(citra, 'Allow moderator processing');
  await send(citra, 'Room continues after disconnect');
  await checkEvery('#transcript li', ['Bima: Synthetic build blocker', 'Citra: Room continues after disconnect']);
  await checkEvery('#responses li', ['Moderator → Ayu']);
  await ayu.getByRole('button', { name: 'Next speaker' }).click();
  await checkEvery('#turn', 'Current speaker: Ayu');
  assert.deepEqual(remoteRequests, []);
  assert.deepEqual(pageErrors, []);
});
