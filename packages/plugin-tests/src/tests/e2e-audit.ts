/**
 * E2E: Design Audit
 *
 * Simulates a design reviewer auditing an inconsistent design file —
 * creates a realistic component card grid with mixed fills, strokes,
 * effects and corner radii, then searches for inconsistencies and
 * batch-replaces non-standard values.
 *
 * Covered APIs: BATCH_DESIGN (I/D), GET_EDITOR_STATE, SET_VIEWPORT,
 *               SEARCH_ALL_UNIQUE_PROPERTIES, REPLACE_ALL_MATCHING_PROPERTIES
 */

import type { TestCase } from '../types.js';
import { e2eTest, collectNodeIds } from '../e2e-helpers.js';

export const e2eAuditTests: TestCase[] = [
  e2eTest('[E2E] Design Audit', async (step, transport) => {
    let rootId = '';

    // Step 1: Create rich audit fixture — a card grid with design inconsistencies
    await step('Create audit fixtures', async () => {
      const dsl = [
        // Root frame — light gray canvas background
        'root=I(document,{type:"frame",name:"__e2e_audit__",width:720,height:520,x:99999,y:53000,' +
          'fills:[{type:"SOLID",color:{r:0.94,g:0.95,b:0.97},opacity:1}],' +
          'effects:[{type:"DROP_SHADOW",color:{r:0,g:0,b:0,a:0.08},offset:{x:0,y:8},radius:24,spread:0,visible:true}]})',

        // Header bar — dark navy
        'header=I(root,{type:"frame",name:"Header",width:720,height:56,x:0,y:0,' +
          'fills:[{type:"SOLID",color:{r:0.1,g:0.13,b:0.2},opacity:1}],' +
          'layoutMode:"HORIZONTAL",itemSpacing:12,' +
          'paddingLeft:24,paddingRight:24,primaryAxisAlignItems:"MIN",counterAxisAlignItems:"CENTER"})',
        'headerTitle=I(header,{type:"text",name:"HeaderTitle",content:"Design Audit Tool",' +
          'fontSize:16,fontWeight:700,' +
          'fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:1}]})',
        'headerBadge=I(header,{type:"frame",name:"Badge",width:72,height:24,' +
          'fills:[{type:"SOLID",color:{r:0.23,g:0.8,b:0.55},opacity:1}],cornerRadius:12})',
        'badgeText=I(headerBadge,{type:"text",name:"BadgeText",content:"AUDIT",' +
          'fontSize:10,fontWeight:700,fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:1}]})',

        // Card 1 — Primary button (correct: cornerRadius=8, blue fill)
        'card1=I(root,{type:"frame",name:"Card_PrimaryBtn",width:160,height:120,x:24,y:80,' +
          'fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:1}],cornerRadius:8,' +
          'strokes:[{type:"SOLID",color:{r:0.87,g:0.89,b:0.93},opacity:1}],strokeWeight:1,' +
          'effects:[{type:"DROP_SHADOW",color:{r:0,g:0,b:0,a:0.06},offset:{x:0,y:2},radius:8,spread:0,visible:true}]})',
        'btn1=I(card1,{type:"rectangle",name:"Btn_Primary",width:120,height:40,x:20,y:20,' +
          'fills:[{type:"SOLID",color:{r:0.23,g:0.51,b:0.96},opacity:1}],cornerRadius:8})',
        'btn1Label=I(card1,{type:"text",name:"Btn_PrimaryLabel",content:"Primary",x:36,y:30,' +
          'fontSize:13,fontWeight:600,fills:[{type:"SOLID",color:{r:0.23,g:0.51,b:0.96},opacity:1}]})',
        'card1Label=I(card1,{type:"text",name:"Card1Title",content:"Primary Button",x:12,y:78,' +
          'fontSize:11,fills:[{type:"SOLID",color:{r:0.4,g:0.45,b:0.55},opacity:1}]})',

        // Card 2 — Secondary button (inconsistency: cornerRadius=6 instead of 8)
        'card2=I(root,{type:"frame",name:"Card_SecondaryBtn",width:160,height:120,x:200,y:80,' +
          'fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:1}],cornerRadius:8,' +
          'strokes:[{type:"SOLID",color:{r:0.87,g:0.89,b:0.93},opacity:1}],strokeWeight:1,' +
          'effects:[{type:"DROP_SHADOW",color:{r:0,g:0,b:0,a:0.06},offset:{x:0,y:2},radius:8,spread:0,visible:true}]})',
        'btn2=I(card2,{type:"rectangle",name:"Btn_Secondary",width:120,height:40,x:20,y:20,' +
          'fills:[{type:"SOLID",color:{r:0.97,g:0.97,b:0.99},opacity:1}],' +
          'strokes:[{type:"SOLID",color:{r:0.23,g:0.51,b:0.96},opacity:1}],strokeWeight:1.5,' +
          'cornerRadius:6})',  // ← inconsistency: should be 8
        'btn2Label=I(card2,{type:"text",name:"Btn_SecondaryLabel",content:"Secondary",x:28,y:30,' +
          'fontSize:13,fontWeight:600,fills:[{type:"SOLID",color:{r:0.23,g:0.51,b:0.96},opacity:1}]})',
        'card2Label=I(card2,{type:"text",name:"Card2Title",content:"Secondary Button",x:12,y:78,' +
          'fontSize:11,fills:[{type:"SOLID",color:{r:0.4,g:0.45,b:0.55},opacity:1}]})',

        // Card 3 — Danger button (inconsistency: cornerRadius=4 instead of 8)
        'card3=I(root,{type:"frame",name:"Card_DangerBtn",width:160,height:120,x:376,y:80,' +
          'fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:1}],cornerRadius:8,' +
          'strokes:[{type:"SOLID",color:{r:0.87,g:0.89,b:0.93},opacity:1}],strokeWeight:1,' +
          'effects:[{type:"DROP_SHADOW",color:{r:0,g:0,b:0,a:0.06},offset:{x:0,y:2},radius:8,spread:0,visible:true}]})',
        'btn3=I(card3,{type:"rectangle",name:"Btn_Danger",width:120,height:40,x:20,y:20,' +
          'fills:[{type:"SOLID",color:{r:0.93,g:0.26,b:0.26},opacity:1}],cornerRadius:4})',  // ← inconsistency
        'btn3Label=I(card3,{type:"text",name:"Btn_DangerLabel",content:"Delete",x:40,y:30,' +
          'fontSize:13,fontWeight:600,fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:1}]})',
        'card3Label=I(card3,{type:"text",name:"Card3Title",content:"Danger Button",x:12,y:78,' +
          'fontSize:11,fills:[{type:"SOLID",color:{r:0.4,g:0.45,b:0.55},opacity:1}]})',

        // Card 4 — Ghost button (inconsistency: cornerRadius=12)
        'card4=I(root,{type:"frame",name:"Card_GhostBtn",width:160,height:120,x:552,y:80,' +
          'fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:1}],cornerRadius:8,' +
          'strokes:[{type:"SOLID",color:{r:0.87,g:0.89,b:0.93},opacity:1}],strokeWeight:1,' +
          'effects:[{type:"DROP_SHADOW",color:{r:0,g:0,b:0,a:0.06},offset:{x:0,y:2},radius:8,spread:0,visible:true}]})',
        'btn4=I(card4,{type:"rectangle",name:"Btn_Ghost",width:120,height:40,x:20,y:20,' +
          'fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:0}],' +
          'strokes:[{type:"SOLID",color:{r:0.5,g:0.52,b:0.6},opacity:1}],strokeWeight:1,' +
          'cornerRadius:12})',  // ← inconsistency
        'btn4Label=I(card4,{type:"text",name:"Btn_GhostLabel",content:"Cancel",x:38,y:30,' +
          'fontSize:13,fontWeight:500,fills:[{type:"SOLID",color:{r:0.3,g:0.33,b:0.42},opacity:1}]})',
        'card4Label=I(card4,{type:"text",name:"Card4Title",content:"Ghost Button",x:12,y:78,' +
          'fontSize:11,fills:[{type:"SOLID",color:{r:0.4,g:0.45,b:0.55},opacity:1}]})',

        // Results panel — audit summary area
        'panel=I(root,{type:"frame",name:"AuditPanel",width:672,height:160,x:24,y:230,' +
          'fills:[{type:"SOLID",color:{r:1,g:0.97,b:0.91},opacity:1}],cornerRadius:12,' +
          'strokes:[{type:"SOLID",color:{r:0.98,g:0.73,b:0.22},opacity:1}],strokeWeight:1.5,' +
          'effects:[{type:"INNER_SHADOW",color:{r:0.98,g:0.73,b:0.22,a:0.12},offset:{x:0,y:2},radius:6,spread:0,visible:true}]})',
        'warningIcon=I(panel,{type:"frame",name:"WarningDot",width:8,height:8,x:20,y:22,' +
          'fills:[{type:"SOLID",color:{r:0.98,g:0.55,b:0.1},opacity:1}],cornerRadius:4})',
        'panelTitle=I(panel,{type:"text",name:"PanelTitle",content:"Inconsistency Report",x:36,y:16,' +
          'fontSize:14,fontWeight:700,fills:[{type:"SOLID",color:{r:0.5,g:0.3,b:0},opacity:1}]})',
        'panelLine1=I(panel,{type:"text",name:"Line1",content:"• Btn_Secondary: cornerRadius=6 (expected 8)",x:20,y:48,' +
          'fontSize:12,fills:[{type:"SOLID",color:{r:0.4,g:0.25,b:0},opacity:1}]})',
        'panelLine2=I(panel,{type:"text",name:"Line2",content:"• Btn_Danger: cornerRadius=4 (expected 8)",x:20,y:70,' +
          'fontSize:12,fills:[{type:"SOLID",color:{r:0.4,g:0.25,b:0},opacity:1}]})',
        'panelLine3=I(panel,{type:"text",name:"Line3",content:"• Btn_Ghost: cornerRadius=12 (expected 8)",x:20,y:92,' +
          'fontSize:12,fills:[{type:"SOLID",color:{r:0.4,g:0.25,b:0},opacity:1}]})',
        'panelFooter=I(panel,{type:"text",name:"PanelFooter",content:"Action: replace all → 8",x:20,y:124,' +
          'fontSize:11,fontWeight:600,fills:[{type:"SOLID",color:{r:0.23,g:0.51,b:0.96},opacity:1}]})',

        // Bottom status bar
        'status=I(root,{type:"frame",name:"StatusBar",width:720,height:40,x:0,y:480,' +
          'fills:[{type:"SOLID",color:{r:0.1,g:0.13,b:0.2},opacity:1}],' +
          'layoutMode:"HORIZONTAL",itemSpacing:8,' +
          'paddingLeft:24,paddingRight:24,primaryAxisAlignItems:"MIN",counterAxisAlignItems:"CENTER"})',
        'statusDot=I(status,{type:"frame",name:"StatusDot",width:8,height:8,' +
          'fills:[{type:"SOLID",color:{r:0.23,g:0.8,b:0.55},opacity:1}],cornerRadius:4})',
        'statusText=I(status,{type:"text",name:"StatusText",content:"Audit complete — 3 issues found",' +
          'fontSize:12,fills:[{type:"SOLID",color:{r:0.7,g:0.75,b:0.85},opacity:1}]})',
      ].join('\n');

      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };

      const ids = collectNodeIds(resp.data);
      rootId = ids[0] ?? '';
      return { passed: ids.length >= 10, detail: `${ids.length} fixture nodes created` };
    });

    // Step 2: Check editor state
    await step('Get editor state', async () => {
      const resp = await transport.sendCommand('GET_EDITOR_STATE', {});
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, unknown>;
      return {
        passed: true,
        detail: `file="${data?.fileName}" page="${(data?.currentPage as Record<string, unknown>)?.name}"`,
      };
    });

    // Step 3: Focus viewport on the audit frame
    await step('Focus viewport (nodeId)', async () => {
      if (!rootId) return { passed: false, detail: 'no rootId' };
      const resp = await transport.sendCommand('SET_VIEWPORT', { nodeId: rootId });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, unknown>;
      return { passed: !!data?.success, detail: 'viewport centered on audit frame' };
    });

    // Step 4: Set viewport by coordinates (x/y/zoom mode)
    await step('Set viewport (x/y/zoom)', async () => {
      const resp = await transport.sendCommand('SET_VIEWPORT', { x: 99999, y: 53000, zoom: 0.75 });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, unknown>;
      const vp = data?.viewport as Record<string, unknown> | undefined;
      return { passed: !!data?.success, detail: `zoom=${vp?.zoom}` };
    });

    // Step 5: Search unique properties — find all cornerRadius values
    await step('Search unique cornerRadius values', async () => {
      if (!rootId) return { passed: false, detail: 'no rootId' };
      const resp = await transport.sendCommand('SEARCH_ALL_UNIQUE_PROPERTIES', {
        parentIds: [rootId],
        properties: ['fillColor', 'cornerRadius'],
      });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, string[]>;
      const fills = data?.fillColor ?? [];
      const radii = data?.cornerRadius ?? [];
      return {
        passed: radii.length > 1,
        detail: `${fills.length} colors, radii=[${radii.join(',')}]`,
      };
    });

    // Step 6: Replace non-standard cornerRadius values → 8
    await step('Normalize cornerRadius 4,6,12 → 8', async () => {
      if (!rootId) return { passed: false, detail: 'no rootId' };
      const resp = await transport.sendCommand('REPLACE_ALL_MATCHING_PROPERTIES', {
        parentIds: [rootId],
        properties: {
          cornerRadius: [
            { from: '4', to: '8' },
            { from: '6', to: '8' },
            { from: '12', to: '8' },
          ],
        },
      });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, unknown>;
      return { passed: true, detail: `replaced=${data?.replaced ?? 0}` };
    });

    // Step 7: Verify — only cornerRadius=8 should remain on buttons
    await step('Verify normalization', async () => {
      if (!rootId) return { passed: false, detail: 'no rootId' };
      const resp = await transport.sendCommand('SEARCH_ALL_UNIQUE_PROPERTIES', {
        parentIds: [rootId],
        properties: ['cornerRadius'],
      });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, string[]>;
      const radii = data?.cornerRadius ?? [];
      const hasInconsistency = radii.some((r) => r === '4' || r === '6' || r === '12');
      return {
        passed: !hasInconsistency,
        detail: `radii=[${radii.join(',')}] ${hasInconsistency ? '⚠ inconsistency remains' : '✓ all normalized'}`,
      };
    });

    return rootId ? [rootId] : [];
  }),
];
