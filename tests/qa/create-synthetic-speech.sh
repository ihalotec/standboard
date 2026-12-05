#!/usr/bin/env bash
set -euo pipefail

output_dir="${1:?pass an output directory}"
mkdir -p "$output_dir"
qa_dir="$(cd -- "$(dirname -- "$0")" && pwd)"
reference() { node -p 'require(process.argv[1])[process.argv[2]]' "$qa_dir/synthetic-utterances.json" "$1"; }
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

prepare en en-us gemini-qa "$(reference en)"
prepare id id gemini-qa-id "$(reference id)"
