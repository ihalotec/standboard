import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  connectMeetPanel,
  getSecondsRemaining,
  getSpeakers,
  parseProjectNumber,
  selectDemoSession,
} from '../../public/meet-side-panel.mjs';

test('the side panel selects only a known synthetic session', () => {
  assert.equal(selectDemoSession(''), null);
  assert.equal(selectDemoSession('unrecognized-workspace-id'), null);
  const session = selectDemoSession('demo-engineering');
  assert.ok(session);
  assert.deepEqual(getSpeakers(session, 0), { current: 'Alya (demo)', next: 'Bima (demo)' });
  assert.deepEqual(getSpeakers(session, 3), { current: 'Selesai', next: 'Tidak ada' });
});

test('speaker timer starts at 90 and never becomes negative', () => {
  assert.equal(getSecondsRemaining(null, 1000), 90);
  assert.equal(getSecondsRemaining(10000, 8500), 2);
  assert.equal(getSecondsRemaining(10000, 10050), 0);
});

test('Meet SDK handshake uses a numeric test project and the side-panel client', async () => {
  const calls: unknown[] = [];
  const client = { fixture: true };
  const addon = {
    async createAddonSession(options: unknown) {
      calls.push(options);
      return { async createSidePanelClient() { calls.push('side'); return client; } };
    },
  };
  assert.equal(parseProjectNumber('test-project-1'), null);
  await assert.rejects(() => connectMeetPanel(addon, 'test-project-1'));
  assert.deepEqual(calls, []);
  assert.equal(await connectMeetPanel(addon, '123456789012'), client);
  assert.deepEqual(calls, [{ cloudProjectNumber: '123456789012' }, 'side']);
});

test('missing SDK and failed host handshake do not resolve a Meet client', async () => {
  await assert.rejects(() => connectMeetPanel(undefined, '123456789012'));
  await assert.rejects(() => connectMeetPanel({
    async createAddonSession() { throw new Error('not a Meet frame'); },
  }, '123456789012'), /not a Meet frame/);
});
