#!/usr/bin/env bash
set -euo pipefail

INSTALL_DIR=/opt/limohealth
SERVICE=limohealth
PORT=3003

echo "Updating $SERVICE in $INSTALL_DIR on port $PORT"

sudo mkdir -p "$INSTALL_DIR"
sudo rsync -a \
  --exclude '.git' \
  --exclude 'node_modules' \
  --exclude 'data/*.db' \
  ./ "$INSTALL_DIR"/

cd "$INSTALL_DIR"
sudo mkdir -p data

if [[ ! -f data/.env ]]; then
  sudo cp data/.env.example data/.env
fi

sudo npm install --omit=dev
sudo systemctl daemon-reload
sudo systemctl enable "$SERVICE"
sudo systemctl restart "$SERVICE"
sudo systemctl status "$SERVICE" --no-pager
