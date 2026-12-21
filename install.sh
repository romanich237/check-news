#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Запустите установщик от root: sudo bash install.sh"
  exit 1
fi

APP_DIR="/opt/check-news"
SERVICE_NAME="check-news"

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

if ! command -v node >/dev/null 2>&1 || [[ "$(node -p 'Number(process.versions.node.split(`.`)[0])' 2>/dev/null || echo 0)" -lt 20 ]]; then
  apt-get update
  apt-get install -y ca-certificates curl git
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

mkdir -p "${APP_DIR}"
cp -a . "${APP_DIR}/"
cd "${APP_DIR}"
npm ci --omit=dev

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

cat > "/etc/systemd/system/${SERVICE_NAME}.service" <<EOF
[Unit]
Description=Check News Telegram Bot
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=${APP_DIR}
EnvironmentFile=${APP_DIR}/.env
ExecStart=/usr/bin/node ${APP_DIR}/src/index.js
Restart=always
RestartSec=5
User=root

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable "${SERVICE_NAME}"

systemctl restart "${SERVICE_NAME}"

echo
echo "Установка завершена"
echo "Состояние: systemctl status ${SERVICE_NAME}"
echo "Журнал: journalctl -u ${SERVICE_NAME} -f"
echo "Конфигурация: ${APP_DIR}/.env"
