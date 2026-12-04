import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, reduceRoom } from './moderatorRoom.mjs';

const consent = (actor, target, allowed = true) => ({ type: 'consent', actor, target, allowed });
const sample = (actor, id, at) => ({ type: 'sample', actor, id, at, text: 'Synthetic update' });
const play = (...events) => events.reduce(reduceRoom, createRoom());

test('one moderator receives only the current speaker with explicit consent', () => {
  const room = play(consent('ayu', 'moderator'), consent('bima', 'moderator'),
    sample('citra', 'not-opted-in', 0), sample('bima', 'off-turn', 1),
    sample('ayu', 'first', 2), { type: 'next', actor: 'ayu' }, sample('bima', 'second', 3));
  assert.deepEqual(room.moderator.map(e => e.speaker), ['ayu', 'bima']);
  assert.deepEqual(room.transcript, []);
});

test('transcript is independent, attributed, ordered and deduplicated', () => {
  const room = play(consent('ayu', 'transcript'), consent('bima', 'transcript'),
    sample('ayu', 'a', 2), sample('bima', 'b', 1), sample('bima', 'b', 1),
    sample('citra', 'c', 1), consent('ayu', 'transcript', false), sample('ayu', 'd', 3));
  assert.deepEqual(room.transcript.map(e => e.speaker), ['bima', 'ayu']);
  assert.deepEqual(room.moderator, []);
});

test('unknown actor and non-host cannot control a room; host can pause and take over', () => {
  const initial = createRoom();
  for (const type of ['next', 'pause', 'takeover', 'transcription']) {
    assert.equal(reduceRoom(initial, { type, actor: 'bima' }), initial);
  }
  assert.equal(reduceRoom(initial, sample('unknown', 'x', 1)), initial);
  const room = play(consent('ayu', 'moderator'), consent('ayu', 'transcript'),
    { type: 'pause', actor: 'ayu' }, sample('ayu', 'one', 1),
    { type: 'transcription', actor: 'ayu' }, { type: 'takeover', actor: 'ayu' },
    { type: 'next', actor: 'ayu' }, sample('bima', 'two', 2));
  assert.equal(room.mode, 'manual');
  assert.equal(room.speaker, 'bima');
  assert.equal(room.transcript.length, 1);
  assert.deepEqual(room.moderator, []);
});
