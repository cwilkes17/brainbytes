#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Building frontend..."
npm --prefix "$ROOT_DIR/web" install
npm --prefix "$ROOT_DIR/web" run build

echo "Starting BrainBytes server on http://localhost:8080 ..."
cd "$ROOT_DIR"
go run .
