/**
 * E2E: Dashboard UI Page
 *
 * Simulates a designer building a complete dashboard layout, then inspecting it
 * through search, layout snapshot, styles/components discovery, and screenshot.
 *
 * Covered APIs: BATCH_DESIGN (I/D), BATCH_GET, SNAPSHOT_LAYOUT,
 *               GET_LOCAL_STYLES, GET_LOCAL_COMPONENTS, GET_SCREENSHOT
 */

import type { TestCase } from '../types.js';
import { e2eTest, collectNodeIds } from '../e2e-helpers.js';

export const e2eDashboardTests: TestCase[] = [
  e2eTest('[E2E] Dashboard UI', async (step, transport) => {
    let rootId = '';
    const allNodeIds: string[] = [];

    // Step 1: Create multi-layer nested UI layout (10 nodes)
    await step('Create dashboard layout', async () => {
      const dsl = [
        'root=I(document,{type:"frame",name:"__e2e_dashboard__",width:800,height:600,x:99999,y:51000,layoutMode:VERTICAL})',
        'header=I(root,{type:"frame",name:"Header",width:800,height:60})',
        'headerTitle=I(header,{type:"text",name:"HeaderTitle",content:"Dashboard",fontSize:24})',
        'body=I(root,{type:"frame",name:"Body",width:800,height:480,layoutMode:HORIZONTAL})',
        'sidebar=I(body,{type:"frame",name:"Sidebar",width:200,height:480})',
        'navItem=I(sidebar,{type:"text",name:"NavItem",content:"Menu",fontSize:14})',
        'content=I(body,{type:"frame",name:"Content",width:600,height:480})',
        'contentText=I(content,{type:"text",name:"ContentText",content:"Main Content",fontSize:16})',
        'footer=I(root,{type:"frame",name:"Footer",width:800,height:60})',
        'footerText=I(footer,{type:"text",name:"FooterText",content:"2026 Pilot",fontSize:12})',
      ].join('\n');

      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };

      const ids = collectNodeIds(resp.data);
      allNodeIds.push(...ids);
      rootId = ids[0] ?? '';
      return { passed: ids.length >= 10, detail: `${ids.length} nodes, rootId=${rootId.substring(0, 12)}` };
    });

    // Step 2: Search by pattern via BATCH_GET
    await step('Search nodes (BATCH_GET patterns)', async () => {
      const resp = await transport.sendCommand('BATCH_GET', {
        patterns: [{ name: '__e2e_dashboard__' }],
        searchDepth: 3,
        readDepth: 2,
      });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, unknown>;
      const searched = (data?.searched as unknown[]) ?? [];
      return { passed: searched.length > 0, detail: `${searched.length} match(es) found` };
    });

    // Step 3: Read node by ID via BATCH_GET
    await step('Read node by ID (BATCH_GET nodeIds)', async () => {
      if (!rootId) return { passed: false, detail: 'no rootId' };
      const resp = await transport.sendCommand('BATCH_GET', { nodeIds: [rootId], readDepth: 2 });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, unknown>;
      const read = (data?.read as unknown[]) ?? [];
      return { passed: read.length === 1, detail: `${read.length} node(s) read` };
    });

    // Step 4: Verify layout tree
    await step('Snapshot layout', async () => {
      if (!rootId) return { passed: false, detail: 'no rootId' };
      const resp = await transport.sendCommand('SNAPSHOT_LAYOUT', { nodeId: rootId, maxDepth: 2 });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, unknown>;
      const childCount = data?.childCount ?? data?.children ? (data.children as unknown[])?.length : 0;
      return { passed: true, detail: `type=${data?.type} children=${childCount}` };
    });

    // Step 5: Check file styles
    await step('Get local styles', async () => {
      const resp = await transport.sendCommand('GET_LOCAL_STYLES', {});
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, unknown>;
      const keys = Object.keys(data ?? {});
      return { passed: true, detail: keys.map((k) => `${k}=${Array.isArray(data[k]) ? (data[k] as unknown[]).length : '?'}`).join(' ') };
    });

    // Step 6: Check file components
    await step('Get local components', async () => {
      const resp = await transport.sendCommand('GET_LOCAL_COMPONENTS', {});
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, unknown>;
      const count = Array.isArray(data?.components) ? (data.components as unknown[]).length : 0;
      return { passed: true, detail: `${count} component(s)` };
    });

    // Step 7: Screenshot
    await step('Screenshot preview', async () => {
      if (!rootId) return { passed: false, detail: 'no rootId' };
      const resp = await transport.sendCommand('GET_SCREENSHOT', { nodeId: rootId, scale: 0.5 });
      if (resp.success) {
        const data = resp.data as Record<string, unknown>;
        return { passed: true, detail: `base64 length=${data?.base64 ? String(data.base64).length : 0}` };
      }
      return { passed: false, detail: resp.error?.message ?? 'failed' };
    });

    return rootId ? [rootId] : allNodeIds;
  }),
];
