/**
 * E2E: Design Audit
 *
 * Simulates a design reviewer checking editor state, focusing the viewport,
 * searching all unique colors and corner radii, then batch-replacing
 * non-standard corner radius values.
 *
 * Covered APIs: BATCH_DESIGN (I/D), GET_EDITOR_STATE, SET_VIEWPORT,
 *               SEARCH_ALL_UNIQUE_PROPERTIES, REPLACE_ALL_MATCHING_PROPERTIES
 */

import type { TestCase } from '../types.js';
import { e2eTest, collectNodeIds } from '../e2e-helpers.js';

export const e2eAuditTests: TestCase[] = [
  e2eTest('[E2E] Design Audit', async (step, transport) => {
    let rootId = '';

    // Step 1: Create test nodes with varying properties
    await step('Create audit fixtures', async () => {
      const dsl = [
        'root=I(document,{type:"frame",name:"__e2e_audit__",width:600,height:400,x:99999,y:53000})',
        'r1=I(root,{type:"rectangle",name:"Rect8Red",width:100,height:100,x:10,y:10,cornerRadius:8,fills:[{type:SOLID,color:{r:1,g:0,b:0}}]})',
        'r2=I(root,{type:"rectangle",name:"Rect8Blue",width:100,height:100,x:120,y:10,cornerRadius:8,fills:[{type:SOLID,color:{r:0,g:0,b:1}}]})',
        'r3=I(root,{type:"rectangle",name:"Rect16Red",width:100,height:100,x:230,y:10,cornerRadius:16,fills:[{type:SOLID,color:{r:1,g:0,b:0}}]})',
        'txt=I(root,{type:"text",name:"AuditLabel",content:"Audit Test",fontSize:18,x:10,y:130})',
      ].join('\n');

      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };

      const ids = collectNodeIds(resp.data);
      rootId = ids[0] ?? '';
      return { passed: ids.length >= 5, detail: `${ids.length} fixture nodes created` };
    });

    // Step 2: Check editor state
    await step('Get editor state', async () => {
      const resp = await transport.sendCommand('GET_EDITOR_STATE', {});
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, unknown>;
      return { passed: true, detail: `file="${data?.fileName}" page="${(data?.currentPage as Record<string, unknown>)?.name}"` };
    });

    // Step 3: Focus viewport on the audit area (nodeId mode)
    await step('Focus viewport (nodeId)', async () => {
      if (!rootId) return { passed: false, detail: 'no rootId' };
      const resp = await transport.sendCommand('SET_VIEWPORT', { nodeId: rootId });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, unknown>;
      return { passed: !!data?.success, detail: `viewport centered on audit area` };
    });

    // Step 4: Set viewport by coordinates (x/y/zoom mode)
    await step('Set viewport (x/y/zoom)', async () => {
      const resp = await transport.sendCommand('SET_VIEWPORT', { x: 99999, y: 53000, zoom: 0.5 });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, unknown>;
      const vp = data?.viewport as Record<string, unknown> | undefined;
      return { passed: !!data?.success, detail: `zoom=${vp?.zoom}` };
    });

    // Step 5: Search unique properties
    await step('Search unique properties', async () => {
      if (!rootId) return { passed: false, detail: 'no rootId' };
      const resp = await transport.sendCommand('SEARCH_ALL_UNIQUE_PROPERTIES', {
        parentIds: [rootId],
        properties: ['fillColor', 'cornerRadius'],
      });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, string[]>;
      const fills = data?.fillColor ?? [];
      const radii = data?.cornerRadius ?? [];
      return { passed: fills.length > 0 || radii.length > 0, detail: `colors=[${fills.join(',')}] radii=[${radii.join(',')}]` };
    });

    // Step 6: Replace cornerRadius 8 → 16
    await step('Replace cornerRadius 8→16', async () => {
      if (!rootId) return { passed: false, detail: 'no rootId' };
      const resp = await transport.sendCommand('REPLACE_ALL_MATCHING_PROPERTIES', {
        parentIds: [rootId],
        properties: { cornerRadius: [{ from: '8', to: '16' }] },
      });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, unknown>;
      return { passed: true, detail: `replaced=${data?.replaced ?? 0}` };
    });

    // Step 7: Verify replacement — search again
    await step('Verify replacement', async () => {
      if (!rootId) return { passed: false, detail: 'no rootId' };
      const resp = await transport.sendCommand('SEARCH_ALL_UNIQUE_PROPERTIES', {
        parentIds: [rootId],
        properties: ['cornerRadius'],
      });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, string[]>;
      const radii = data?.cornerRadius ?? [];
      const has8 = radii.includes('8');
      return { passed: !has8, detail: `radii=[${radii.join(',')}] ${has8 ? '⚠ still has 8' : '✓ no 8 remaining'}` };
    });

    return rootId ? [rootId] : [];
  }),
];
