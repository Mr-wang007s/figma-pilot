---
id: audit-design-system
name: Audit Design System Consistency
description: Check design files for consistency issues against the design system
type: task
alwaysOn: false
context:
  - components
  - variables
  - styles
---

# Audit Design System Consistency

Analyze a design file to find inconsistencies with the defined design system (variables, styles, components).

## Workflow

### Step 1: Collect the Baseline

Review the pre-loaded design context. This is your baseline — the "source of truth":
- **Variables**: Defined colors, spacing values, typography scales
- **Styles**: Paint styles, text styles, effect styles
- **Components**: Available reusable components

### Step 2: Scan Actual Usage

Use `search_all_unique_properties` to discover all unique values actually used in the design:

```
search_all_unique_properties({
  parents: ["<page-root-id>"],
  properties: ["fillColor", "textColor", "fontSize", "fontFamily", "fontWeight", "gap", "padding", "cornerRadius"]
})
```

### Step 3: Compare and Analyze

Cross-reference the scan results against the baseline:

1. **Colors**: Find hardcoded colors not defined in variables
2. **Typography**: Find font sizes/families not matching text styles
3. **Spacing**: Find gap/padding values not on the defined spacing scale
4. **Components**: Identify repeated patterns that could be component instances

### Step 4: Generate Report

Present findings as a structured report:

**Format:**
- 🔴 **Critical**: Hardcoded values that should use a variable/style (e.g., hardcoded color `#6C5CE7` should use `Colors/primary`)
- 🟡 **Warning**: Values not on the defined scale (e.g., 13px spacing not on 8px grid)
- 🟢 **Suggestion**: Patterns that could be extracted as components

Include:
- Total nodes scanned
- Number of issues per category
- Specific node IDs for each issue (so user can locate them)

### Step 5: Suggest Fixes

For each critical issue, suggest a `replace_all_matching_properties` call:

```
replace_all_matching_properties({
  parents: ["<page-id>"],
  properties: {
    fillColor: [{ from: "#6C5CE7", to: "var(Colors/primary)" }]
  }
})
```

## Key Constraints

- This is a READ-ONLY analysis — do not modify the design unless the user explicitly asks to fix issues
- Always provide node IDs so issues can be located in Figma
- Group issues by severity, not by property type
- If the file has no variables/styles defined, note that the design system baseline is missing
