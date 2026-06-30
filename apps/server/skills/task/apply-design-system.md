---
id: apply-design-system
name: Apply Design System
description: Connect existing designs to design system components, variables, and styles
type: task
alwaysOn: false
context:
  - components
  - variables
  - styles
---

# Apply Design System

Analyze an existing design and connect it to the design system by replacing raw nodes with component instances and binding hardcoded values to variables.

## Workflow

### Step 1: Analyze Current Design

1. Use `get_editor_state` to identify the target (selected frame or current page)
2. Use `batch_get` with `readDepth: 3` on the target to understand its structure
3. Use `search_all_unique_properties` to catalog all hardcoded values

### Step 2: Map to Design System

Review the pre-loaded context and create a mapping plan:

**Components**: Identify nodes that match available components
- Look for repeated patterns (cards, buttons, inputs, avatars)
- Match by structure similarity (frame with text + icon ≈ Button component)

**Variables**: Map hardcoded values to design tokens
- Colors → color variables
- Spacing (padding, gap) → spacing variables
- Font sizes → typography scale

**Styles**: Map to local styles
- Fill colors → paint styles
- Text properties → text styles

### Step 3: Execute Replacements

Work in batches, most impactful changes first:

**Batch 1: Component substitution**
Use `R()` (Replace) to swap raw node groups with component instances:
```
newBtn=R("rawButtonFrameId",{type:"ref",ref:"<ButtonComponentId>"})
U(newBtn+"/label",{content:"Original Text"})
```

**Batch 2: Variable binding**
Use `replace_all_matching_properties` for bulk color/spacing fixes:
```
replace_all_matching_properties({
  parents: ["<targetId>"],
  properties: {
    fillColor: [{ from: "#6C5CE7", to: "#6C5CE7" }]
  }
})
```

**Batch 3: Style application**
Update remaining nodes to use text styles and paint styles.

### Step 4: Verify

After each batch:
1. `get_screenshot` to verify visual integrity (design should look the same)
2. `snapshot_layout` to catch layout shifts
3. Fix any regressions before continuing

## Key Constraints

- The design should look IDENTICAL before and after — this is a structural improvement, not a visual change
- Work incrementally: replace one component type at a time, verify, then continue
- If a raw node doesn't cleanly map to a component, skip it and note it in the summary
- Preserve all text content, images, and custom overrides during replacement
- Present a summary of changes at the end: "Replaced N nodes with component instances, bound M values to variables"
