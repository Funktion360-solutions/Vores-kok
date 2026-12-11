#!/usr/bin/env bash
# Synthetic data in disposable CI only.
set -euo pipefail
[[ $# -gt 0 ]] || exit 2
client=("$@")
query() { "${client[@]}" --batch --skip-column-names -e "$1"; }
[[ "$(query 'SELECT DATABASE()')" == vk_test ]] || exit 2
[[ "$(query 'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()')" == 23 ]] || exit 2
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
"${client[@]}" < "$root/mysql/drafts/004_commerce.sql"
h=00000000-0000-4000-8000-000000000010
other=00000000-0000-4000-8000-000000000011
i=00000000-0000-4000-8000-000000000084
d=00000000-0000-4000-8000-000000000091
bad=00000000-0000-4000-8000-000000000092
reject() {
  local error expected="$1" sql="$2"
  if error=$(query "$sql" 2>&1); then echo 'Unexpected successful write' >&2; exit 1; fi
  if ! grep -Eq "ERROR ($expected) " <<<"$error"; then printf '%s\n' "$error" >&2; exit 1; fi
}
reject 1452 "INSERT INTO vk_shopping_prices VALUES ('$i','$other','test','Testbutik',1295,UTC_TIMESTAMP(6))"
query "INSERT INTO vk_shopping_prices VALUES ('$i','$h','æbler|500|g','Testbutik',1295,UTC_TIMESTAMP(6)); INSERT INTO vk_commerce_documents(id,household_id,kind,payload,created_at) VALUES ('$d','$h','receipt',JSON_OBJECT('currency','DKK','lines',JSON_ARRAY(JSON_OBJECT('name','Æbler'))),UTC_TIMESTAMP(6)); INSERT INTO vk_offer_cache VALUES ('prej','2026-12-07',UTC_TIMESTAMP(6),NULL);"
reject 3819 "UPDATE vk_shopping_prices SET total_ore=-1 WHERE item_id='$i'"
reject 3819 "INSERT INTO vk_commerce_documents(id,household_id,kind,payload,created_at) VALUES ('$bad','$h','flyer',JSON_ARRAY(),UTC_TIMESTAMP(6))"
reject 3819 "INSERT INTO vk_commerce_documents(id,household_id,kind,payload,created_at) VALUES ('$bad','$h','flyer',JSON_OBJECT('large',REPEAT('a',200001)),UTC_TIMESTAMP(6))"
reject 3819 "INSERT INTO vk_offer_cache VALUES ('unknown','2026-12-07',UTC_TIMESTAMP(6),NULL)"
[[ "$(query "SELECT total_ore FROM vk_shopping_prices WHERE item_id='$i'")" == 1295 ]]
[[ "$(query "SELECT JSON_UNQUOTE(JSON_EXTRACT(payload,'$.currency')) FROM vk_commerce_documents WHERE id='$d'")" == DKK ]]
[[ "$(query 'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()')" == 26 ]]
echo 'Commerce schema integrity checks passed; no receipt save or provider sync API yet.'
