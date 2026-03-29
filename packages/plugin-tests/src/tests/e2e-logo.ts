/**
 * E2E: Logo Design
 *
 * Simulates a designer creating a logo from basic shapes, adjusting styles,
 * previewing with a screenshot, and exporting in PNG + SVG formats.
 *
 * Covered APIs: BATCH_DESIGN (I/U/D), GET_SCREENSHOT, EXPORT_NODES (PNG+SVG)
 */

import type { TestCase } from '../types.js';
import { e2eTest, collectNodeIds } from '../e2e-helpers.js';

export const e2eLogoTests: TestCase[] = [
  e2eTest('[E2E] Logo Design', async (step, transport) => {
    const allNodeIds: string[] = [];
    let logoId = '';

    // Step 1: Create logo composition — frame + shapes + text
    await step('Create logo shapes', async () => {
      const dsl = [
        'logo=I(document,{type:"frame",name:"__e2e_logo__",width:200,height:200,x:99999,y:50000,cornerRadius:24})',
        'bg=I(logo,{type:"rectangle",name:"BgShape",width:160,height:160,x:20,y:20,cornerRadius:80})',
        'accent=I(logo,{type:"ellipse",name:"Accent",width:60,height:60,x:70,y:30,opacity:0.8})',
        'deco=I(logo,{type:"star",name:"Deco",width:40,height:40,x:80,y:110,opacity:0.5})',
        'brand=I(logo,{type:"text",name:"BrandText",content:"Pilot",fontSize:28,x:55,y:150})',
      ].join('\n');

      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'BATCH_DESIGN failed' };

      const ids = collectNodeIds(resp.data);
      allNodeIds.push(...ids);
      logoId = ids[0] ?? '';
      return { passed: ids.length >= 5, detail: `${ids.length} nodes created, logoId=${logoId.substring(0, 12)}` };
    });

    // Step 2: Adjust style — update cornerRadius on background
    await step('Adjust logo style', async () => {
      if (!logoId) return { passed: false, detail: 'No logo frame to update' };
      const dsl = `U("${logoId}/BgShape",{cornerRadius:90})`;
      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      return { passed: resp.success, detail: resp.success ? 'cornerRadius updated' : (resp.error?.message ?? 'failed') };
    });

    // Step 3: Preview — take screenshot
    await step('Screenshot preview', async () => {
      if (!logoId) return { passed: false, detail: 'No logo frame to screenshot' };
      const resp = await transport.sendCommand('GET_SCREENSHOT', { nodeId: logoId, scale: 1 });
      if (resp.success) {
        const data = resp.data as Record<string, unknown>;
        const len = data?.base64 ? String(data.base64).length : 0;
        return { passed: true, detail: `base64 length=${len}` };
      }
      return { passed: false, detail: resp.error?.message ?? 'screenshot failed' };
    });

    // Step 4: Export PNG
    await step('Export PNG', async () => {
      if (!logoId) return { passed: false, detail: 'No logo frame to export' };
      const resp = await transport.sendCommand('EXPORT_NODES', { nodeId: logoId, format: 'PNG', scale: 2 }, 15000);
      if (resp.success) {
        const data = resp.data as Record<string, unknown>;
        return { passed: true, detail: `size=${data?.size ?? '?'} format=PNG` };
      }
      return { passed: false, detail: resp.error?.message ?? 'export PNG failed' };
    });

    // Step 5: Export SVG
    await step('Export SVG', async () => {
      if (!logoId) return { passed: false, detail: 'No logo frame to export' };
      const resp = await transport.sendCommand('EXPORT_NODES', { nodeId: logoId, format: 'SVG' }, 15000);
      if (resp.success) {
        const data = resp.data as Record<string, unknown>;
        const svgLen = typeof data?.data === 'string' ? data.data.length : 0;
        return { passed: true, detail: `SVG length=${svgLen}` };
      }
      return { passed: false, detail: resp.error?.message ?? 'export SVG failed' };
    });

    // Return root nodeId for cleanup (children are auto-deleted with parent)
    return logoId ? [logoId] : allNodeIds;
  }),
];
