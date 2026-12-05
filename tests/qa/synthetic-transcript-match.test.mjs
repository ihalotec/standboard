import assert from 'node:assert/strict';
import test from 'node:test';
import { createFinalTranscriptMatcher, scoreSyntheticTranscript } from './synthetic-transcript-match.mjs';

test('exact and orthographic variants still pass', () => {
  for (const text of ['This is a standup test.', 'ＴＨＩＳ is a Stand–Up test!']) {
    assert.deepEqual(scoreSyntheticTranscript(text), { accepted: true, percent: 100 });
  }
});

test('two edits pass, three fail without rounding up to the threshold', () => {
  assert.deepEqual(scoreSyntheticTranscript('Thiz is a standup tezt'), { accepted: true, percent: 90 });
  assert.deepEqual(scoreSyntheticTranscript('Thiz iz a standup tezt'), { accepted: false, percent: 86 });
});

test('empty, unrelated, literal truncated, disparate and overly long text fail', () => {
  for (const text of [
    '', 'We discussed shipment and inventory today.',
    'this is a standup', 'this is a standup tes', 'his is a standup test',
    'this is a long unrelated standup test', 'Lead words: This is a stand up test. Closing words.', 'x'.repeat(600) + ' this is a standup test',
  ]) assert.equal(scoreSyntheticTranscript(text).accepted, false, text);
});

test('only joined final segments may pass, and only after sending EOF', () => {
  const gate = createFinalTranscriptMatcher();
  gate.acceptEvent('interim', 'This is a stand up test!');
  assert.deepEqual(gate.status(true), { accepted: false, percent: 0 });
  gate.acceptEvent('final', 'This is a');
  assert.deepEqual(gate.status(true), { accepted: false, percent: 0 });
  gate.acceptEvent('final', 'stand-up tezt');
  assert.equal(gate.status(false).accepted, false);
  assert.equal(gate.status(true).accepted, true);
  for (const segment of ['x'.repeat(600), 'This is a stand up test!']) gate.acceptEvent('final', segment);
  assert.deepEqual(gate.status(true), { accepted: false, percent: 0 });
});

test('Indonesian has a distinct accepted reference and cutoff', () => {
  assert.deepEqual(scoreSyntheticTranscript('Ini adalah TES rapat harian!', 'id'), { accepted: true, percent: 100 });
  assert.equal(scoreSyntheticTranscript('Ini adala tes rapat harian', 'id').accepted, true);
  assert.equal(scoreSyntheticTranscript('Ini adalah tes rapat', 'id').accepted, false);
  assert.equal(scoreSyntheticTranscript('Ini adalah tes rapat harian', 'en').accepted, false);
  assert.equal(scoreSyntheticTranscript('This is a standup test', 'id').accepted, false);
  assert.equal(scoreSyntheticTranscript('This is a standup test', 'unknown').accepted, false);
});
