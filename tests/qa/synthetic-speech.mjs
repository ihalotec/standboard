import { Buffer } from 'node:buffer';

const SAMPLE_RATE = 16_000;
const FRAME_BYTES = 2;
export const CHUNK_MS = 100;
const CHUNK_FRAMES = SAMPLE_RATE * CHUNK_MS / 1000;
export const CHUNK_BYTES = CHUNK_FRAMES * FRAME_BYTES;
const LEAD = SAMPLE_RATE * 0.3;
const TAIL = SAMPLE_RATE;
const MAX_FRAMES = SAMPLE_RATE * 5;
const TARGET_PEAK = 19_660; // About 60% full-scale; ample headroom.
const RMS_WINDOW = SAMPLE_RATE / 100; // 10 ms.

function sampleCount(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length % FRAME_BYTES) {
    throw new Error('Expected complete signed 16-bit PCM samples.');
  }
  const frames = bytes.length / FRAME_BYTES;
  if (frames > MAX_FRAMES) throw new Error('Synthetic PCM exceeds five seconds.');
  return frames;
}

function signalShape(bytes) {
  let peak = 0, voiced = 0, first = -1, last = -1;
  for (let offset = 0; offset < bytes.length; offset += RMS_WINDOW * FRAME_BYTES) {
    let squares = 0, samples = 0, energized = 0;
    for (let i = offset; i < Math.min(bytes.length, offset + RMS_WINDOW * FRAME_BYTES); i += FRAME_BYTES) {
      const sample = bytes.readInt16LE(i);
      peak = Math.max(peak, Math.abs(sample));
      squares += sample ** 2;
      if (Math.abs(sample) >= 250) energized++;
      samples++;
    }
    // RMS alone lets a single impulse dominate a window. Require occupied energy too.
    if (samples === RMS_WINDOW && energized >= RMS_WINDOW / 8 && Math.sqrt(squares / samples) >= 350) {
      voiced++;
      if (first < 0) first = offset / FRAME_BYTES;
      last = offset / FRAME_BYTES;
    }
  }
  return { peak, voiced, span: first < 0 ? 0 : last + RMS_WINDOW - first };
}

function requireSpeechLikeSignal({ voiced, span }) {
  if (voiced < 20 || span < SAMPLE_RATE / 2) {
    throw new Error('Synthetic PCM lacks sustained speech-like signal.');
  }
}

export function validateSpeechFixture(bytes) {
  const frames = sampleCount(bytes);
  if (frames % CHUNK_FRAMES || frames < LEAD + SAMPLE_RATE + TAIL) {
    throw new Error('Expected complete 100 ms chunks with bounded speech and quiet padding.');
  }
  const lead = bytes.subarray(0, LEAD * FRAME_BYTES);
  const tail = bytes.subarray(bytes.length - TAIL * FRAME_BYTES);
  if (lead.some(byte => byte !== 0) || tail.some(byte => byte !== 0)) {
    throw new Error('Expected quiet lead and tail.');
  }
  const shape = signalShape(bytes);
  requireSpeechLikeSignal(shape);
  if (shape.peak !== TARGET_PEAK) throw new Error('Synthetic PCM was not normalized.');
  return { frames, voicedMs: shape.voiced * 10 };
}

export function prepareSpeechFixture(input) {
  const frames = sampleCount(input);
  if (frames < SAMPLE_RATE) throw new Error('Expected at least one second of source speech audio.');
  const sourceShape = signalShape(input);
  requireSpeechLikeSignal(sourceShape);
  const outputFrames = Math.ceil((LEAD + frames + TAIL) / CHUNK_FRAMES) * CHUNK_FRAMES;
  if (outputFrames > MAX_FRAMES) throw new Error('Padded synthetic PCM exceeds five seconds.');
  const output = Buffer.alloc(outputFrames * FRAME_BYTES);
  for (let i = 0; i < input.length; i += FRAME_BYTES) {
    const normalized = Math.round(input.readInt16LE(i) * TARGET_PEAK / sourceShape.peak);
    output.writeInt16LE(normalized, i + LEAD * FRAME_BYTES);
  }
  validateSpeechFixture(output);
  return output;
}
