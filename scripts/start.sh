#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

PORT="${VIBE_DESIGN_PORT:-3055}"
CHANNEL="${VIBE_DESIGN_CHANNEL:-default}"

echo "=== vibe-design ==="
echo "Relay port : $PORT"
echo "Channel    : $CHANNEL"
echo ""

# Check if dist exists
if [ ! -f "$ROOT_DIR/dist/relay/index.js" ] || [ ! -f "$ROOT_DIR/dist/server/index.js" ]; then
  echo "[start] Building project..."
  cd "$ROOT_DIR" && npm run build
fi

# Start relay in background
echo "[start] Starting relay server..."
VIBE_DESIGN_PORT="$PORT" node "$ROOT_DIR/dist/relay/index.js" &
RELAY_PID=$!

# Wait for relay to be ready
echo "[start] Waiting for relay to be ready..."
for i in $(seq 1 20); do
  if curl -sf "http://localhost:$PORT/health" > /dev/null 2>&1; then
    echo "[start] Relay is ready"
    break
  fi
  if [ "$i" -eq 20 ]; then
    echo "[start] ERROR: Relay failed to start"
    kill "$RELAY_PID" 2>/dev/null || true
    exit 1
  fi
  sleep 0.5
done

echo ""
echo "[start] Relay running (PID: $RELAY_PID)"
echo "[start] MCP server available as stdio transport"
echo ""
echo "To use with Claude Code / Cursor, configure:"
echo "  Command: node $ROOT_DIR/dist/server/index.js"
echo "  Transport: stdio"
echo "  Env: VIBE_DESIGN_PORT=$PORT VIBE_DESIGN_CHANNEL=$CHANNEL"
echo ""
echo "To connect Figma plugin:"
echo "  1. Open Figma → Plugins → Development → Import from manifest"
echo "  2. Select: $ROOT_DIR/dist/plugin/manifest.json"
echo "  3. Run the plugin and connect to ws://localhost:$PORT"
echo ""
echo "Press Ctrl+C to stop"

# Trap and cleanup
cleanup() {
  echo ""
  echo "[start] Shutting down..."
  kill "$RELAY_PID" 2>/dev/null || true
  wait "$RELAY_PID" 2>/dev/null || true
  echo "[start] Done"
}
trap cleanup SIGINT SIGTERM EXIT

# Wait for relay process
wait "$RELAY_PID"
