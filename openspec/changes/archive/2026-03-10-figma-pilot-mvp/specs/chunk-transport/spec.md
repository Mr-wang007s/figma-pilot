## ADDED Requirements

### Requirement: Automatic chunking
When a RESPONSE payload exceeds MAX_CHUNK_SIZE (512KB), the sender SHALL split it into CHUNK messages, each containing chunkIndex, totalChunks, and a base64 segment.

#### Scenario: Response split into chunks
- **WHEN** a response payload is 1.5MB (base64)
- **THEN** the sender SHALL emit 3 CHUNK messages (512KB each) with sequential chunkIndex values and matching requestId

### Requirement: Chunk reassembly
The receiver SHALL collect all CHUNK messages for a requestId and reassemble them in order once totalChunks are received. If any chunk is missing after timeout, it SHALL return CHUNK_ERROR.

#### Scenario: Successful reassembly
- **WHEN** all 3 chunks for requestId "abc" arrive
- **THEN** the receiver SHALL concatenate them by chunkIndex order and deliver the complete payload

#### Scenario: Missing chunk timeout
- **WHEN** chunk 2 of 3 does not arrive within 30 seconds
- **THEN** the receiver SHALL reject the request with CHUNK_ERROR and discard the partial chunks

### Requirement: Progress reporting
For long-running operations (batch_design, export_node), the plugin SHALL send PROGRESS messages with current/total counts. The MCP server MAY use these for logging but SHALL NOT expose them as tool output.

#### Scenario: Batch design progress
- **WHEN** batch_design is processing 20 operations
- **THEN** the plugin SHALL send PROGRESS messages approximately every 5 operations with current and total counts
