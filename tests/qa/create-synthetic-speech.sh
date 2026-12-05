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

prepare() {
  local locale="$1" voice="$2" stem="$3" sentence="$4"
  printf 'Generating synthetic transcription fixture: %s\n' "$locale"
  espeak-ng -v "$voice" -s 145 -w "$output_dir/$stem.wav" "$sentence"
  ffmpeg -nostdin -v error -y -i "$output_dir/$stem.wav" -ac 1 -ar 16000 -f s16le "$output_dir/$stem.raw.pcm"
  node "$(dirname "$0")/prepare-synthetic-speech.mjs" "$output_dir/$stem.raw.pcm" "$output_dir/$stem.pcm"
}

prepare en en-us gemini-qa 'This is a standup test.'
prepare id id gemini-qa-id 'Ini adalah tes rapat harian.'
