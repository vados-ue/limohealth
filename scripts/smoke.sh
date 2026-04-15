#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3003}"

curl --fail --silent --show-error "$BASE_URL/api/health" >/dev/null
curl --fail --silent --show-error "$BASE_URL/api/summary/week" >/dev/null

echo "Smoke check passed for $BASE_URL"
