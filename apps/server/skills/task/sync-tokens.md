---
id: sync-tokens
name: Sync Design Tokens
description: Compare and sync design tokens between code and Figma variables
type: task
alwaysOn: false
context:
  - variables
---

# Sync Design Tokens

Compare design token definitions from code with Figma variables, detect drift, and synchronize.

## Workflow

### Step 1: Parse Code Tokens

Ask the user to provide their code-side token definitions. Supported formats:
- JSON token file (e.g., `tokens.json`)
- CSS custom properties (`--color-primary: #6C5CE7`)
- JavaScript/TypeScript constants
- Tailwind config values

Parse the provided tokens into a normalized list: `{ name, value, category }`.

### Step 2: Read Figma Variables

Review the pre-loaded variables context. Map Figma variables to a comparable format:
- Collection name → category
- Variable name → token name
- Default mode value → token value

### Step 3: Bidirectional Comparison

Compare the two sets and categorize differences:

| Status | Meaning |
|--------|---------|
| ✅ **In Sync** | Both sides have the token with matching values |
| 🟡 **Drift** | Both sides have the token but values differ |
| ➕ **Code Only** | Token exists in code but not in Figma |
| ➖ **Figma Only** | Variable exists in Figma but not in code |

Present as a comparison table with:
- Token name
- Code value
- Figma value
- Status

### Step 4: Sync (with user confirmation)

Ask the user which direction to sync:

**Option A: Code → Figma** (update Figma variables to match code)
- Use `set_variables` to create missing variables or update drifted values

**Option B: Figma → Code** (report what code should change)
- Output the updated token definitions for the user to apply in their codebase

**Option C: Manual** (user decides per-token)
- List each drift/missing token and let user choose

## Key Constraints

- Never auto-sync without user confirmation — always present the diff first
- Preserve existing Figma variable collection structure (don't reorganize)
- When creating new variables, place them in the most appropriate existing collection
- For color values, normalize formats (hex, rgb, hsl) before comparing
- Handle multi-mode variables (light/dark theme) — compare against the default mode unless user specifies otherwise
