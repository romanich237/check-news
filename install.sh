#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Запустите установщик от root: sudo bash install.sh"
  exit 1
fi

APP_DIR="/opt/check-news"
SERVICE_NAME="check-news"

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
  cp .env.example .env
  chmod 600 .env
  echo "Заполните ${APP_DIR}/.env и повторно запустите: systemctl restart ${SERVICE_NAME}"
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

if grep -Eq '^BOT_TOKEN=.+$' .env 2>/dev/null; then
  systemctl restart "${SERVICE_NAME}"
fi

echo "Установка завершена. Конфигурация: ${APP_DIR}/.env"
