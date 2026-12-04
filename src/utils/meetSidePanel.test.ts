import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  connectMeetPanel,
  getSecondsRemaining,
  getSpeakers,
  mountPanel,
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

test('only confirming a different demo session resets the agenda, timer and notes', () => {
  function element() {
    const listeners = new Map<string, (event: { preventDefault(): void; persisted?: boolean }) => void>();
    return {
      value: '', textContent: '', hidden: true, disabled: false,
      append() {},
      addEventListener(type: string, listener: (event: { preventDefault(): void; persisted?: boolean }) => void) {
        listeners.set(type, listener);
      },
      dispatch(type: string) { listeners.get(type)?.({ preventDefault() {} }); },
    };
  }
  const elements = new Map<string, ReturnType<typeof element>>();
  const getElementById = (id: string) => {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id)!;
  };
  let now = 0;
  let tick: (() => void) | undefined;
  const win = Object.assign(element(), {
    document: { createElement: element, getElementById },
    performance: { now: () => now },
    setInterval(callback: () => void) { tick = callback; return 1; },
    clearInterval() { tick = undefined; },
  });
  const frame = Object.assign(win, { top: win, self: win });
  mountPanel(frame);
  try {
    const picker = getElementById('session');
    const form = getElementById('session-form');
    const agenda = getElementById('agenda');
    const title = getElementById('session-title');
    const current = getElementById('current');
    const notes = getElementById('notes');
    const timer = getElementById('timer');
    picker.value = 'demo-engineering';
    form.dispatch('submit');
    getElementById('advance').dispatch('click');
    getElementById('start').dispatch('click');
    notes.value = 'Draft note';
    picker.value = 'demo-operations';
    picker.dispatch('change');
    assert.equal(agenda.hidden, false);
    assert.match(title.textContent, /Engineering/);
    assert.equal(current.textContent, 'Bima (demo)');
    assert.equal(notes.value, 'Draft note');
    now = 10_000;
    tick?.();
    assert.equal(timer.textContent, '1:20');
    // Returning to the active selection, even if submitted, is not a switch.
    picker.value = 'demo-engineering';
    picker.dispatch('change');
    form.dispatch('submit');
    assert.equal(timer.textContent, '1:20');
    picker.value = '';
    form.dispatch('submit');
    assert.equal(agenda.hidden, false);
    assert.equal(current.textContent, 'Bima (demo)');
    assert.equal(notes.value, 'Draft note');
    picker.value = 'demo-operations';
    form.dispatch('submit');
    assert.equal(agenda.hidden, false);
    assert.match(title.textContent, /Operations/);
    assert.equal(current.textContent, 'Dina (demo)');
    assert.equal(timer.textContent, '1:30');
    assert.equal(notes.value, '');
  } finally {
    win.dispatch('pagehide');
  }
});
