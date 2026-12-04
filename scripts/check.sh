#!/usr/bin/env bash
# bash scripts/check.sh [已下载的上一份签名目录.json]
set -euo pipefail
source scripts/tools.sh
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
previous=()
if [[ $# == 1 ]]; then previous=(--previous "$(realpath "$1")"); fi
run_tool edu_types.dart --check
cmp types/edu_plugin.d.ts "$tools_dir/types/edu_plugin.d.ts"
run_tool edu_repository.dart check "$repo_root" "$out/check" "${previous[@]}"
