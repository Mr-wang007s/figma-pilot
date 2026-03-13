## ADDED Requirements

### Requirement: Node screenshot capture
get_screenshot SHALL accept a nodeId and return a PNG screenshot as base64 string. If the encoded size exceeds MAX_CHUNK_SIZE, it SHALL be sent via CHUNK messages.

#### Scenario: Small screenshot
- **WHEN** get_screenshot is called for a small node (output < 512KB)
- **THEN** the response SHALL contain the base64 PNG in the data field directly

#### Scenario: Large screenshot chunked
- **WHEN** the screenshot base64 exceeds 512KB
- **THEN** the plugin SHALL send multiple CHUNK messages followed by a final RESPONSE indicating chunk count

### Requirement: Layout analysis
snapshot_layout SHALL accept a nodeId and analyze the layout structure of that subtree. It SHALL return node positions, sizes, auto-layout configuration, and constraint information.

#### Scenario: Auto-layout frame analysis
- **WHEN** snapshot_layout is called on a frame with auto-layout
- **THEN** the response SHALL include layoutMode, primaryAxisSizingMode, counterAxisSizingMode, itemSpacing, and padding values

### Requirement: Problem detection
snapshot_layout SHALL accept a problemsOnly flag (default false). When true, it SHALL only return nodes with detected layout issues: overlap, clipping, misalignment, or content overflow.

#### Scenario: Detect overlapping siblings
- **WHEN** problemsOnly is true and two sibling nodes overlap by more than 1px
- **THEN** the response SHALL include both nodes with problem type "overlap" and the overlap amount
