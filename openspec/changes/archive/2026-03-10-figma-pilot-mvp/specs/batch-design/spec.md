## ADDED Requirements

### Requirement: DSL parsing
The batch_design tool SHALL accept an operations string containing one operation per line. Each operation SHALL follow the format: `[binding=]OP(args)` where OP is one of I, U, R, M, D, C, IMG.

#### Scenario: Parse insert operation
- **WHEN** the DSL contains `frame1=I(body, {type: "FRAME", width: 400, height: 300})`
- **THEN** the parser SHALL produce an Insert operation with parentRef "body", props {type: "FRAME", width: 400, height: 300}, and binding "frame1"

#### Scenario: Parse syntax error
- **WHEN** the DSL contains an invalid line like `X(node1)`
- **THEN** the parser SHALL return a PARSE_ERROR with the line number and descriptive message

### Requirement: Binding references
Bindings created by operations (e.g., `frame1=I(...)`) SHALL be resolvable by subsequent operations in the same batch. The special binding `body` SHALL refer to the current page root.

#### Scenario: Cross-operation binding
- **WHEN** operation 1 creates `frame1=I(body, {...})` and operation 2 uses `I(frame1, {...})`
- **THEN** operation 2 SHALL insert into the node created by operation 1

### Requirement: Operation execution
Each operation type SHALL map to Figma API calls: I→createXXX+setProps, U→setProps, R→remove+createXXX, M→insertChild, D→remove, C→clone, IMG→createImage+setFills.

#### Scenario: Insert creates correct node type
- **WHEN** an I operation specifies {type: "RECTANGLE", width: 100, height: 50}
- **THEN** the handler SHALL call figma.createRectangle(), set width to 100 and height to 50, and append it to the parent node

### Requirement: Batch limit
Each batch_design call SHALL accept a maximum of 25 operations. Exceeding this limit SHALL return INVALID_PARAMS error.

#### Scenario: Exceed batch limit
- **WHEN** a batch_design call contains 26 operations
- **THEN** the system SHALL reject with INVALID_PARAMS error before executing any operation

### Requirement: Rollback on failure
If any operation in a batch fails, the system SHALL attempt to rollback all previously executed operations in that batch using figma undo capabilities.

#### Scenario: Mid-batch failure with rollback
- **WHEN** operations 1-3 succeed but operation 4 fails
- **THEN** the system SHALL rollback operations 1-3 and return an error response with details about the failure

### Requirement: Font loading for text operations
Before creating or modifying TEXT nodes, the handler SHALL call figma.loadFontAsync() for the required font. If loading fails, it SHALL return an error with the list of available fonts.

#### Scenario: Font not available
- **WHEN** an I or U operation targets a TEXT node with fontFamily "NonExistentFont"
- **THEN** the handler SHALL return a FIGMA_ERROR with message indicating the font is unavailable and include a list of loaded/available fonts
