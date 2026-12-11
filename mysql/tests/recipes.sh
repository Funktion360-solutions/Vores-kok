#!/usr/bin/env bash
# Run only AFTER identity.sh on the same disposable MySQL test database.
set -euo pipefail
[[ $# -gt 0 ]] || { echo 'Pass a mysql client command.' >&2; exit 2; }
client=("$@")
query() { "${client[@]}" --batch --skip-column-names -e "$1"; }
[[ "$(query 'SELECT DATABASE()')" == vk_test ]] || { echo 'Refusing non-test database' >&2; exit 2; }
[[ "$(query 'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()')" == 5 ]] || { echo 'Expected identity fixture only' >&2; exit 2; }
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
"${client[@]}" < "$root/mysql/drafts/002_recipes.sql"
a=00000000-0000-4000-8000-000000000001
h=00000000-0000-4000-8000-000000000010
other=00000000-0000-4000-8000-000000000011
c=00000000-0000-4000-8000-000000000030
c2=00000000-0000-4000-8000-000000000031
r=00000000-0000-4000-8000-000000000040
r2=00000000-0000-4000-8000-000000000041
i=00000000-0000-4000-8000-000000000050
i2=00000000-0000-4000-8000-000000000051
m=00000000-0000-4000-8000-000000000060
m2=00000000-0000-4000-8000-000000000061
v=00000000-0000-4000-8000-000000000070
v2=00000000-0000-4000-8000-000000000071
query "INSERT INTO households(id,name,created_by,created_at,updated_at) VALUES ('$other','Andet køkken','$a',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)); INSERT INTO categories(id,household_id,name,created_at,updated_at) VALUES ('$c','$h','Aftensmad',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)); INSERT INTO recipes(id,household_id,title,category_id,meal_types,servings,created_at,updated_at) VALUES ('$r','$h','Æblekage','$c',JSON_ARRAY('dessert'),4,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)); INSERT INTO recipe_ingredients(id,recipe_id,household_id,position,quantity,unit_code,name,name_normalized) VALUES ('$i','$r','$h',0,500,'g','Æbler','æbler'); INSERT INTO recipe_steps(id,recipe_id,household_id,position,body,timer_seconds) VALUES ('$i','$r','$h',0,'Bag kagen',1200); INSERT INTO recipe_media(id,recipe_id,household_id,storage_path,mime_type,is_cover,created_at) VALUES ('$m','$r','$h','$h/recipes/$r/cover.jpg','image/jpeg',1,UTC_TIMESTAMP(6)); INSERT INTO recipe_versions(id,recipe_id,household_id,version,snapshot,created_at) VALUES ('$v','$r','$h',1,JSON_OBJECT('title','Æblekage'),UTC_TIMESTAMP(6));"
[[ "$(query 'SELECT COUNT(*) FROM units')" == 23 ]]
[[ "$(query "SELECT title FROM recipes WHERE id='$r'")" == Æblekage ]]
[[ "$(query "SELECT JSON_UNQUOTE(JSON_EXTRACT(snapshot,'$.title')) FROM recipe_versions WHERE id='$v'")" == Æblekage ]]
reject() {
  local error expected="$1" sql="$2"
  if error=$(query "$sql" 2>&1); then echo "Unexpected successful write" >&2; exit 1; fi
  if ! grep -Eq "ERROR ($expected) " <<<"$error"; then printf '%s\n' "$error" >&2; exit 1; fi
}
reject 1062 "INSERT INTO categories(id,household_id,name,created_at,updated_at) VALUES ('$c2','$h','aftensmad',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))"
reject 1452 "INSERT INTO recipes(id,household_id,title,category_id,meal_types,created_at,updated_at) VALUES ('$r2','$other','Ugyldig','$c',JSON_ARRAY(),UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))"
reject 1452 "INSERT INTO recipe_ingredients(id,recipe_id,household_id,position,name,name_normalized) VALUES ('$i2','$r','$other',1,'Salt','salt')"
reject 1062 "INSERT INTO recipe_ingredients(id,recipe_id,household_id,position,name,name_normalized) VALUES ('$i2','$r','$h',0,'Salt','salt')"
reject 3819 "INSERT INTO recipe_ingredients(id,recipe_id,household_id,position,quantity,name,name_normalized) VALUES ('$i2','$r','$h',1,-1,'Salt','salt')"
reject 1062 "INSERT INTO recipe_media(id,recipe_id,household_id,storage_path,mime_type,is_cover,created_at) VALUES ('$m2','$r','$h','$h/recipes/$r/second.jpg','image/jpeg',1,UTC_TIMESTAMP(6))"
reject 1062 "INSERT INTO recipe_versions(id,recipe_id,household_id,version,snapshot,created_at) VALUES ('$v2','$r','$h',1,JSON_OBJECT(),UTC_TIMESTAMP(6))"
reject 1451 "DELETE FROM categories WHERE id='$c'"
query "UPDATE recipes SET category_id=NULL WHERE id='$r' AND household_id='$h'; DELETE FROM categories WHERE id='$c' AND household_id='$h'; DELETE FROM recipes WHERE id='$r' AND household_id='$h';"
[[ "$(query "SELECT COUNT(*) FROM recipe_ingredients WHERE recipe_id='$r'")" == 0 ]]
[[ "$(query "SELECT COUNT(*) FROM recipe_media WHERE recipe_id='$r'")" == 0 ]]
[[ "$(query "SELECT COUNT(*) FROM recipe_versions WHERE recipe_id='$r'")" == 0 ]]
echo 'Recipe schema smoke checks passed (not API authorization tests).'
