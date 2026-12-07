#!/usr/bin/env bash
# Внешний планировщик cron-задач Conditera (ТЗ v2.0 §7.11).
# Целевой механизм на проде — pg_cron + Edge Functions; до миграции на Supabase
# этот раннер дергает /api/cron/[job] по расписанию. Запуск: scripts/cron-runner.sh &
# Требует CRON_SECRET и APP_BASE_URL в окружении.

set -u
BASE="${APP_BASE_URL:-http://localhost:3000}"
SECRET="${CRON_SECRET:-}"
if [ -z "$SECRET" ]; then
  echo "cron-runner: CRON_SECRET не задан — стоп" >&2
  exit 1
fi

call_job() { # $1 = job
  curl -s -X POST -H "x-cron-secret: $SECRET" "$BASE/api/cron/$1" | head -c 300
  echo
}

echo "[$(date -Iseconds)] cron-runner запущен против $BASE"

LAST_DIGEST_DAY=""; LAST_BACKUP_DAY=""; LAST_BONUS_DAY=""
while true; do
  NOW="$(date -Iseconds)"
  DAY="$(date +%F)"
  # брошенная корзина — каждый час (в :00 первого часа минуты не важны для MVP)
  call_job abandoned-cart
  # отложенные публикации — каждые 15 минут
  call_job scheduled-posts
  # дайджест — один раз в сутки (целевое время 9:00 MSK задаётся расписанием pg_cron)
  if [ "$LAST_DIGEST_DAY" != "$DAY" ] && [ "$(date +%H)" = "06" ]; then LAST_DIGEST_DAY="$DAY"; call_job digest; fi
  # сгорание бонусов — раз в сутки около полуночи
  if [ "$LAST_BONUS_DAY" != "$DAY" ] && [ "$(date +%H)" = "21" ]; then LAST_BONUS_DAY="$DAY"; call_job bonus-burn; fi
  # backup — раз в сутки около 3:00 MSK
  if [ "$LAST_BACKUP_DAY" != "$DAY" ] && [ "$(date +%H)" = "00" ]; then LAST_BACKUP_DAY="$DAY"; call_job backup; fi
  sleep 900 # 15 минут
done
