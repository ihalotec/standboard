import assert from 'node:assert/strict';
import test from 'node:test';
import { createConferenceSession } from './conferenceSession.mjs';

const access = { serverUrl: 'wss://media.example.test/', token: 'synthetic-test-token', role: 'participant' };
const deferred = () => {
  let resolve; let reject;
  const promise = new Promise((r, s) => { resolve = r; reject = s; });
  return { resolve, reject, promise };
};
const fixture = (overrides = {}) => {
  const calls = [], states = [];
  let disconnect;
  const transport = {
    async setMicrophone(value) { calls.push(['microphone', value]); },
    async close() { calls.push(['close']); },
    ...overrides.transport,
  };
  const controller = createConferenceSession({
    async requestAccess(invite, signal) {
      calls.push(['access', signal.aborted]);
      return overrides.requestAccess ? overrides.requestAccess(invite, signal) : access;
    },
    async connectTransport(options) {
      calls.push(['connect', options.serverUrl]);
      disconnect = options.onDisconnected;
      return overrides.connectTransport ? overrides.connectTransport(options, transport) : transport;
    },
    onChange: state => states.push(state),
  });
  return { controller, calls, states, disconnect: () => disconnect?.() };
};

test('joins muted and only changes microphone on explicit action', async () => {
  const { controller, calls, states } = fixture();
  assert.equal(await controller.start('one invite'), true);
  assert.deepEqual(calls, [['access', false], ['connect', access.serverUrl]]);
  assert.equal(controller.getState().role, 'participant');
  assert.equal(controller.getState().microphone, false);
  assert.equal(await controller.setMicrophone(true), true);
  assert.equal(await controller.setMicrophone(false), true);
  assert.equal(await controller.leave(), true);
  assert.deepEqual(calls.slice(2), [['microphone', true], ['microphone', false], ['close']]);
  assert.equal(controller.getState().phase, 'idle');
  assert.ok(!JSON.stringify(states).includes(access.token));
});

test('invalid or failed access cannot open a room or leak a token in state', async () => {
  for (const result of [{ ...access, role: 'admin' }, { ...access, serverUrl: 'ws://media.example.test/' }, { ...access, serverUrl: 'wss://user:pass@media.example.test/' }]) {
    const { controller, calls } = fixture({ requestAccess: async () => result });
    assert.equal(await controller.start('invite'), false);
    assert.deepEqual(calls, [['access', false]]);
    assert.equal(controller.getState().error, 'join_failed');
  }
});

test('leaving while admission is pending aborts it and skips transport', async () => {
  const pending = deferred();
  let signal;
  const { controller, calls } = fixture({ requestAccess: (_invite, current) => {
    signal = current;
    return pending.promise;
  } });
  const joined = controller.start('invite');
  assert.equal(await controller.start('duplicate click'), false);
  assert.equal(await controller.leave(), true);
  assert.ok(signal.aborted);
  pending.resolve(access);
  assert.equal(await joined, false);
  assert.deepEqual(calls, [['access', false]]);
  assert.equal(controller.getState().phase, 'idle');
});

test('when an old connection finishes after leave, only that transport closes', async () => {
  const entered = deferred(), oldReady = deferred();
  let attempt = 0;
  const { controller, calls } = fixture({ connectTransport: async (_options, transport) => {
    if (++attempt !== 1) return transport;
    entered.resolve();
    await oldReady.promise;
    return { ...transport, async close() { calls.push(['close old']); } };
  } });
  const old = controller.start('old invite');
  await entered.promise;
  await controller.leave();
  assert.equal(await controller.start('new invite'), true);
  oldReady.resolve();
  assert.equal(await old, false);
  assert.deepEqual(calls.slice(-1), [['close old']]);
  assert.equal(controller.getState().phase, 'connected');
  await controller.leave();
});

test('failed microphone permission is not shown as enabled; disconnect resets room state', async () => {
  const { controller, disconnect } = fixture({
    transport: { async setMicrophone() { throw Error('device denied'); } },
  });
  await controller.start('invite');
  assert.equal(await controller.setMicrophone(true), false);
  assert.equal(controller.getState().microphone, false);
  assert.equal(controller.getState().error, 'microphone_failed');
  disconnect();
  assert.deepEqual(controller.getState(), {
    phase: 'error', role: null, microphone: false, microphoneBusy: false, error: 'disconnected',
  });
});
