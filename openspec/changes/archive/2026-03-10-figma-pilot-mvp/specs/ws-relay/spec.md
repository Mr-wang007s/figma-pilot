## ADDED Requirements

### Requirement: HTTP and WebSocket server
The relay SHALL start an HTTP server on a configurable port (default 3055) that upgrades connections to WebSocket. It SHALL expose a GET /health endpoint returning 200.

#### Scenario: Health check
- **WHEN** an HTTP GET request is made to /health
- **THEN** the relay SHALL respond with 200 OK and a JSON body containing status and uptime

### Requirement: Channel management
The relay SHALL support channel-based routing. Clients JOIN a channel by channelId. Messages SHALL only be routed to other clients in the same channel. A client can be in exactly one channel at a time.

#### Scenario: Channel join
- **WHEN** a client sends a CHANNEL message with action "join" and a channelId
- **THEN** the relay SHALL add the client to that channel and confirm with a CHANNEL response

#### Scenario: Cross-channel isolation
- **WHEN** client A in channel "ch1" sends a COMMAND message
- **THEN** the message SHALL only be forwarded to other clients in "ch1", never to clients in "ch2"

### Requirement: Heartbeat detection
The relay SHALL send ping frames every 15 seconds. If a client does not respond with pong within 30 seconds, the relay SHALL terminate that client's connection.

#### Scenario: Stale client detection
- **WHEN** a client fails to respond to 2 consecutive pings
- **THEN** the relay SHALL close the connection and remove the client from its channel

### Requirement: Message routing
The relay SHALL forward COMMAND messages from server-role clients to plugin-role clients in the same channel, and RESPONSE/CHUNK/PROGRESS messages from plugin-role to server-role clients.

#### Scenario: Bidirectional routing
- **WHEN** a server sends a COMMAND in channel "ch1"
- **THEN** the relay SHALL forward it to the plugin in "ch1", and when the plugin sends a RESPONSE, forward it back to the server
