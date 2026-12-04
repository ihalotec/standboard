import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createModeratorRegistry, createTranscriptStore } from './policy.mjs';

function setup() {
  const events = [];
  let receiver, connections = 0;
  const registry = createModeratorRegistry({
    async openProvider(options) {
      connections++;
      receiver = options;
      return {
        setTurn: turn => events.push(['turn', turn.speakerId, turn.epoch]),
        endTurn: ({ epoch }) => events.push(['end', epoch]),
        sendAudio: ({ epoch, sampleRate }) => events.push(['input', epoch, sampleRate]),
        close: () => events.push(['closed']),
      };
    },
    publish: (room, frame) => events.push(['output', room, frame]),
  });
  return { registry, events, get receiver() { return receiver; }, get connections() { return connections; } };
}
const audio = new Int16Array([1, 2, 3]);
const turn = (speakerId, consentForModerator = true) => ({ speakerId, consentForModerator, active: true });

test('one room session; reject off-turn, opted-out, and stale output', async () => {
  const x = setup();
  const a = x.registry.start('demo');
  assert.equal(a, x.registry.start('demo'));
  assert.ok(await a.ready);
  assert.equal(x.connections, 1);
  assert.equal(a.setTurn(turn('A', false)), false);
  assert.equal(await a.sendAudio('A', audio), false);
  assert.equal(a.setTurn(turn('A')), true);
  assert.equal(await a.sendAudio('B', audio), false);
  assert.equal(await a.sendAudio('A', audio), true);
  x.receiver.onAudio('accepted', 2);
  a.setTurn(turn('B'));
  x.receiver.onAudio('stale', 2);
  assert.equal(await a.sendAudio('B', audio), true);
  assert.deepEqual(x.events.filter(e => e[0] === 'output'), [['output','demo','accepted']]);
  a.stop();
  assert.equal(x.receiver.signal.aborted, true);
  assert.equal(await a.sendAudio('B', audio), false);
});

test('leaving before provider setup aborts and closes late providers', async () => {
  let resolveProvider, signal, closed = 0;
  const registry = createModeratorRegistry({
    openProvider: options => {
      signal = options.signal;
      return new Promise(resolve => { resolveProvider = resolve; });
    },
    publish: () => assert.fail('No output after stop'),
  });
  const room = registry.start('demo');
  await Promise.resolve();
  room.stop();
  assert.equal(signal.aborted, true);
  resolveProvider({ close: () => { closed++; } });
  assert.equal(await room.ready, false);
  assert.equal(closed, 1);
});

test('overlapping transcript keeps speakers separate and opted-out input absent', () => {
  const transcript = createTranscriptStore();
  const entry = (speakerId, startMs) => ({ speakerId, segmentId:'first', text:'Update', startMs, endMs: 300 });
  assert.equal(transcript.add(entry('B', 150), true), true);
  assert.equal(transcript.add(entry('A', 100), true), true);
  assert.equal(transcript.add(entry('A', 100), true), false);
  assert.equal(transcript.add(entry('C', 50), false), false);
  assert.deepEqual(transcript.snapshot().map(x => x.speakerId), ['A','B']);
  transcript.clear();
  assert.equal(transcript.snapshot().length, 0);
});
