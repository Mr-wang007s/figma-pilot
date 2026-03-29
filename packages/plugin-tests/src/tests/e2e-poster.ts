/**
 * E2E: Poster Design + Variant
 *
 * Simulates a designer creating an event poster, finding canvas space,
 * copying it as a dark variant, modifying colors/text, moving it beside
 * the original, replacing a decoration element, then cleaning up.
 *
 * Covered APIs: BATCH_DESIGN (I/C/U/M/R/D — all 6 DSL ops),
 *               FIND_EMPTY_SPACE_ON_CANVAS
 */

import type { TestCase } from '../types.js';
import { e2eTest, collectNodeIds } from '../e2e-helpers.js';

export const e2ePosterTests: TestCase[] = [
  e2eTest('[E2E] Poster + Variant', async (step, transport) => {
    const cleanupIds: string[] = [];
    let posterId = '';
    let variantId = '';

    // Step 1: Create poster — frame + accent bar + title + subtitle + divider + body + deco + footer
    await step('Create poster', async () => {
      const dsl = [
        'poster=I(document,{type:"frame",name:"__e2e_poster__",width:400,height:560,x:99999,y:52000,cornerRadius:16})',
        'accent=I(poster,{type:"rectangle",name:"AccentBar",width:60,height:4,x:170,y:40})',
        'title=I(poster,{type:"text",name:"Title",content:"Design Pilot",fontSize:36,x:80,y:60})',
        'subtitle=I(poster,{type:"text",name:"Subtitle",content:"AI-Powered Design",fontSize:16,x:110,y:110})',
        'divider=I(poster,{type:"rectangle",name:"Divider",width:320,height:1,x:40,y:150})',
        'body=I(poster,{type:"text",name:"Body",content:"Create beautiful designs with AI.",fontSize:14,x:40,y:180})',
        'deco=I(poster,{type:"ellipse",name:"DecoCircle",width:80,height:80,x:160,y:440,opacity:0.3})',
        'footer=I(poster,{type:"text",name:"Footer",content:"figma-pilot v1.0",fontSize:10,x:150,y:530})',
      ].join('\n');

      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };

      const ids = collectNodeIds(resp.data);
      posterId = ids[0] ?? '';
      if (posterId) cleanupIds.push(posterId);
      return { passed: ids.length >= 8, detail: `${ids.length} nodes, posterId=${posterId.substring(0, 12)}` };
    });

    // Step 2: Find empty space to place the variant
    let targetX = 100500;
    let targetY = 52000;
    await step('Find canvas space', async () => {
      if (!posterId) return { passed: false, detail: 'no poster' };
      const resp = await transport.sendCommand('FIND_EMPTY_SPACE_ON_CANVAS', {
        nodeId: posterId, direction: 'right', width: 400, height: 560, padding: 50,
      });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, unknown>;
      targetX = (data?.x as number) ?? targetX;
      targetY = (data?.y as number) ?? targetY;
      return { passed: true, detail: `space at x=${targetX} y=${targetY}` };
    });

    // Step 3: Copy poster as variant
    await step('Copy variant (C)', async () => {
      if (!posterId) return { passed: false, detail: 'no poster' };
      const dsl = `variant=C("${posterId}",document,{name:"__e2e_poster_dark__"})`;
      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };

      const ids = collectNodeIds(resp.data);
      variantId = ids[0] ?? '';
      if (variantId) cleanupIds.push(variantId);
      return { passed: !!variantId, detail: `variantId=${variantId.substring(0, 12)}` };
    });

    // Step 4: Update variant — change title text
    await step('Update variant text (U)', async () => {
      if (!variantId) return { passed: false, detail: 'no variant' };
      const dsl = `U("${variantId}/Title",{content:"Dark Mode"})`;
      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      return { passed: resp.success, detail: resp.success ? 'title updated' : (resp.error?.message ?? 'failed') };
    });

    // Step 5: Move variant to found space
    await step('Move variant (M)', async () => {
      if (!variantId) return { passed: false, detail: 'no variant' };
      const dsl = `M("${variantId}",document)`;
      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      // Also set position
      const posResp = await transport.sendCommand('BATCH_DESIGN', {
        operations: `U("${variantId}",{x:${targetX},y:${targetY}})`,
      });
      return { passed: posResp.success, detail: `moved to x=${targetX}` };
    });

    // Step 6: Replace deco circle with a star in the variant
    await step('Replace element (R)', async () => {
      if (!variantId) return { passed: false, detail: 'no variant' };
      const dsl = `newDeco=R("${variantId}/DecoCircle",{type:"star",name:"DecoStar",width:80,height:80,x:160,y:440,opacity:0.4})`;
      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      return { passed: resp.success, detail: resp.success ? 'ellipse→star replaced' : (resp.error?.message ?? 'failed') };
    });

    return cleanupIds;
  }),
];
