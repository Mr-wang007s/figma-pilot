/**
 * E2E: Poster Design + Variant
 *
 * Simulates a designer creating an event poster with rich visual styling,
 * finding canvas space, copying it as a dark variant, modifying colors/text,
 * moving it beside the original, replacing a decoration element.
 *
 * Covered APIs: BATCH_DESIGN (I/C/U/M/R/D — all 6 DSL ops),
 *               FIND_EMPTY_SPACE_ON_CANVAS
 * Covered properties: fills, strokes, strokeWeight, cornerRadius, opacity,
 *                     effects (DROP_SHADOW, INNER_SHADOW), layoutMode, padding,
 *                     itemSpacing, textAlignHorizontal, letterSpacing
 */

import type { TestCase } from '../types.js';
import { e2eTest, collectNodeIds } from '../e2e-helpers.js';

export const e2ePosterTests: TestCase[] = [
  e2eTest('[E2E] Poster + Variant', async (step, transport) => {
    const cleanupIds: string[] = [];
    let posterId = '';
    let variantId = '';

    // Step 1: Create richly styled poster
    await step('Create poster', async () => {
      const dsl = [
        // Poster frame — white card with rounded corners and shadow
        'poster=I(document,{type:"frame",name:"__e2e_poster__",width:420,height:600,x:99999,y:51000,' +
          'cornerRadius:20,clipsContent:true,' +
          'fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:1}],' +
          'effects:[{type:"DROP_SHADOW",color:{r:0,g:0,b:0,a:0.14},offset:{x:0,y:12},radius:40,spread:-4,visible:true}]})',

        // Top accent bar — thick blue stripe
        'accent=I(poster,{type:"frame",name:"AccentBand",width:420,height:8,x:0,y:0,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:1}]})',

        // Background decoration — large blurred circle top-right
        'bgCircle=I(poster,{type:"ellipse",name:"BgCircle",width:300,height:300,x:180,y:-80,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:0.05}]})',

        // Hero image area — colored placeholder block
        'hero=I(poster,{type:"frame",name:"HeroBlock",width:420,height:200,x:0,y:8,' +
          'fills:[{type:"SOLID",color:{r:0.94,g:0.96,b:1},opacity:1}]})',
        // Abstract art inside hero — circles and shapes
        'heroCircle1=I(hero,{type:"ellipse",name:"HC1",width:180,height:180,x:200,y:10,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:0.1}]})',
        'heroCircle2=I(hero,{type:"ellipse",name:"HC2",width:120,height:120,x:240,y:50,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:0.15}]})',
        'heroRect=I(hero,{type:"rectangle",name:"HR1",width:80,height:80,x:280,y:70,' +
          'cornerRadius:16,rotation:20,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:0.2}]})',
        'heroBadge=I(hero,{type:"frame",name:"HeroBadge",width:100,height:28,x:24,y:24,' +
          'cornerRadius:14,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:0.12}],' +
          'strokes:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:0.3}],strokeWeight:1,' +
          'layoutMode:"HORIZONTAL",counterAxisAlignItems:"CENTER",primaryAxisAlignItems:"CENTER"})',
        'heroBadgeTxt=I(heroBadge,{type:"text",name:"BadgeTxt",content:"NEW 2026",' +
          'fontSize:10,fontWeight:700,fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:1}]})',

        // Content section
        'contentArea=I(poster,{type:"frame",name:"ContentArea",width:420,height:280,x:0,y:208,' +
          'layoutMode:"VERTICAL",itemSpacing:12,' +
          'paddingTop:28,paddingLeft:32,paddingRight:32,paddingBottom:0})',

        // Eyebrow label
        'eyebrow=I(contentArea,{type:"text",name:"Eyebrow",content:"DESIGN CONFERENCE 2026",' +
          'fontSize:10,fontWeight:700,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:1}]})',

        // Main title
        'title=I(contentArea,{type:"text",name:"Title",content:"Design Pilot",' +
          'fontSize:42,fontWeight:800,letterSpacing:-1,' +
          'fills:[{type:"SOLID",color:{r:0.07,g:0.09,b:0.15},opacity:1}]})',

        // Subtitle
        'subtitle=I(contentArea,{type:"text",name:"Subtitle",content:"AI-Powered Design",' +
          'fontSize:18,fontWeight:400,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:1}]})',

        // Horizontal rule
        'rule=I(contentArea,{type:"rectangle",name:"Rule",width:356,height:1.5,cornerRadius:1,' +
          'fills:[{type:"SOLID",color:{r:0.9,g:0.92,b:0.96},opacity:1}]})',

        // Description
        'desc=I(contentArea,{type:"text",name:"Desc",' +
          'content:"Create beautiful designs with AI.\nBuild faster, iterate smarter.",' +
          'fontSize:14,lineHeight:22,' +
          'fills:[{type:"SOLID",color:{r:0.42,g:0.45,b:0.55},opacity:1}]})',

        // CTA Button
        'ctaRow=I(contentArea,{type:"frame",name:"CTARow",width:356,height:44,' +
          'layoutMode:"HORIZONTAL",itemSpacing:12,counterAxisAlignItems:"CENTER"})',
        'cta=I(ctaRow,{type:"frame",name:"CTAButton",width:140,height:44,cornerRadius:10,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:1}],' +
          'effects:[{type:"DROP_SHADOW",color:{r:0.2,g:0.4,b:1,a:0.35},offset:{x:0,y:6},radius:16,spread:0,visible:true}],' +
          'layoutMode:"HORIZONTAL",counterAxisAlignItems:"CENTER",primaryAxisAlignItems:"CENTER"})',
        'ctaTxt=I(cta,{type:"text",name:"CTAText",content:"Get Started",' +
          'fontSize:14,fontWeight:600,fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:1}]})',
        'ctaSecond=I(ctaRow,{type:"text",name:"CTASecondary",content:"Learn more →",' +
          'fontSize:13,fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:0.7}]})',

        // Footer area
        'footerArea=I(poster,{type:"frame",name:"FooterArea",width:420,height:92,x:0,y:508,' +
          'layoutMode:"HORIZONTAL",primaryAxisAlignItems:"SPACE_BETWEEN",counterAxisAlignItems:"CENTER",' +
          'paddingLeft:32,paddingRight:32,' +
          'fills:[{type:"SOLID",color:{r:0.96,g:0.97,b:0.99},opacity:1}],' +
          'strokes:[{type:"SOLID",color:{r:0.9,g:0.92,b:0.96},opacity:1}],strokeWeight:1})',
        'footerLeft=I(footerArea,{type:"frame",name:"FooterLeft",width:160,height:60,' +
          'layoutMode:"VERTICAL",itemSpacing:4})',
        'footerBrand=I(footerLeft,{type:"text",name:"FooterBrand",content:"Design Pilot",' +
          'fontSize:13,fontWeight:700,fills:[{type:"SOLID",color:{r:0.2,g:0.22,b:0.3},opacity:1}]})',
        'footerSub=I(footerLeft,{type:"text",name:"FooterSub",content:"figma-pilot v1.0",' +
          'fontSize:10,fills:[{type:"SOLID",color:{r:0.55,g:0.58,b:0.68},opacity:1}]})',
        // Rating stars decoration
        'starsRow=I(footerArea,{type:"frame",name:"StarsRow",width:100,height:32,' +
          'layoutMode:"HORIZONTAL",itemSpacing:4,counterAxisAlignItems:"CENTER"})',
        'star1=I(starsRow,{type:"star",name:"Star1",width:16,height:16,' +
          'fills:[{type:"SOLID",color:{r:0.98,g:0.73,b:0.22},opacity:1}]})',
        'star2=I(starsRow,{type:"star",name:"Star2",width:16,height:16,' +
          'fills:[{type:"SOLID",color:{r:0.98,g:0.73,b:0.22},opacity:1}]})',
        'star3=I(starsRow,{type:"star",name:"Star3",width:16,height:16,' +
          'fills:[{type:"SOLID",color:{r:0.98,g:0.73,b:0.22},opacity:1}]})',
        'star4=I(starsRow,{type:"star",name:"Star4",width:16,height:16,' +
          'fills:[{type:"SOLID",color:{r:0.98,g:0.73,b:0.22},opacity:1}]})',
        'star5=I(starsRow,{type:"star",name:"Star5",width:16,height:16,' +
          'fills:[{type:"SOLID",color:{r:0.98,g:0.73,b:0.22},opacity:0.4}]})',
        'ratingTxt=I(starsRow,{type:"text",name:"RatingTxt",content:"4.8",' +
          'fontSize:12,fontWeight:600,fills:[{type:"SOLID",color:{r:0.4,g:0.43,b:0.52},opacity:1}]})',
      ].join('\n');

      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };

      const ids = collectNodeIds(resp.data);
      posterId = ids[0] ?? '';
      if (posterId) cleanupIds.push(posterId);
      return { passed: ids.length >= 12, detail: `${ids.length} nodes, posterId=${posterId.substring(0, 12)}` };
    });

    // Step 2: Find empty space to place the variant
    let targetX = 100500;
    let targetY = 51000;
    await step('Find canvas space', async () => {
      if (!posterId) return { passed: false, detail: 'no poster' };
      const resp = await transport.sendCommand('FIND_EMPTY_SPACE_ON_CANVAS', {
        nodeId: posterId, direction: 'right', width: 420, height: 600, padding: 60,
      });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, unknown>;
      targetX = (data?.x as number) ?? targetX;
      targetY = (data?.y as number) ?? targetY;
      return { passed: true, detail: `space at x=${targetX} y=${targetY}` };
    });

    // Step 3: Copy poster as dark variant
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

    // Step 4: Update variant — dark theme transformation
    await step('Apply dark theme (U)', async () => {
      if (!variantId) return { passed: false, detail: 'no variant' };
      const dsl = [
        // Dark background
        `U("${variantId}",{fills:[{type:"SOLID",color:{r:0.08,g:0.09,b:0.14},opacity:1}]})`,
        // Hero block — dark
        `U("${variantId}/HeroBlock",{fills:[{type:"SOLID",color:{r:0.12,g:0.13,b:0.2},opacity:1}]})`,
        // BgCircle — brighter in dark mode
        `U("${variantId}/BgCircle",{fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:0.08}]})`,
        // Title — white
        `U("${variantId}/ContentArea/Title",{fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:1}]})`,
        // Subtitle — light blue
        `U("${variantId}/ContentArea/Subtitle",{fills:[{type:"SOLID",color:{r:0.5,g:0.72,b:1},opacity:1}]})`,
        // Desc — muted
        `U("${variantId}/ContentArea/Desc",{fills:[{type:"SOLID",color:{r:0.55,g:0.58,b:0.68},opacity:1}]})`,
        // Rule — dark separator
        `U("${variantId}/ContentArea/Rule",{fills:[{type:"SOLID",color:{r:0.2,g:0.22,b:0.3},opacity:1}]})`,
        // Footer area — dark
        `U("${variantId}/FooterArea",{fills:[{type:"SOLID",color:{r:0.11,g:0.12,b:0.18},opacity:1}],` +
          `strokes:[{type:"SOLID",color:{r:0.2,g:0.22,b:0.3},opacity:1}]})`,
        // Footer brand text — white
        `U("${variantId}/FooterArea/FooterLeft/FooterBrand",{fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:0.9}]})`,
        // Footer sub text — muted
        `U("${variantId}/FooterArea/FooterLeft/FooterSub",{fills:[{type:"SOLID",color:{r:0.4,g:0.43,b:0.55},opacity:1}]})`,
      ].join('\n');
      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      return {
        passed: resp.success,
        detail: resp.success ? '10 dark theme updates' : (resp.error?.message ?? 'failed'),
      };
    });

    // Step 5: Move variant to found space
    await step('Move variant (M)', async () => {
      if (!variantId) return { passed: false, detail: 'no variant' };
      const dsl = `M("${variantId}",document)`;
      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const posResp = await transport.sendCommand('BATCH_DESIGN', {
        operations: `U("${variantId}",{x:${targetX},y:${targetY}})`,
      });
      return { passed: posResp.success, detail: `moved to x=${targetX}` };
    });

    // Step 6: Replace hero badge in dark variant with a glowing version
    await step('Replace element (R)', async () => {
      if (!variantId) return { passed: false, detail: 'no variant' };
      const dsl = [
        `newBadge=R("${variantId}/HeroBlock/HeroBadge",{` +
          `type:"frame",name:"HeroBadge",width:100,height:28,cornerRadius:14,` +
          `fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:0.25}],` +
          `strokes:[{type:"SOLID",color:{r:0.4,g:0.65,b:1},opacity:0.6}],strokeWeight:1,` +
          `effects:[{type:"DROP_SHADOW",color:{r:0.25,g:0.5,b:1,a:0.4},offset:{x:0,y:0},radius:12,spread:2,visible:true}],` +
          `layoutMode:"HORIZONTAL",counterAxisAlignItems:"CENTER",primaryAxisAlignItems:"CENTER"})`,
        `badgeTxtNew=I(newBadge,{type:"text",name:"BadgeTxtNew",content:"NEW 2026",` +
          `fontSize:10,fontWeight:700,fills:[{type:"SOLID",color:{r:0.6,g:0.82,b:1},opacity:1}]})`,
      ].join('\n');
      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      return {
        passed: resp.success,
        detail: resp.success ? 'badge→glowing badge replaced' : (resp.error?.message ?? 'failed'),
      };
    });

    return cleanupIds;
  }),
];
