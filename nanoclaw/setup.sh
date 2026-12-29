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
  if [[ -f "$profile_dir/project-tool.ts" ]]; then
    git -C "$staging" apply "$profile_dir/project-tool.patch"
  fi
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

if [[ -f "$profile_dir/project-tool.ts" ]]; then
  cp "$profile_dir/project-tool.ts" "$runtime/container/agent-runner/src/mcp-tools/project.ts"
fi

if [[ "$action" == setup ]]; then
  cd "$runtime"
  exec bash nanoclaw.sh
fi
