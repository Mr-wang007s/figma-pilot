## ADDED Requirements

### Requirement: Editor state query
get_editor_state SHALL return current page name and ID, selected node IDs, file name, and current viewport bounds (x, y, width, height, zoom).

#### Scenario: No selection
- **WHEN** get_editor_state is called with no nodes selected
- **THEN** the response SHALL include an empty selection array and the current page/viewport info

### Requirement: Viewport control
set_viewport SHALL accept x, y, zoom parameters to move the viewport, or a nodeId to zoom-to-fit a specific node.

#### Scenario: Zoom to node
- **WHEN** set_viewport is called with nodeId "1:23"
- **THEN** Figma SHALL scroll and zoom to show node "1:23" centered in the viewport
