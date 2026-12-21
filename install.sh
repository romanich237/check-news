#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Запустите установщик от root: sudo bash install.sh"
  exit 1
fi

APP_DIR="/opt/check-news"
SERVICE_NAME="check-news"
REPO_URL="${CHECK_NEWS_REPO_URL:-https://github.com/romanich237/check-news.git}"
BRANCH="main"

read_value() {
  local prompt="$1"
  local default_value="${2:-}"
  local result

  if [[ -n "${default_value}" ]]; then
    read -r -p "${prompt} [${default_value}]: " result
    printf '%s' "${result:-${default_value}}"
  else
    read -r -p "${prompt}: " result
    printf '%s' "${result}"
  fi
}

require_value() {
  local value="$1"
  local name="$2"
  if [[ -z "${value}" || "${value}" == *$'\n'* || "${value}" == *$'\r'* ]]; then
    echo "Некорректное значение: ${name}" >&2
    exit 1
  fi
}

if ! command -v git >/dev/null 2>&1 || ! command -v curl >/dev/null 2>&1; then
  apt-get update
  apt-get install -y ca-certificates curl git
fi

if ! command -v node >/dev/null 2>&1 || [[ "$(node -p 'Number(process.versions.node.split(`.`)[0])' 2>/dev/null || echo 0)" -lt 20 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

if [[ -d "${APP_DIR}/.git" ]]; then
  cd "${APP_DIR}"
  if ! git diff --quiet || ! git diff --cached --quiet; then
    echo "Установка остановлена: в ${APP_DIR} есть несохранённые изменения" >&2
    exit 1
  fi
  git fetch origin "${BRANCH}"
  git checkout "${BRANCH}"
  git pull --ff-only origin "${BRANCH}"
elif [[ -e "${APP_DIR}" ]]; then
  if [[ -n "$(find "${APP_DIR}" -mindepth 1 -maxdepth 1 -print -quit 2>/dev/null)" ]]; then
    echo "Установка остановлена: каталог ${APP_DIR} занят и не является Git-репозиторием" >&2
    exit 1
  fi
  git clone --branch "${BRANCH}" --single-branch "${REPO_URL}" "${APP_DIR}"
else
  git clone --branch "${BRANCH}" --single-branch "${REPO_URL}" "${APP_DIR}"
fi

cd "${APP_DIR}"
npm ci --omit=dev

if ! command -v pm2 >/dev/null 2>&1; then
  npm install -g pm2
fi

if [[ ! -f .env ]]; then
  echo
  echo "Настройка Telegram-бота"
  BOT_TOKEN_VALUE="$(read_value 'Токен Telegram-бота')"
  require_value "${BOT_TOKEN_VALUE}" "токен Telegram-бота"

  echo
  echo "Настройка OpenAI-совместимого API"
  AI_BASE_URL_VALUE="$(read_value 'Base URL' 'https://api.openai.com/v1')"
  AI_MODEL_VALUE="$(read_value 'ID модели' 'gpt-4.1-mini')"
  read -r -s -p "Токен API: " AI_API_KEY_VALUE
  echo
  require_value "${AI_BASE_URL_VALUE}" "Base URL"
  require_value "${AI_MODEL_VALUE}" "ID модели"
  require_value "${AI_API_KEY_VALUE}" "токен API"

  echo
  read -r -s -p "Ключ Tavily для поиска в интернете (можно оставить пустым): " TAVILY_API_KEY_VALUE
  echo
  ALLOWED_USER_IDS_VALUE="$(read_value 'Разрешённые Telegram ID через запятую (необязательно)')"

  umask 077
  {
    printf 'BOT_TOKEN=%s\n' "${BOT_TOKEN_VALUE}"
    printf 'AI_API_KEY=%s\n' "${AI_API_KEY_VALUE}"
    printf 'AI_MODEL=%s\n' "${AI_MODEL_VALUE}"
    printf 'AI_BASE_URL=%s\n' "${AI_BASE_URL_VALUE}"
    printf 'TAVILY_API_KEY=%s\n' "${TAVILY_API_KEY_VALUE}"
    printf 'ALLOWED_USER_IDS=%s\n' "${ALLOWED_USER_IDS_VALUE}"
    printf 'MAX_FILE_SIZE_MB=15\n'
  } > .env
  chmod 600 .env
fi

if systemctl list-unit-files "${SERVICE_NAME}.service" >/dev/null 2>&1; then
  systemctl disable --now "${SERVICE_NAME}.service" 2>/dev/null || true
  rm -f "/etc/systemd/system/${SERVICE_NAME}.service"
fi

pm2 delete "${SERVICE_NAME}" >/dev/null 2>&1 || true
pm2 start deploy/ecosystem.config.cjs
pm2 save --force
pm2 startup systemd -u root --hp /root >/dev/null

cat > "/etc/systemd/system/${SERVICE_NAME}-update.service" <<EOF
[Unit]
Description=Check News automatic update
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
WorkingDirectory=${APP_DIR}
ExecStart=${APP_DIR}/deploy/update.sh
EOF

cat > "/etc/systemd/system/${SERVICE_NAME}-update.timer" <<EOF
[Unit]
Description=Check News update timer

[Timer]
OnBootSec=5min
OnUnitActiveSec=15min
RandomizedDelaySec=2min
Persistent=true

[Install]
WantedBy=timers.target
EOF

chmod +x "${APP_DIR}/deploy/update.sh"
systemctl daemon-reload
systemctl enable --now "${SERVICE_NAME}-update.timer"

echo
echo "Установка завершена"
echo "Состояние: pm2 status"
echo "Журнал: pm2 logs ${SERVICE_NAME}"
echo "Автообновление: systemctl status ${SERVICE_NAME}-update.timer"
echo "Конфигурация: ${APP_DIR}/.env"
