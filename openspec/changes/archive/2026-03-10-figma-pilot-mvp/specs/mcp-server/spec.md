## ADDED Requirements

### Requirement: MCP server initialization
The MCP server SHALL initialize using `@modelcontextprotocol/sdk` with `server.tool()` API, register all 14 tools with Zod schemas, and start a stdio transport.

#### Scenario: Server startup
- **WHEN** the server process starts
- **THEN** it SHALL register 14 tools, connect to the relay via WebSocket, and be discoverable by MCP clients via stdio

### Requirement: Tool registration with Zod schemas
Each MCP tool SHALL have its input parameters validated using Zod schemas. Invalid parameters SHALL return an MCP error before reaching the relay.

#### Scenario: Invalid tool parameters
- **WHEN** an AI client calls a tool with parameters that fail Zod validation
- **THEN** the server SHALL return an MCP error with validation details without sending any message to the relay

### Requirement: WebSocket client transport
The server SHALL maintain a persistent WebSocket connection to the relay. It SHALL correlate outgoing commands with incoming responses by message ID, with configurable timeout.

#### Scenario: Command-response correlation
- **WHEN** the server sends a COMMAND message and receives a RESPONSE with matching requestId
- **THEN** the server SHALL resolve the pending Promise for that command with the response data

#### Scenario: Command timeout
- **WHEN** no response is received within the timeout period
- **THEN** the server SHALL reject the pending Promise with a TIMEOUT error

### Requirement: Reconnection to relay
The server SHALL reconnect to the relay using exponential backoff (1s → 2s → 4s → 8s → 16s → 30s max) when the WebSocket connection is lost. On reconnection, it SHALL re-join its channel.

#### Scenario: Relay connection lost
- **WHEN** the WebSocket connection to the relay drops
- **THEN** the server SHALL reject all pending commands with DISCONNECTED and begin reconnection attempts with exponential backoff
