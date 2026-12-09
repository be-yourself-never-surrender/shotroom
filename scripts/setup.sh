#!/usr/bin/env bash
set -euo pipefail

echo "=== Shotroom Open-Source Studio Setup ==="

if command -v yarn >/dev/null 2>&1; then
  PKG_MGR="yarn"
elif command -v npm >/dev/null 2>&1; then
  PKG_MGR="npm"
else
  echo "Error: Node.js (npm or yarn) is required." >&2
  exit 1
fi

echo "Installing dependencies using ${PKG_MGR}..."
if [ "$PKG_MGR" = "yarn" ]; then
  yarn install --frozen-lockfile || yarn install
  yarn typecheck
  yarn build
else
  npm install
  npm run typecheck
  npm run build
fi

echo ""
echo "Build complete! Start production server with:"
echo "  node server/index.mjs"
echo "Or start local dev studio with:"
echo "  ${PKG_MGR} dev"
