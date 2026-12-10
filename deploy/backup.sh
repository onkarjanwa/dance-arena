#!/bin/sh
# Nightly Postgres dump with rotation. Runs inside the postgres image (see compose.prod.yaml).
set -eu
dump() {
  day=$(date -u +%F)
  pg_dump -h db -U dance -d dance --no-owner | gzip > "/backups/daily-$day.sql.gz.tmp"
  mv "/backups/daily-$day.sql.gz.tmp" "/backups/daily-$day.sql.gz"
  [ "$(date -u +%u)" = "7" ] && cp "/backups/daily-$day.sql.gz" "/backups/weekly-$day.sql.gz"
  ls -1t /backups/daily-*.sql.gz 2>/dev/null | tail -n +15 | xargs -r rm -f
  ls -1t /backups/weekly-*.sql.gz 2>/dev/null | tail -n +9 | xargs -r rm -f
  echo "backup written: daily-$day.sql.gz"
}
[ "${1:-}" = "now" ] && { dump; exit 0; }
while true; do
  now=$(date -u +%s)
  next=$(date -u -d "$(date -u +%F) 03:00" +%s 2>/dev/null || echo $((now + 86400)))
  [ "$next" -le "$now" ] && next=$((next + 86400))
  sleep $((next - now))
  dump || echo "backup failed" >&2
done
