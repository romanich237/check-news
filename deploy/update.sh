#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/opt/check-news"
PROCESS_NAME="check-news"
BRANCH="main"

cd "${APP_DIR}"

if [[ ! -d .git ]]; then
  echo "Автообновление пропущено: ${APP_DIR} не является Git-репозиторием"
  exit 0
fi

git fetch --quiet origin "${BRANCH}"

LOCAL_COMMIT="$(git rev-parse HEAD)"
REMOTE_COMMIT="$(git rev-parse "origin/${BRANCH}")"

if [[ "${LOCAL_COMMIT}" == "${REMOTE_COMMIT}" ]]; then
  echo "Установлена актуальная версия: ${LOCAL_COMMIT:0:7}"
  exit 0
fi

if ! git diff --quiet || ! git diff --cached --quiet; then
  echo "Автообновление остановлено: найдены несохранённые локальные изменения" >&2
  exit 1
fi

if ! git merge-base --is-ancestor "${LOCAL_COMMIT}" "${REMOTE_COMMIT}"; then
  echo "Автообновление остановлено: локальная ветка содержит несовместимые изменения" >&2
  exit 1
fi

echo "Найдено обновление ${LOCAL_COMMIT:0:7} -> ${REMOTE_COMMIT:0:7}"

CHECK_DIR="$(mktemp -d /tmp/check-news-update.XXXXXX)"
cleanup() {
  git worktree remove --force "${CHECK_DIR}" >/dev/null 2>&1 || true
}
trap cleanup EXIT

git worktree add --quiet --detach "${CHECK_DIR}" "${REMOTE_COMMIT}"
(
  cd "${CHECK_DIR}"
  npm ci --omit=dev
  npm run check
)

git pull --ff-only origin "${BRANCH}"
npm ci --omit=dev

if pm2 describe "${PROCESS_NAME}" >/dev/null 2>&1; then
  pm2 restart "${PROCESS_NAME}" --update-env
else
  pm2 start deploy/ecosystem.config.cjs
fi

pm2 save --force
echo "Обновление установлено: ${REMOTE_COMMIT:0:7}"
