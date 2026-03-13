## ADDED Requirements

### Requirement: Empty space finding
find_empty_space SHALL accept direction (top/right/bottom/left), width, height, padding, and optional nodeId. It SHALL return coordinates {x, y} for an empty area of the requested size.

#### Scenario: Find space to the right
- **WHEN** find_empty_space is called with direction "right", width 400, height 300, padding 100
- **THEN** the response SHALL return coordinates to the right of existing content where a 400x300 area fits with 100px padding from other nodes

### Requirement: Unique property search
search_unique_properties SHALL accept parentIds and a list of property names (fillColor, textColor, fontSize, fontFamily, strokeColor, cornerRadius, etc.). It SHALL recursively traverse the subtree and return all unique values found for each property.

#### Scenario: Color audit
- **WHEN** search_unique_properties is called with properties ["fillColor", "textColor"]
- **THEN** the response SHALL contain arrays of all unique color hex values found for fills and text separately

### Requirement: Batch property replacement
replace_matching_properties SHALL accept parentIds and a properties object mapping property names to arrays of {from, to} pairs. It SHALL recursively find and replace matching values.

#### Scenario: Replace font family
- **WHEN** replace_matching_properties is called with {fontFamily: [{from: "Roboto", to: "Inter"}]}
- **THEN** all text nodes using "Roboto" within the target subtrees SHALL be updated to "Inter"

#### Scenario: No matches found
- **WHEN** replace_matching_properties searches for a color that doesn't exist in the tree
- **THEN** the response SHALL return {replaced: 0} without error
