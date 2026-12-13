#!/usr/bin/env bash
# Synthetic integration tests. Only run against a freshly created disposable
# database named vk_test. Pass mysql client command as positional arguments.
# Example: bash mysql/tests/identity.sh mysql --login-path=local --database=vk_test
set -euo pipefail
[[ $# -gt 0 ]] || { echo 'Pass a mysql client command.' >&2; exit 2; }
client=("$@")
query() { "${client[@]}" --batch --skip-column-names -e "$1"; }
[[ "$(query 'SELECT DATABASE()')" == vk_test ]] || { echo 'Refusing non-test database' >&2; exit 2; }
[[ "$(query 'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()')" == 0 ]] || { echo 'Refusing nonempty database' >&2; exit 2; }
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
"${client[@]}" < "$root/mysql/drafts/001_identity_households.sql"
a=00000000-0000-4000-8000-000000000001
b=00000000-0000-4000-8000-000000000002
h=00000000-0000-4000-8000-000000000010
i=00000000-0000-4000-8000-000000000020
j=00000000-0000-4000-8000-000000000021
missing=00000000-0000-4000-8000-000000000099
query "INSERT INTO profiles(id,display_name,created_at,updated_at) VALUES ('$a','Åse',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)),('$b','Børge',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)); INSERT INTO households(id,name,created_by,created_at,updated_at) VALUES ('$h','Køkkenet','$a',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)); INSERT INTO household_members(household_id,user_id,role,joined_at) VALUES ('$h','$a','owner',UTC_TIMESTAMP(6)),('$h','$b','viewer',UTC_TIMESTAMP(6)); INSERT INTO identity_links(issuer,subject,user_id,linked_at) VALUES ('https://issuer.example.invalid','SubjectA','$a',UTC_TIMESTAMP(6)),('https://issuer.example.invalid','subjecta','$b',UTC_TIMESTAMP(6)); INSERT INTO household_invites(id,household_id,role,token_hash,created_at,expires_at) VALUES ('$i','$h','member',REPEAT('a',64),UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)+INTERVAL 1 DAY);"
[[ "$(query "SELECT COUNT(*) FROM household_members WHERE household_id='$h'")" == 2 ]]
[[ "$(query "SELECT display_name FROM profiles WHERE id='$a'")" == Åse ]]
[[ "$(query "SELECT COUNT(*) FROM identity_links")" == 2 ]]
reject() {
  local error expected="$1" sql="$2"
  if error=$(query "$sql" 2>&1); then echo "Unexpected successful write" >&2; exit 1; fi
  if ! grep -Eq "ERROR ($expected) " <<<"$error"; then printf '%s\n' "$error" >&2; exit 1; fi
}
reject 1062 "INSERT INTO identity_links VALUES ('https://issuer.example.invalid','SubjectA','$b',UTC_TIMESTAMP(6))"
reject 1452 "INSERT INTO household_members(household_id,user_id,role,joined_at) VALUES ('$missing','$b','member',UTC_TIMESTAMP(6))"
reject 1062 "INSERT INTO household_members(household_id,user_id,role,joined_at) VALUES ('$h','$a','viewer',UTC_TIMESTAMP(6))"
reject '3819|1265|1366' "INSERT INTO household_invites(id,household_id,role,token_hash,created_at,expires_at) VALUES ('$j','$h','owner',REPEAT('b',64),UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)+INTERVAL 1 DAY)"
reject 3819 "INSERT INTO household_invites(id,household_id,role,token_hash,created_at,expires_at) VALUES ('$j','$h','member',REPEAT('b',64),UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)-INTERVAL 1 DAY)"
reject 1062 "INSERT INTO household_invites(id,household_id,role,token_hash,created_at,expires_at) VALUES ('$j','$h','member',REPEAT('a',64),UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)+INTERVAL 1 DAY)"
reject 1451 "DELETE FROM profiles WHERE id='$a'"
echo 'Identity schema smoke checks passed (not API authorization tests).'
