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
ffmpeg -nostdin -v error -y -i "$output_dir/gemini-qa.wav" -ac 1 -ar 16000 -f s16le "$output_dir/gemini-qa.raw.pcm"
node "$(dirname "$0")/prepare-synthetic-speech.mjs" "$output_dir/gemini-qa.raw.pcm" "$output_dir/gemini-qa.pcm"
