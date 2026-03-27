---
id: generate-design
name: Generate Design from Components
description: Create new designs using existing design system components and variables
type: task
alwaysOn: false
context:
  - components
  - variables
---

# Generate Design from Components

Create new design layouts by composing existing design system components and applying design variables.

## Workflow

### Step 1: Understand the Design System

Review the pre-loaded design context below. Identify:
- Available components and their property definitions (variants, slots, overridable properties)
- Color variables (primary, secondary, background, text colors)
- Spacing variables (padding, gap, margin values)
- Typography styles (heading, body, caption)

If you need more detail on a specific component, call `batch_get` with its ID and `readDepth: 2`.

### Step 2: Plan the Structure

Based on the user's request:
1. Identify which components to use for each UI section
2. Plan the frame hierarchy (root frame → sections → components)
3. Use `find_empty_space_on_canvas()` to determine placement
4. Outline the component tree before building

### Step 3: Build Layer by Layer

Execute in logical batches (≤ 25 ops each):

1. **Root structure**: Create the outer frame with AutoLayout
   ```
   root=I(body,{type:"FRAME",name:"...",layout:"vertical",width:...,height:...,padding:...})
   ```

2. **Major sections**: Insert section frames
   ```
   header=I(root,{type:"FRAME",layout:"horizontal",width:"fill_container"})
   ```

3. **Component instances**: Insert components as refs
   ```
   btn=I(header,{type:"ref",ref:"<ComponentId>"})
   U(btn+"/label",{content:"Click Me"})
   ```

4. **Content and overrides**: Update text, colors, and properties
   ```
   U(btn,{fills:[{type:"SOLID",color:{r:0.42,g:0.36,b:0.90}}]})
   ```

### Step 4: Verify and Iterate

After each major batch:
1. `get_screenshot` to verify visual result
2. `snapshot_layout` to check for overlaps/clipping
3. Fix any issues found before proceeding

## Key Constraints

- Always use `type:"ref"` to reference existing components — never manually recreate component internals
- Use variable values for colors and spacing instead of hardcoded values
- Every `I()`, `C()`, and `R()` operation MUST have a binding name
- Use `width:"fill_container"` and `height:"fill_container"` for responsive layouts
- Apply `layout:"vertical"` or `layout:"horizontal"` on container frames for AutoLayout
