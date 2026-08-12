#!/bin/bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
API="$ROOT/TheCurrentCurrent.Api"
OUT="$ROOT/publish"
ZIP="$ROOT/publish.zip"

echo "==> Building frontend..."
# Has to run before dotnet: vite empties wwwroot and renames the hashed bundle, and MSBuild
# globs wwwroot at evaluation time — a client build started from inside MSBuild comes too late.
cd "$ROOT/the-current-current-client"
npm run build

echo "==> Publishing API..."
cd "$API"
dotnet publish -c Release -r win-x64 --self-contained true -o "$OUT" -p:SkipClientBuild=true

echo "==> Zipping publish output..."
rm -f "$ZIP"
cd "$ROOT"
zip -r publish.zip publish/

echo ""
echo "Done. Deploy publish.zip to your Windows server."
echo "On the server, unzip and run: dotnet TheCurrentCurrent.Api.dll"
