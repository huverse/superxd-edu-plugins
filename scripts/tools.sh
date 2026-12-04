#!/usr/bin/env bash
# 从适配仓库根目录 source。本机可用 SUPERXD_TOOLS 指定已 checkout 的工具仓库。
set -euo pipefail
repo_root=$(pwd)
tool_commit=$(cat superxd.commit)
[[ $tool_commit =~ ^[0-9a-f]{40}$ ]] || { echo 'superxd.commit 必须为40位提交号' >&2; exit 1; }
tools_dir=${SUPERXD_TOOLS:-$repo_root/.tools/SuperXD}
if [[ ! -d $tools_dir/.git ]]; then
  git init "$tools_dir"
  git -C "$tools_dir" remote add origin https://github.com/huverse/SuperXD.git
  git -C "$tools_dir" fetch --depth=1 origin "$tool_commit"
  git -C "$tools_dir" checkout --detach FETCH_HEAD
fi
[[ $(git -C "$tools_dir" rev-parse HEAD) == "$tool_commit" ]] || { echo '工具提交和 superxd.commit 不一致' >&2; exit 1; }
export PUB_HOSTED_URL=https://pub.dev
run_tool() { (cd "$tools_dir" && dart run "tool/$1" "${@:2}"); }
