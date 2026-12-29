#!/usr/bin/env bash
set -euo pipefail

profile=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
project=$(dirname "$profile")
revision=c2e03f26442ab2e4b9e14c3919a85eede2f86d84
pack=${1:-en-ru-uk}
language=${2:-en}
source_repo=${TINYASR_SOURCE:-https://github.com/dkaraush/tinyasr.git}

if [[ ! "$pack" =~ ^[A-Za-z0-9_-]+$ || ! "$language" =~ ^[A-Za-z0-9_-]+$ ]]; then
  printf 'Usage: bash nanoclaw/enable-voice.sh [model-pack] [language]\n' >&2
  exit 2
fi

for command in git cargo cc gzip ffmpeg; do
  command -v "$command" >/dev/null || { printf 'Install %s first.\n' "$command" >&2; exit 1; }
done

stage=$(mktemp -d "$project/.diario-asr-install.XXXXXX")
trap 'rm -rf -- "$stage"' EXIT
source_dir="$stage/source"
printf 'Downloading the pinned TinyASR engine and %s model.\n' "$pack"
git clone --quiet --filter=blob:none --no-checkout "$source_repo" "$source_dir"
git -C "$source_dir" config http.lowSpeedLimit 1024
git -C "$source_dir" config http.lowSpeedTime 45
git -C "$source_dir" sparse-checkout set --no-cone /Cargo.toml /LICENSE '/src/**' '/include/**' "/models/$pack.tzf.gz" /models/silero_vad.onnx.gz
git -C "$source_dir" checkout --quiet --detach "$revision"
cargo build --offline --manifest-path "$source_dir/Cargo.toml" --release --features c-api
link_flags=(-lm)
if [[ $(uname -s) == Linux ]]; then
  link_flags=(-lpthread -ldl -lm)
fi
cc -O2 -I"$source_dir/include" "$profile/tinyasr.c" "$source_dir/target/release/libtinyasr.a" "${link_flags[@]}" -o "$stage/transcribe"
gzip -dc "$source_dir/models/$pack.tzf.gz" > "$stage/asr.tzf"
gzip -dc "$source_dir/models/silero_vad.onnx.gz" > "$stage/vad.onnx"
"$stage/transcribe" "$stage/asr.tzf" "$stage/vad.onnx" "$language" </dev/null >/dev/null

install_dir="$project/.diario-asr"
mkdir -p "$install_dir"
printf '%s\n' "$language" > "$stage/language"
printf '%s\n' "$(command -v ffmpeg)" > "$stage/ffmpeg"
mv "$stage/transcribe" "$stage/asr.tzf" "$stage/vad.onnx" "$stage/language" "$stage/ffmpeg" "$install_dir/"
printf 'TinyASR ready for %s.\n' "$language"
