#!/usr/bin/env bash
# 固定 ICU 76.1 与源码哈希，CI 和复现发布时使用。安装到 .tools/icu，不改系统 ICU。
set -euo pipefail
prefix="$PWD/.tools/icu"
if [[ -x $prefix/bin/uconv ]]; then "$prefix/bin/uconv" -V; exit 0; fi
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
curl -fL --max-time 120 https://github.com/unicode-org/icu/releases/download/release-76-1/icu4c-76_1-src.tgz -o "$build/icu.tgz"
echo 'dfacb46bfe4747410472ce3e1144bf28a102feeaa4e3875bac9b4c6cf30f4f3e  '"$build/icu.tgz" | sha256sum -c -
tar -xzf "$build/icu.tgz" -C "$build"
(cd "$build/icu/source" && ./configure --prefix="$prefix" --disable-tests --disable-samples --disable-shared --enable-static && make -j2 && make install)
"$prefix/bin/uconv" -V
