## ADDED Requirements

### Requirement: Message envelope types
The system SHALL define message types: COMMAND, RESPONSE, ERROR, HEARTBEAT, CHUNK, CHANNEL, PROGRESS. Each message SHALL contain id (UUID v4), type, channelId, and timestamp fields.

#### Scenario: Valid command message
- **WHEN** MCP server sends a command to the plugin
- **THEN** the message SHALL have type "COMMAND", a unique UUID id, channelId, timestamp, command name, and params object

#### Scenario: Valid response message
- **WHEN** plugin responds to a command
- **THEN** the message SHALL have type "RESPONSE", requestId matching the command id, success boolean, and optional data/error fields

### Requirement: Error codes
The system SHALL define error codes: DISCONNECTED, TIMEOUT, FIGMA_ERROR, NOT_FOUND, CHUNK_ERROR, PARSE_ERROR, INVALID_PARAMS, INTERNAL_ERROR.

#### Scenario: Figma API error wrapping
- **WHEN** a Figma API call throws an error
- **THEN** the error SHALL be wrapped with code "FIGMA_ERROR" and include the original error message in details

### Requirement: Command type enumeration
The system SHALL enumerate all valid command types corresponding to the 14 MCP tools: BATCH_DESIGN, BATCH_GET, GET_SCREENSHOT, SNAPSHOT_LAYOUT, GET_EDITOR_STATE, GET_VARIABLES, SET_VARIABLES, GET_LOCAL_STYLES, GET_LOCAL_COMPONENTS, FIND_EMPTY_SPACE, SEARCH_UNIQUE_PROPERTIES, REPLACE_MATCHING_PROPERTIES, EXPORT_NODE, SET_VIEWPORT.

#### Scenario: Unknown command rejection
- **WHEN** a message with an unrecognized command type is received
- **THEN** the system SHALL respond with PARSE_ERROR and a descriptive message

### Requirement: Shared constants
The system SHALL define constants: DEFAULT_TIMEOUT (30000ms), EXPORT_TIMEOUT (120000ms), MAX_CHUNK_SIZE (512KB), MAX_EXPORT_SIZE (10MB), MAX_BATCH_OPERATIONS (25), DEFAULT_READ_DEPTH (1), MAX_READ_DEPTH (10), HEARTBEAT_INTERVAL (15000ms), DEFAULT_RELAY_PORT (3055).

#### Scenario: Timeout values used consistently
- **WHEN** a command is sent without explicit timeout
- **THEN** DEFAULT_TIMEOUT (30s) SHALL be used, except for export operations which SHALL use EXPORT_TIMEOUT (120s)
