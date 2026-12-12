#!/usr/bin/env bash
# Run after identity and recipe fixtures, never against Simply.
set -euo pipefail
[[ $# -gt 0 ]] || exit 2
client=("$@")
query() { "${client[@]}" --batch --skip-column-names -e "$1"; }
[[ "$(query 'SELECT DATABASE()')" == vk_test ]] || exit 2
[[ "$(query 'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()')" == 18 ]] || exit 2
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
"${client[@]}" < "$root/mysql/drafts/003_kitchen.sql"
h=00000000-0000-4000-8000-000000000010
other=00000000-0000-4000-8000-000000000011
a=00000000-0000-4000-8000-000000000001
r=00000000-0000-4000-8000-000000000080
plan=00000000-0000-4000-8000-000000000081
bad=00000000-0000-4000-8000-000000000082
l=00000000-0000-4000-8000-000000000083
i=00000000-0000-4000-8000-000000000084
p=00000000-0000-4000-8000-000000000085
stock=00000000-0000-4000-8000-000000000086
query "INSERT INTO recipes(id,household_id,title,meal_types,created_at,updated_at) VALUES ('$r','$h','Testret',JSON_ARRAY(),UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)); INSERT INTO meal_plan_entries(id,household_id,plan_date,recipe_id,created_at,updated_at) VALUES ('$plan','$h','2026-12-12','$r',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)); INSERT INTO shopping_lists(id,household_id,name,created_at,updated_at) VALUES ('$l','$h','Ugens indkøb',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)); INSERT INTO shopping_list_items(id,list_id,household_id,name,name_normalized,quantity,unit_code,source_recipe_ids,created_at,updated_at) VALUES ('$i','$l','$h','Æbler','æbler',500,'g',JSON_ARRAY('$r'),UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)); INSERT INTO pantry_locations(id,household_id,name,kind,created_at) VALUES ('$p','$h','Køleskab','fridge',UTC_TIMESTAMP(6)); INSERT INTO pantry_items(id,household_id,location_id,name,name_normalized,quantity,unit_code,best_before,created_at,updated_at) VALUES ('$stock','$h','$p','Mælk','mælk',1,'l','2026-12-15',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));"
reject() {
  local error expected="$1" sql="$2"
  if error=$(query "$sql" 2>&1); then echo 'Unexpected successful write' >&2; exit 1; fi
  if ! grep -Eq "ERROR ($expected) " <<<"$error"; then printf '%s\n' "$error" >&2; exit 1; fi
}
reject 1452 "INSERT INTO meal_plan_entries(id,household_id,plan_date,recipe_id,created_at,updated_at) VALUES ('$bad','$other','2026-12-12','$r',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))"
reject 3819 "INSERT INTO meal_plan_entries(id,household_id,plan_date,created_at,updated_at) VALUES ('$bad','$h','2026-12-12',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))"
reject 1452 "INSERT INTO shopping_list_items(id,list_id,household_id,name,name_normalized,source_recipe_ids,created_at,updated_at) VALUES ('$bad','$l','$other','Salt','salt',JSON_ARRAY(),UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))"
reject 3819 "UPDATE shopping_list_items SET checked=1 WHERE id='$i'"
reject 3819 "UPDATE shopping_list_items SET quantity=-1 WHERE id='$i'"
reject 3819 "UPDATE shopping_list_items SET source_recipe_ids=JSON_OBJECT() WHERE id='$i'"
reject 1062 "INSERT INTO pantry_locations(id,household_id,name,created_at) VALUES ('$bad','$h',' køleskab ',UTC_TIMESTAMP(6))"
reject 1452 "INSERT INTO pantry_items(id,household_id,location_id,name,name_normalized,created_at,updated_at) VALUES ('$bad','$other','$p','Mel','mel',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))"
reject 1451 "DELETE FROM recipes WHERE id='$r'"
query "UPDATE shopping_list_items SET checked=1,checked_at=UTC_TIMESTAMP(6),checked_by='$a' WHERE id='$i'; UPDATE meal_plan_entries SET title='Testret',recipe_id=NULL WHERE id='$plan'; DELETE FROM recipes WHERE id='$r';"
[[ "$(query "SELECT title FROM meal_plan_entries WHERE id='$plan'")" == Testret ]]
[[ "$(query "SELECT checked FROM shopping_list_items WHERE id='$i'")" == 1 ]]
[[ "$(query "SELECT best_before FROM pantry_items WHERE id='$stock'")" == 2026-12-15 ]]
[[ "$(query 'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()')" == 23 ]]
echo 'Kitchen schema integrity checks passed; API and import parity remain separate.'
