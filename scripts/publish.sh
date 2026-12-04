#!/usr/bin/env bash
# 工作流调用 prepare / relay / verify / prune。先包、再目录。Pages部署在 relay 与 verify 之间。
# RELAY_URL、RELAY_SSH_TARGET（user@host）由 publish 环境提供，SSH强制命令将根限制到 edu/。
# 离线演练给 LOCAL_RELAY 和 LOCAL_PAGES，HTTP核对地址仍必须指向本机HTTP服务。
set -euo pipefail
source scripts/tools.sh
stage="$repo_root/build/publish"
pages_base=${PAGES_BASE:-https://huverse.github.io/superxd-edu-plugins}
test_args=()
if [[ -n ${LOCAL_RELAY:-} ]]; then
  [[ ${RELAY_URL:?} == http://127.0.0.1:* && $pages_base == http://127.0.0.1:* ]] || exit 1
  test_args=(--test-key)
fi
fetch_optional() {
  local status=0
  run_tool edu_stage.dart fetch "$1" "$2" || status=$?
  [[ $status == 0 || $status == 3 ]] || return "$status"
}
case ${1:?prepare, relay, verify 或 prune} in
  prepare)
    [[ ! -e $stage ]] || { echo '请先清理 build/publish 再开始本次发布' >&2; exit 1; }
    mkdir -p "$stage"
    fetch_optional "${RELAY_URL:?}/v1/app/edu/catalog" "$stage/old.json"
    previous=()
    if [[ -f $stage/old.json ]]; then previous=(--previous "$stage/old.json"); fi
    signing=(--key "${SIGNING_KEY_FILE:-}")
    if [[ -n ${LOCAL_RELAY:-} ]]; then signing=("${test_args[@]}"); fi
    at=$(git show -s --format=%cI HEAD)
    # 将提交时刻转成 UTC Z，避免开发者本机时区改变产物。
    at=$(python3 -I -c 'import datetime,sys; print(datetime.datetime.fromisoformat(sys.argv[1]).astimezone(datetime.timezone.utc).isoformat().replace("+00:00","Z"))' "$at")
    run_tool edu_repository.dart build "$repo_root" "$stage/built" --at "$at" "${signing[@]}" "${previous[@]}"
    if python3 -I -c 'import json,sys; sys.exit(0 if json.load(open(sys.argv[1])).get("empty") else 1)' "$stage/built/state.json"; then
      touch "$stage/skip"
      echo '[EduPublish] action=empty_no_publication'
      exit 0
    fi
    mkdir -p "$stage/site"
    cp -R "$stage/built/edu" "$stage/site/edu"
    changed=$(python3 -I -c 'import json,sys; print(str(json.load(open(sys.argv[1]))["changed"]).lower())' "$stage/built/state.json")
    if [[ $changed == false ]]; then
      run_tool edu_stage.dart hydrate "$stage/site/edu" "$stage/old.json" "$RELAY_URL/v1/app/edu/plugins/" "${test_args[@]}"
      # 中转已更新但Pages失败时，重跑应补齐镜像；成功发布过且两边相同则不发布。
      if run_tool edu_repository.dart verify "$stage/site/edu" "$RELAY_URL/v1/app/edu/catalog" "$RELAY_URL/v1/app/edu/plugins/" "${test_args[@]}" &&
         run_tool edu_repository.dart verify "$stage/site/edu" "$pages_base/edu/catalog.json" "$pages_base/edu/plugins/" "${test_args[@]}"; then
        touch "$stage/skip"
        echo '[EduPublish] action=unchanged'
        exit 0
      fi
      fetch_optional "$pages_base/edu/catalog.json" "$stage/mirror.json"
      if cmp -s "$stage/old.json" "$stage/mirror.json"; then
        fetch_optional "$pages_base/edu/previous.json" "$stage/retain.json"
      elif [[ -f $stage/mirror.json ]]; then cp "$stage/mirror.json" "$stage/retain.json"; fi
    elif [[ -f $stage/old.json ]]; then cp "$stage/old.json" "$stage/retain.json"; fi
    if [[ -f $stage/retain.json ]]; then
      run_tool edu_stage.dart retain "$stage/site/edu" "$stage/retain.json" "$RELAY_URL/v1/app/edu/plugins/" "${test_args[@]}"
    fi
    ;;
  relay)
    [[ ! -f $stage/skip ]] || exit 0
    if [[ -n ${LOCAL_RELAY:-} ]]; then
      mkdir -p "$LOCAL_RELAY/plugins"
      rsync -rt "$stage/site/edu/plugins/" "$LOCAL_RELAY/plugins/"
      cp "$stage/site/edu/catalog.json" "$LOCAL_RELAY/catalog.tmp"
      mv "$LOCAL_RELAY/catalog.tmp" "$LOCAL_RELAY/catalog.json"
    else
      rsync -rt --chmod=D755,F644 "$stage/site/edu/plugins/" "$RELAY_SSH_TARGET:plugins/"
      rsync -t --chmod=F644 "$stage/site/edu/catalog.json" "$RELAY_SSH_TARGET:catalog.json"
    fi
    echo '[EduPublish] action=packages_then_catalog'
    ;;
  verify)
    [[ ! -f $stage/skip ]] || exit 0
    rm -f "$stage/verified"
    run_tool edu_repository.dart verify "$stage/site/edu" "$RELAY_URL/v1/app/edu/catalog" "$RELAY_URL/v1/app/edu/plugins/" "${test_args[@]}"
    run_tool edu_repository.dart verify "$stage/site/edu" "$pages_base/edu/catalog.json" "$pages_base/edu/plugins/" "${test_args[@]}"
    touch "$stage/verified"
    ;;
  prune)
    [[ ! -f $stage/skip ]] || exit 0
    [[ -f $stage/verified ]] || { echo '公网核对未成功，不能清理' >&2; exit 1; }
    if [[ -n ${LOCAL_RELAY:-} ]]; then
      rsync -rt --delete "$stage/site/edu/plugins/" "$LOCAL_RELAY/plugins/"
    else
      rsync -rt --delete --chmod=F644 "$stage/site/edu/plugins/" "$RELAY_SSH_TARGET:plugins/"
    fi
    echo '[EduPublish] action=prune keep=current_and_previous'
    ;;
  *) exit 64;;
esac
