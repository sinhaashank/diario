#!/usr/bin/env bash
set -euo pipefail

profile_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
project_dir=$(dirname "$profile_dir")
runtime="$project_dir/.nanoclaw-runtime"
revision=f2d2ce9aed00612524f0a24acb020076d6375133
source_repo=${2:-https://github.com/qwibitai/nanoclaw.git}
action=${1:-setup}

if [[ "$action" != setup && "$action" != prepare ]]; then
  printf 'Usage: bash nanoclaw/setup.sh [setup|prepare] [NanoClaw git source]\n' >&2
  exit 2
fi

if [[ ! -d "$runtime/.git" ]]; then
  staging=$(mktemp -d "$project_dir/.nanoclaw-install.XXXXXX")
  trap 'rm -rf -- "$staging"' EXIT
  git -C "$staging" init --quiet
  git -C "$staging" remote add origin "$source_repo"
  git -C "$staging" fetch --quiet --depth=1 origin "$revision"
  git -C "$staging" checkout --quiet --detach "$revision"
  git -C "$staging" apply "$profile_dir/runtime.patch"
  if [[ -e "$runtime" ]]; then
    printf 'Cannot install into the existing path %s\n' "$runtime" >&2
    exit 1
  fi
  mv "$staging" "$runtime"
fi

if [[ $(git -C "$runtime" rev-parse HEAD) != "$revision" ]]; then
  printf 'Expected the pinned NanoClaw revision %s in %s\n' "$revision" "$runtime" >&2
  exit 1
fi

{
  git -C "$runtime" show "$revision:container/CLAUDE.md"
  printf '\n\n'
  cat "$profile_dir/instructions.md"
} > "$runtime/container/CLAUDE.md"

if ! git -C "$runtime" apply --reverse --check "$profile_dir/receipt.patch" 2>/dev/null; then
  if ! git -C "$runtime" apply --reverse --check "$profile_dir/diario.patch" 2>/dev/null; then
    if ! git -C "$runtime" apply --reverse --check "$profile_dir/notes.patch" 2>/dev/null; then
      git -C "$runtime" apply "$profile_dir/notes.patch"
    fi
    git -C "$runtime" apply "$profile_dir/diario.patch"
  fi
  git -C "$runtime" apply "$profile_dir/receipt.patch"
fi

if ! git -C "$runtime" apply --reverse --check "$profile_dir/onecli.patch" 2>/dev/null; then
  git -C "$runtime" apply "$profile_dir/onecli.patch"
fi

if ! git -C "$runtime" apply --reverse --check "$profile_dir/providers.patch" 2>/dev/null; then
  if ! git -C "$runtime" apply --reverse --check "$profile_dir/model-setup.patch" 2>/dev/null; then
    git -C "$runtime" apply "$profile_dir/model-setup.patch"
  fi
  git -C "$runtime" apply "$profile_dir/providers.patch"
fi

cp "$profile_dir/project-tool.ts" "$runtime/container/agent-runner/src/mcp-tools/project.ts"
cp "$profile_dir/journal.ts" "$runtime/container/agent-runner/src/mcp-tools/journal.ts"
cp "$profile_dir/voice.ts" "$runtime/src/diario-voice.ts"

if [[ "$action" == setup ]]; then
  cd "$runtime"
  exec bash nanoclaw.sh
fi
