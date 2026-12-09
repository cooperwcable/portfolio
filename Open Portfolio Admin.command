#!/bin/bash
# Double-click this file to open your portfolio admin.
cd "$(dirname "$0")"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js isn't installed. Get it from https://nodejs.org (the LTS version), then double-click this file again."
  read -r -p "Press Return to close."
  exit 1
fi
(sleep 1 && open "http://localhost:4321/admin/") &
node admin/server.js
