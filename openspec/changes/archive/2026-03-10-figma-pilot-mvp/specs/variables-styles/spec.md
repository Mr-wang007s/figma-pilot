## ADDED Requirements

### Requirement: Variable query
get_variables SHALL return all variable collections, variables, and modes defined in the file, including their types and values per mode.

#### Scenario: File with design tokens
- **WHEN** get_variables is called on a file with color and spacing variables
- **THEN** the response SHALL include collections, each containing variables with their type, name, and value per mode

### Requirement: Variable mutation
set_variables SHALL support creating, updating, and deleting variables and variable collections. It SHALL accept an array of operations.

#### Scenario: Create new variable
- **WHEN** set_variables receives a create operation for a COLOR variable "primary" with value {r:0,g:0.4,b:1,a:1}
- **THEN** a new color variable SHALL be created in the specified collection

### Requirement: Local styles query
get_local_styles SHALL return all local paint styles, text styles, effect styles, and grid styles defined in the file.

#### Scenario: List paint styles
- **WHEN** get_local_styles is called
- **THEN** the response SHALL include all local paint styles with their name, id, description, and paint values

### Requirement: Local components query
get_local_components SHALL return all local components with their name, description, and property definitions (variant properties, boolean properties, text properties).

#### Scenario: Component with variants
- **WHEN** a component set has variants "Size=Small|Medium|Large" and "State=Default|Hover"
- **THEN** get_local_components SHALL return the component set with its variant property definitions
