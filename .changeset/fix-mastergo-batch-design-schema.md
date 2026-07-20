---
'@vibe-design/mastergo-plugin': patch
'@vibe-design/figma-plugin': patch
'@vibe-design/server': patch
'@vibe-design/mcp-server': patch
'@vibe-design/shared': patch
---

Fix batch_design operations so that DSL node properties actually take effect in MasterGo.

Root cause: `apps/mastergo-plugin/src/handlers/batch-design.ts` defined a local
shadow `createNode` / `applyProps` pair that bypassed the real node factory in
`./nodes/`. The shadow path had several incompatibilities with the MasterGo
plugin-api and silently dropped properties, causing all newly inserted nodes
to render as default gray boxes with default text.

- Fix `fills` / `fill` not applying — shadow path wrote the DSL paint array
  straight onto `node.fills` without normalizing `color: { r, g, b, a }`.
- Fix `fontWeight` being ignored — shadow path had an empty case; now mapped
  to `fontName.style` via `loadFontAsync`.
- Fix `fontSize`, `lineHeight`, `letterSpacing`, `textAlign*` being dropped
  on newly created `text` nodes.
- Fix `layoutMode` being written to the non-existent `flexMode` property.
- Fix child `x` / `y` ending up as huge negative values — coords are now
  applied AFTER `appendChild` / `insertChild` so they are interpreted as
  parent-local, matching MasterGo plugin-api semantics.

All creation paths in `I` / `R` / `C` now route through the shared
`createNode` factory in `handlers/nodes/index.ts`, which already implements
correct font loading, fill normalization, and deferred layout sizing.
