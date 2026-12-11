#!/bin/bash
# Non-executing source preparation. Does not install .NET, start an API, sync data or change GitHub.
set -euo pipefail
umask 077
if [[ "${VK_MAMBENO_SOURCE_CONFIRM:-}" != "PRIVATE_PAID_MEMBERSHIP_SOURCE_ONLY" ]]; then
  echo "Explicit private source preparation and active paid membership confirmation required." >&2
  exit 1
fi
root="$HOME/Funktion360"
dest="$root/mambeno-api"
pin="4f1dd551d3c97f64683604efb6e059a4f4f34f44"
if [[ -e "$dest" || -L "$dest" ]]; then
  echo "Destination already exists; no files changed." >&2
  exit 1
fi
mkdir -p "$root"
git clone --no-checkout https://github.com/hera83/Mambeno.git "$dest"
git -C "$dest" checkout --detach "$pin"
git -C "$dest" remote rename origin upstream
# Disable accidental pushes back to upstream.
git -C "$dest" remote set-url --push upstream DISABLED
test "$(git -C "$dest" rev-parse HEAD)" = "$pin"
test -f "$dest/LICENSE.txt"
test -f "$dest/api/api.csproj"
chmod 700 "$dest"
printf 'Pinned upstream source prepared: %s\n' "$pin"
printf 'No server started. No recipes fetched. Original license retained.\n'
if command -v dotnet >/dev/null 2>&1; then
  dotnet --list-sdks
else
  printf '.NET SDK is not installed or not on PATH.\n'
fi
