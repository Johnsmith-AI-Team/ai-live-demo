#!/usr/bin/env bash
# 打评审交付包：静态导出 + 说明，解压后双击 index.html 即可打开。
#   bash scripts/package.sh   → dist/xiaoxiao-1.5-prototype.zip
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf out dist/pkg
pnpm build
mkdir -p dist/pkg
cp -R out dist/pkg/xiaoxiao-1.5
cp delivery/README.md dist/pkg/xiaoxiao-1.5/README.md
rm -f dist/xiaoxiao-1.5-prototype.zip
(cd dist/pkg && zip -qr -X ../xiaoxiao-1.5-prototype.zip xiaoxiao-1.5 -x "*.DS_Store")
rm -rf dist/pkg
ls -lh dist/xiaoxiao-1.5-prototype.zip
