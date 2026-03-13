## ADDED Requirements

### Requirement: Pattern-based search
batch_get SHALL accept an array of patterns, each specifying optional fields: type, name (regex), visible, locked. It SHALL search the document (or subtree if parentId specified) and return matching nodes.

#### Scenario: Search by type
- **WHEN** batch_get is called with patterns [{type: "TEXT"}]
- **THEN** it SHALL return all TEXT nodes in the search scope

#### Scenario: Search by name regex
- **WHEN** batch_get is called with patterns [{name: "Button.*", type: "INSTANCE"}]
- **THEN** it SHALL return all INSTANCE nodes whose name matches the regex /Button.*/

### Requirement: Node ID bulk read
batch_get SHALL accept an array of nodeIds and return the serialized data for each. Non-existent IDs SHALL be reported as NOT_FOUND in the results without failing the entire request.

#### Scenario: Mixed valid and invalid IDs
- **WHEN** batch_get is called with nodeIds ["1:23", "invalid:99"]
- **THEN** it SHALL return data for "1:23" and a NOT_FOUND entry for "invalid:99"

### Requirement: Depth control
batch_get SHALL accept readDepth (default 1, max 10) controlling how deep child nodes are serialized, and searchDepth (optional) controlling how deep pattern search traverses.

#### Scenario: Shallow read
- **WHEN** readDepth is 1
- **THEN** returned nodes SHALL include immediate children as stubs (id+name+type only) without their descendants

### Requirement: Instance and variable resolution
batch_get SHALL accept resolveInstances (default false) and resolveVariables (default false) flags to expand component instances or resolve variable bindings to actual values.

#### Scenario: Resolve instances
- **WHEN** resolveInstances is true and a matched node is a COMPONENT instance
- **THEN** the returned data SHALL include the full expanded subtree as if it were detached from the component
