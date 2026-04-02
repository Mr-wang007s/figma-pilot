/**
 * E2E: Logo Design
 *
 * Simulates a designer creating a brand logo composition from basic shapes,
 * adjusting styles, previewing with a screenshot, and exporting.
 *
 * Covered APIs: BATCH_DESIGN (I/U/D), GET_SCREENSHOT, EXPORT_NODES (PNG+SVG)
 * Covered properties: fills, strokes, strokeWeight, cornerRadius, opacity,
 *                     effects (DROP_SHADOW, INNER_SHADOW), rotation
 */

import type { TestCase } from '../types.js';
import { e2eTest, collectNodeIds } from '../e2e-helpers.js';

export const e2eLogoTests: TestCase[] = [
  e2eTest('[E2E] Logo Design', async (step, transport) => {
    const allNodeIds: string[] = [];
    let logoId = '';

    // Step 1: Create logo composition on a showcase canvas
    await step('Create logo shapes', async () => {
      const dsl = [
        // Showcase canvas — dark background, large enough to see all elements
        'canvas=I(document,{type:"frame",name:"__e2e_logo__",width:480,height:480,x:99999,y:49000,' +
          'fills:[{type:"SOLID",color:{r:0.08,g:0.08,b:0.12},opacity:1}],' +
          'effects:[{type:"DROP_SHADOW",color:{r:0,g:0,b:0,a:0.5},offset:{x:0,y:12},radius:40,spread:0,visible:true}]})',

        // Background glow — large soft purple ellipse bottom-right
        'bgGlow=I(canvas,{type:"ellipse",name:"BgGlow",width:360,height:360,x:160,y:160,' +
          'fills:[{type:"SOLID",color:{r:0.35,g:0.2,b:0.8},opacity:0.12}]})',

        // Background glow 2 — blue top-left
        'bgGlow2=I(canvas,{type:"ellipse",name:"BgGlow2",width:280,height:280,x:-60,y:-60,' +
          'fills:[{type:"SOLID",color:{r:0.15,g:0.45,b:1},opacity:0.1}]})',

        // Logo card — dark rounded card, centered
        'card=I(canvas,{type:"frame",name:"LogoCard",width:280,height:280,x:100,y:100,' +
          'cornerRadius:48,clipsContent:false,' +
          'fills:[{type:"SOLID",color:{r:0.11,g:0.12,b:0.18},opacity:1}],' +
          'strokes:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:0.07}],strokeWeight:1,' +
          'effects:[' +
          '{type:"DROP_SHADOW",color:{r:0,g:0,b:0,a:0.4},offset:{x:0,y:16},radius:48,spread:-8,visible:true},' +
          '{type:"INNER_SHADOW",color:{r:1,g:1,b:1,a:0.04},offset:{x:0,y:1},radius:0,spread:0,visible:true}' +
          ']})',

        // Inner glow circle — blue, centered in card
        'glow=I(canvas,{type:"ellipse",name:"InnerGlow",width:200,height:200,x:140,y:140,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.5,b:1},opacity:0.18}]})',

        // Main brand shape — blue rounded square
        'brand=I(canvas,{type:"rectangle",name:"BrandShape",width:120,height:120,x:180,y:160,' +
          'cornerRadius:28,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.52,b:0.98},opacity:1}],' +
          'strokes:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:0.2}],strokeWeight:1.5,' +
          'effects:[{type:"DROP_SHADOW",color:{r:0.2,g:0.45,b:1,a:0.5},offset:{x:0,y:8},radius:24,spread:0,visible:true}]})',

        // Orange accent diamond — top-left of card area
        'diamond=I(canvas,{type:"rectangle",name:"Diamond",width:44,height:44,x:122,y:152,' +
          'cornerRadius:10,rotation:45,' +
          'fills:[{type:"SOLID",color:{r:1,g:0.55,b:0.1},opacity:1}],' +
          'effects:[{type:"DROP_SHADOW",color:{r:1,g:0.55,b:0.1,a:0.4},offset:{x:0,y:4},radius:12,spread:0,visible:true}]})',

        // White circle — small top-right accent
        'dot1=I(canvas,{type:"ellipse",name:"DotWhite",width:16,height:16,x:316,y:148,' +
          'fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:0.6}]})',

        // Blue dot — bottom-left accent
        'dot2=I(canvas,{type:"ellipse",name:"DotBlue",width:10,height:10,x:130,y:280,' +
          'fills:[{type:"SOLID",color:{r:0.4,g:0.65,b:1},opacity:0.8}]})',

        // Decorative ring — around brand shape
        'ring=I(canvas,{type:"ellipse",name:"DecoRing",width:160,height:160,x:160,y:140,' +
          'fills:[],' +
          'strokes:[{type:"SOLID",color:{r:0.25,g:0.52,b:0.98},opacity:0.15}],strokeWeight:1})',

        // Brand text — large, centered below card
        'brandText=I(canvas,{type:"text",name:"BrandText",content:"Pilot",x:172,y:396,' +
          'fontSize:40,fontWeight:700,' +
          'fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:1}],' +
          'effects:[{type:"DROP_SHADOW",color:{r:0,g:0,b:0,a:0.4},offset:{x:0,y:2},radius:8,spread:0,visible:true}]})',

        // Tagline — smaller, centered
        'tagline=I(canvas,{type:"text",name:"Tagline",content:"AI Design",x:187,y:442,' +
          'fontSize:14,' +
          'fills:[{type:"SOLID",color:{r:0.45,g:0.6,b:1},opacity:1}]})',
      ].join('\n');

      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'BATCH_DESIGN failed' };

      const ids = collectNodeIds(resp.data);
      allNodeIds.push(...ids);
      logoId = ids[0] ?? '';
      return { passed: ids.length >= 10, detail: `${ids.length} nodes, logoId=${logoId.substring(0, 12)}` };
    });

    // Step 2: Refine brand shape — add inner highlight
    await step('Refine logo style', async () => {
      if (!logoId) return { passed: false, detail: 'No logo frame to update' };
      const dsl = [
        `U("${logoId}/BrandShape",{cornerRadius:30,` +
          `effects:[` +
          `{type:"DROP_SHADOW",color:{r:0.2,g:0.45,b:1,a:0.6},offset:{x:0,y:8},radius:24,spread:0,visible:true},` +
          `{type:"INNER_SHADOW",color:{r:1,g:1,b:1,a:0.18},offset:{x:0,y:2},radius:4,spread:0,visible:true}` +
          `]})`,
        `U("${logoId}/LogoCard",{cornerRadius:52})`,
      ].join('\n');
      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      return {
        passed: resp.success,
        detail: resp.success ? 'inner shadow + refined radius' : (resp.error?.message ?? 'failed'),
      };
    });

    // Step 3: Screenshot preview
    await step('Screenshot preview', async () => {
      if (!logoId) return { passed: false, detail: 'No logo frame to screenshot' };
      const resp = await transport.sendCommand('GET_SCREENSHOT', { nodeId: logoId, scale: 2 });
      if (resp.success) {
        const data = resp.data as Record<string, unknown>;
        const len = data?.base64 ? String(data.base64).length : 0;
        return { passed: len > 0, detail: `base64 length=${len}` };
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

    return logoId ? [logoId] : allNodeIds;
  }),
];
