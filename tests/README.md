# Plugin Test Cases (YAML)

YAML-based test case definitions for validating Design Pilot's plugin capabilities. These files serve as **structured test scripts for AI (CodeBuddy)** to execute via MCP tools.

## Directory Structure

```
tests/cases/
├── tier-1/   # Basic property validation (deterministic, fast)
├── tier-2/   # Composite scenarios (multi-step, layout)
└── tier-3/   # Advanced scenarios (error recovery, edge cases)
```

## YAML Format

### Minimal Example (prompt mode — original)

```yaml
id: TC001
name: Create basic frame
tier: 1
tags: [batch_design, insert, frame]
prompt: |
  Create a frame named "TestFrame" with width 400, height 300...
max_tool_calls: 5
timeout: 30000
assertions:
  L0:
    - type: no_error
  L1:
    - type: node_exists
      name: "TestFrame"
      nodeType: "FRAME"
  L2:
    - type: property_match
      name: "TestFrame"
      checks:
        width: 400
```

### Extended Example (setup.operations mode — deterministic)

```yaml
id: TC019
name: Font weight roundtrip
tier: 1
tags: [batch_design, text, font-weight, roundtrip]
setup:
  operations: |
    root=I(document,{type:"frame",name:"__tc019__",width:400,height:200,x:99999,y:99999})
    t1=I(root,{type:"text",name:"BoldText",content:"Bold",fontSize:16,fontWeight:700})
cleanup: true
assertions:
  L0:
    - type: no_error
  L1:
    - type: node_exists
      name: "BoldText"
      nodeType: "TEXT"
  L2:
    - type: font_style_contains
      name: "BoldText"
      contains: "Bold"
```

## Fields

| Field | Required | Description |
|-------|----------|-------------|
| `id` | Yes | Unique test case ID (e.g., TC019) |
| `name` | Yes | Human-readable test name |
| `tier` | Yes | 1 (basic), 2 (composite), 3 (advanced) |
| `tags` | Yes | Array of tags for filtering |
| `prompt` | No* | Natural language prompt for AI to interpret and execute |
| `setup.operations` | No* | Precise DSL operations string for `batch_design` |
| `max_tool_calls` | No | Max MCP tool calls allowed (prompt mode) |
| `timeout` | No | Timeout in ms (prompt mode) |
| `cleanup` | No | If true, AI should delete created nodes after test |
| `assertions` | Yes | Assertion groups (L0/L1/L2) |

\* Either `prompt` or `setup.operations` must be provided. `setup.operations` is preferred for tier-1 deterministic tests.

## Assertion Levels

- **L0**: Execution success (no errors)
- **L1**: Structural validation (nodes exist, correct types)
- **L2**: Property validation (values match expectations)

## Assertion Types

| Type | Description | Parameters |
|------|-------------|------------|
| `no_error` | batch_design returns success | — |
| `node_exists` | Node exists with matching type | `name`, `nodeType` |
| `property_match` | Property values match exactly | `name`, `checks: {key: value}` |
| `property_exists` | Property exists (non-null/non-default) | `name`, `property` |
| `layout_mode` | Auto Layout properties match | `name`, `mode`, `itemSpacing`, `paddingTop`, `paddingLeft` |
| `child_count` | Child count matches | `name`, `count`, `operator` (eq/gte/lte) |
| `text_content` | Text characters match | `name`, `content` |
| `font_style_contains` | fontName.style contains keyword | `name`, `contains` |
| `fills_color_match` | fills[0] color approximately matches | `name`, `r`, `g`, `b`, `tolerance` |
| `effects_type_match` | effects array contains type | `name`, `effectType` |
| `warnings_absent` | No matching warning in batch_design response | `warningPattern` |

## How Tests Are Executed

These YAML files are **not** executed by a machine runner. Instead, **CodeBuddy AI** reads them and executes via MCP tools:

1. `read_file` → Parse YAML
2. `mcp:batch_design` → Execute `setup.operations` (or generate DSL from `prompt`)
3. `mcp:batch_get` → Read back node properties
4. AI verifies each assertion against read-back values
5. If `cleanup: true` → `mcp:batch_design` with `D(rootId)` to delete test nodes

See `.codebuddy/rules/design-iterate.mdc` for the full iteration workflow.
