import { readFileSync, writeFileSync } from 'node:fs';
import { prepareSpeechFixture, validateSpeechFixture } from './synthetic-speech.mjs';

const [, , input, output] = process.argv;
if (!input || !output) throw new Error('Expected source and destination PCM paths.');
const bytes = prepareSpeechFixture(readFileSync(input));
const { frames, voicedMs } = validateSpeechFixture(bytes);
writeFileSync(output, bytes);
console.log(`Synthetic PCM verified: ${frames} frames at 16 kHz (mono signed 16-bit LE), ${voicedMs} ms above signal threshold`);
