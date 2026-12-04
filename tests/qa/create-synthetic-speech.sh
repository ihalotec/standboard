#!/usr/bin/env bash
set -euo pipefail

output_dir="${1:?pass an output directory}"
mkdir -p "$output_dir"
missing=()
command -v espeak-ng >/dev/null || missing+=(espeak-ng)
command -v ffmpeg >/dev/null || missing+=(ffmpeg)
if (( ${#missing[@]} > 0 )); then
  sudo apt-get update -qq
  sudo apt-get install -y --no-install-recommends "${missing[@]}"
fi

espeak-ng -v en-us -s 145 -w "$output_dir/gemini-qa.wav" 'This is a standup test.'
ffmpeg -nostdin -v error -y -i "$output_dir/gemini-qa.wav" -ac 1 -ar 16000 -f s16le "$output_dir/gemini-qa.pcm"
node --input-type=module - "$output_dir/gemini-qa.pcm" <<'NODE'
import { readFileSync } from 'node:fs';

const bytes = readFileSync(process.argv[2]);
const frames = bytes.length / 2;
if (!Number.isInteger(frames) || frames < 16_000 || frames > 80_000) {
  throw new Error('Expected 1–5 seconds of 16 kHz mono signed 16-bit PCM');
}
let signal = false;
for (let i = 0; i < bytes.length; i += 2) {
  if (Math.abs(bytes.readInt16LE(i)) > 100) { signal = true; break; }
}
if (!signal) throw new Error('Synthetic PCM does not contain audible signal');
console.log(`Synthetic PCM verified: ${frames} frames at 16 kHz (mono signed 16-bit LE)`);
NODE
