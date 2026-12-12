#!/usr/bin/env bash
# Read-only probe for an explicitly selected Simply staging database.
# Requires Oracle MySQL 8+ client and a locally configured login path.
set -euo pipefail

if [[ $# -ne 1 || ! "$1" =~ ^[A-Za-z0-9_]+$ ]]; then
  printf '%s\n' 'Usage: bash scripts/dev/simply-mysql-probe.sh <staging_database_name>' >&2
  exit 2
fi
database="$1"
if [[ "$database" != *staging* && "$database" != *stage* ]]; then
  printf '%s\n' 'Refusing probe: select a dedicated staging database.' >&2
  exit 2
fi
command -v mysql >/dev/null || { echo 'MySQL client is required.' >&2; exit 2; }

args=(--login-path=vores-kok-staging --protocol=TCP --connect-timeout=8
      --ssl-mode=VERIFY_IDENTITY --default-character-set=utf8mb4
      --database="$database" --batch --skip-column-names)
if [[ -n "${VK_MYSQL_SSL_CA:-}" ]]; then
  [[ -r "$VK_MYSQL_SSL_CA" ]] || { echo 'Configured CA is not readable.' >&2; exit 2; }
  args+=(--ssl-ca="$VK_MYSQL_SSL_CA")
fi

# No DDL, DML, account or privilege changes. No credentials in arguments.
# VERIFY_IDENTITY must succeed; do not retry using weaker TLS settings.
mysql "${args[@]}" <<'SQL'
SELECT 'selected_database', DATABASE();
SELECT 'server_version', VERSION();
SELECT 'database_charset', @@character_set_database;
SELECT 'database_collation', @@collation_database;
SELECT 'session_time_zone', @@session.time_zone;
SELECT 'server_max_connections', @@max_connections;
SELECT 'max_user_connections', @@max_user_connections;
SELECT 'existing_tables', COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE();
SHOW SESSION STATUS LIKE 'Ssl_cipher';
SHOW SESSION STATUS LIKE 'Ssl_version';
SELECT 'unicode_roundtrip', 'æøå — køkken 🍋';
SQL
