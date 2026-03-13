## ADDED Requirements

### Requirement: Multi-format export
export_node SHALL accept nodeId, format (PNG/SVG/PDF), and optional scale (default 1, max 4). It SHALL return the exported data as base64.

#### Scenario: PNG export at 2x
- **WHEN** export_node is called with format "PNG" and scale 2
- **THEN** the response SHALL contain base64-encoded PNG at 2x resolution

#### Scenario: SVG export
- **WHEN** export_node is called with format "SVG"
- **THEN** the response SHALL contain the SVG markup as a string

### Requirement: Export size limit
Exports exceeding MAX_EXPORT_SIZE (10MB) SHALL be rejected with an error suggesting lower scale or smaller node selection.

#### Scenario: Oversized export
- **WHEN** the exported data exceeds 10MB
- **THEN** the system SHALL return an error with code "EXPORT_TOO_LARGE" and suggest reducing scale or selecting a smaller subtree
