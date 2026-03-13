## ADDED Requirements

### Requirement: Plugin manifest
The plugin SHALL have a manifest.json declaring code.ts as the main entry and ui.html as the UI, with networkAccess.allowedDomains including "localhost" and "127.0.0.1".

#### Scenario: Plugin loads in Figma
- **WHEN** the plugin is imported into Figma via manifest.json
- **THEN** Figma SHALL load code.js in the sandbox and render ui.html in the plugin panel

### Requirement: UI-Sandbox bridge
ui.html SHALL establish a WebSocket connection to the relay and bridge messages to code.ts via postMessage. code.ts SHALL process commands and send responses back via postMessage to ui.html for WebSocket transmission.

#### Scenario: Command round-trip
- **WHEN** a COMMAND message arrives via WebSocket in ui.html
- **THEN** ui.html SHALL postMessage it to code.ts, code.ts SHALL execute the command and postMessage the RESPONSE back, and ui.html SHALL send it via WebSocket

### Requirement: Connection status UI
ui.html SHALL display the current connection status (connected/disconnected/reconnecting) and provide a manual reconnect button.

#### Scenario: Connection lost indicator
- **WHEN** the WebSocket connection drops
- **THEN** the UI SHALL show "Disconnected" status and display a "Reconnect" button

### Requirement: Command handler dispatch
code.ts SHALL maintain a registry of command handlers. When a COMMAND message is received, it SHALL dispatch to the appropriate handler based on command type.

#### Scenario: Unknown command handling
- **WHEN** a COMMAND with unrecognized command type is received
- **THEN** code.ts SHALL respond with an ERROR message containing code PARSE_ERROR
