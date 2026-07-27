#!/bin/bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
API="$ROOT/TheCurrentCurrent.Api"
OUT="$ROOT/publish"
ZIP="$ROOT/publish.zip"

echo "==> Publishing (builds frontend + API)..."
cd "$API"
dotnet publish -c Release -r win-x64 --self-contained true -o "$OUT"

echo "==> Zipping publish output..."
rm -f "$ZIP"
cd "$ROOT"
zip -r publish.zip publish/

echo ""
echo "Done. Deploy publish.zip to your Windows server."
echo "On the server, unzip and run: dotnet TheCurrentCurrent.Api.dll"
