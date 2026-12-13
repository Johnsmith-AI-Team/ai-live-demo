#!/usr/bin/env bash
# 一键更新线上 demo（GitHub Pages）：
#   bash scripts/deploy-pages.sh            # 发布最新一次提交（HEAD）
#   bash scripts/deploy-pages.sh <提交>      # 发布指定提交，比如 bf4b4b1
#   bash scripts/deploy-pages.sh --site-only # 只更新页面，不推源码到 main
#
# 源码推到所有远程仓库（origin 是 GitHub，gitlab 是公司 git.johnsmith.cn），页面只推 origin 的 gh-pages。
# 默认推到 main；某个远程要推别的分支：git config remote.<远程>.deployBranch <分支>。
# 打包好的页面也可以推一份到别的远程：git config remote.<远程>.siteBranch <分支>（公司 GitLab 是 site，拉下来直接打开 index.html）。
#
# 只发布已经提交的内容：在临时目录里按提交重新打包，不动本目录的 out/、dist/，没提交的改动不会上线。
# 依赖大仓库里的 packages/ts/*（package.json 里的 link:），所以要在大仓库的 tools/ 下运行。
# 流程：打包 → 源码推到各远程的 main → 页面强推到 origin 的 gh-pages → 等线上 version.txt 变成这次的提交。
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$(pwd)
MONO=$(cd ../.. && pwd)

SITE_ONLY=0; REF=HEAD
for a in "$@"; do
  case "$a" in
    --site-only) SITE_ONLY=1 ;;
    -h|--help) sed -n 2,12p "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) REF="$a" ;;
  esac
done

REMOTE=$(git remote get-url origin 2>/dev/null || true)
[ -n "$REMOTE" ] || { echo "没有 origin 远程仓库：git remote add origin git@github.com:<账号>/<仓库>.git"; exit 1; }
[ -d "$MONO/packages/ts" ] || { echo "找不到 $MONO/packages/ts，请在大仓库的 tools/ 下运行"; exit 1; }
[ -d node_modules ] || { echo "还没装依赖，先运行 pnpm install"; exit 1; }
# 临时目录里的 git 也用本仓库的 SSH 设置（公司 GitLab 要用单独的密钥）
# 网络不好时别一直挂着：连不上 20 秒放弃，传输中断 2 分钟放弃
SSHCMD=$(git config --get core.sshCommand || echo ssh)
export GIT_SSH_COMMAND="$SSHCMD -o ConnectTimeout=20 -o ServerAliveInterval=15 -o ServerAliveCountMax=8"

SHA=$(git rev-parse --short "$REF^{commit}")
SUBJ=$(git log -1 --format=%s "$SHA")
# git@github.com:Owner/repo.git 或 https://github.com/Owner/repo → https://owner.github.io/repo/
SLUG=$(echo "$REMOTE" | sed -E 's#^(git@github\.com:|https://github\.com/)##; s#\.git$##')
OWNER=$(echo "${SLUG%%/*}" | tr '[:upper:]' '[:lower:]'); REPO=${SLUG#*/}
URL="https://$OWNER.github.io/$REPO/"

echo "▸ 发布 $SHA  $SUBJ"
if [ -n "$(git status --porcelain)" ]; then echo "  （本目录有没提交的改动，这次不会带上）"; fi

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
# 还原「大仓库/tools/原型」的相对位置，link:../../packages 才能找到
mkdir -p "$TMP/tools/proto"
ln -s "$MONO/packages" "$TMP/packages"
ln -s "$ROOT/node_modules" "$TMP/tools/proto/node_modules"
git archive "$SHA" | tar -x -C "$TMP/tools/proto"

echo "▸ 打包"
(cd "$TMP/tools/proto" && ./node_modules/.bin/next build --webpack >"$TMP/build.log" 2>&1) || { tail -30 "$TMP/build.log"; echo "打包失败"; exit 1; }
OUT="$TMP/tools/proto/out"
touch "$OUT/.nojekyll"           # 不让 GitHub Pages 用 Jekyll 处理，否则 _next 目录会被忽略
echo "$SHA" >"$OUT/version.txt"   # 线上版本号，下面用它确认已经生效
cp "$TMP/tools/proto/delivery/README.md" "$OUT/README.md"   # 打开方式和演示面板说明

if [ "$SITE_ONLY" = 0 ]; then
  for R in $(git remote); do
    BR=$(git config --get "remote.$R.deployBranch" || echo main)
    echo "▸ 源码推到 $R 的 $BR"
    git push -q "$R" "$SHA:refs/heads/$BR" || echo "  $R 的 $BR 没推上去（看上面 git 的报错：没权限，或远程有别人的新提交），先继续"
  done
fi

echo "▸ 页面推到 origin 的 gh-pages"
(
  cd "$OUT"
  git init -q -b gh-pages
  # 接在已有的页面提交后面、不强推，拉过页面分支的人 git pull 就能更新。
  # 只拉最新一个提交，先从国内的公司 GitLab 拉（GitHub 经常很慢），对不上再从 GitHub 拉；拉不到就停下，不新建分支。
  if ! LS=$(git ls-remote "$REMOTE" refs/heads/gh-pages); then echo "  连不上 GitHub，稍后再试"; exit 1; fi
  PARENT=${LS%%$'\t'*}
  if [ -n "$PARENT" ]; then
    GOT=""
    for R in $(git -C "$ROOT" remote); do
      SB=$(git -C "$ROOT" config --get "remote.$R.siteBranch" || true)
      [ -n "$SB" ] || continue
      if git fetch -q --depth=1 "$(git -C "$ROOT" remote get-url "$R")" "$SB" 2>/dev/null && [ "$(git rev-parse FETCH_HEAD)" = "$PARENT" ]; then GOT=1; break; fi
    done
    if [ -z "$GOT" ]; then
      git fetch -q --depth=1 "$REMOTE" gh-pages || { echo "  拉不到现有的页面分支（网络不好？），这次先停下，稍后再试"; exit 1; }
    fi
    git reset -q --soft FETCH_HEAD
  fi
  git add -A
  git -c commit.gpgsign=false commit -q --allow-empty -m "deploy: $SHA $SUBJ"
  git push -q "$REMOTE" HEAD:refs/heads/gh-pages || { echo "  页面没推到 GitHub（网络不好，或刚好有人也在发布），稍后再试"; exit 1; }
  for R in $(git -C "$ROOT" remote); do
    SB=$(git -C "$ROOT" config --get "remote.$R.siteBranch" || true)
    [ -n "$SB" ] || continue
    echo "▸ 页面推到 $R 的 $SB"
    git push -q "$(git -C "$ROOT" remote get-url "$R")" "HEAD:refs/heads/$SB" || echo "  $R 的 $SB 没推上去，先继续"
  done
)

echo "▸ 等线上生效（一般 1 分钟内）"
for _ in $(seq 1 36); do
  if [ "$(curl -fsS "${URL}version.txt?t=$(date +%s)" 2>/dev/null | tr -d '[:space:]')" = "$SHA" ]; then
    echo "✓ 已上线：$URL"; exit 0
  fi
  sleep 5
done
echo "已推送，线上还没刷新，稍后打开看看：$URL（GitHub 那边可能还在部署）"
