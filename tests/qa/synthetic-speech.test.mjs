import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHUNK_BYTES, prepareSpeechFixture, validateSpeechFixture } from './synthetic-speech.mjs';

function syntheticBurst() {
  const bytes = Buffer.alloc(16_051 * 2);
  for (let i = 0; i < 12_000; i++) bytes.writeInt16LE(i % 6 < 3 ? 5_000 : -4_000, i * 2);
  return bytes;
}

test('normalizes, pads 300 ms lead and at least one second tail, and aligns 100 ms frames', () => {
  const original = syntheticBurst();
  const output = prepareSpeechFixture(original);
  assert.equal(original.readInt16LE(0), 5_000);
  assert.equal(output.readInt16LE(0), 0);
  assert.equal(output.readInt16LE(4_800 * 2), 19_660);
  assert.equal(output.length % CHUNK_BYTES, 0);
  assert.equal(validateSpeechFixture(output).voicedMs, 750);
  assert.ok(output.subarray(-32_000).every(byte => byte === 0));
});

test('rejects silence, one loud sample, corrupt PCM and missing quiet padding', () => {
  const silent = Buffer.alloc(32_000);
  assert.throws(() => prepareSpeechFixture(silent), /sustained/);
  silent.writeInt16LE(30_000, 0);
  assert.throws(() => prepareSpeechFixture(silent), /sustained/);
  assert.throws(() => prepareSpeechFixture(Buffer.alloc(33)), /complete/);
  const prepared = prepareSpeechFixture(syntheticBurst());
  prepared.writeInt16LE(500, 0);
  assert.throws(() => validateSpeechFixture(prepared), /quiet/);
});
