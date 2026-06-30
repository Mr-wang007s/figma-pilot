/**
 * E2E: Dashboard UI Page
 *
 * Simulates a designer building a complete dashboard layout with auto-layout,
 * styled sections, colors, and realistic content. Then inspects it through
 * search, layout snapshot, styles/components discovery, and screenshot.
 *
 * Covered APIs: BATCH_DESIGN (I/D), BATCH_GET, SNAPSHOT_LAYOUT,
 *               GET_LOCAL_STYLES, GET_LOCAL_COMPONENTS, GET_SCREENSHOT
 * Covered properties: layoutMode, itemSpacing, padding, fills, cornerRadius,
 *                     primaryAxisAlignItems, counterAxisAlignItems, effects
 */

import type { TestCase } from '../types.js';
import { e2eTest, collectNodeIds } from '../e2e-helpers.js';

export const e2eDashboardTests: TestCase[] = [
  e2eTest('[E2E] Dashboard UI', async (step, transport) => {
    let rootId = '';
    const allNodeIds: string[] = [];

    // Step 1: Create root dashboard frame — full page with header, sidebar, content, footer
    await step('Create dashboard layout', async () => {
      const dsl = [
        // Root — full-page dashboard frame
        'root=I(document,{type:"frame",name:"__e2e_dashboard__",width:1024,height:768,x:99999,y:50000,' +
          'fills:[{type:"SOLID",color:{r:0.95,g:0.96,b:0.98},opacity:1}],' +
          'clipsContent:true,' +
          'effects:[{type:"DROP_SHADOW",color:{r:0,g:0,b:0,a:0.15},offset:{x:0,y:4},radius:20,spread:0,visible:true}]})',

        // ── Header bar ────────────────────────────────────
        'header=I(root,{type:"frame",name:"Header",width:1024,height:60,x:0,y:0,' +
          'layoutMode:"HORIZONTAL",primaryAxisAlignItems:"SPACE_BETWEEN",counterAxisAlignItems:"CENTER",' +
          'paddingLeft:28,paddingRight:28,' +
          'fills:[{type:"SOLID",color:{r:0.11,g:0.13,b:0.2},opacity:1}],' +
          'effects:[{type:"DROP_SHADOW",color:{r:0,g:0,b:0,a:0.2},offset:{x:0,y:2},radius:8,spread:0,visible:true}]})',
        'headerLogo=I(header,{type:"frame",name:"HeaderLogo",width:120,height:32,' +
          'layoutMode:"HORIZONTAL",itemSpacing:8,counterAxisAlignItems:"CENTER"})',
        'logoDot=I(headerLogo,{type:"ellipse",name:"LogoDot",width:24,height:24,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.52,b:1},opacity:1}]})',
        'logoText=I(headerLogo,{type:"text",name:"LogoText",content:"Dashboard",' +
          'fontSize:16,fontWeight:700,fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:1}]})',
        'headerRight=I(header,{type:"frame",name:"HeaderRight",width:200,height:32,' +
          'layoutMode:"HORIZONTAL",itemSpacing:16,counterAxisAlignItems:"CENTER",primaryAxisAlignItems:"MAX"})',
        'notifBell=I(headerRight,{type:"frame",name:"NotifBell",width:32,height:32,cornerRadius:16,' +
          'fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:0.1}]})',
        'avatarCircle=I(headerRight,{type:"ellipse",name:"Avatar",width:32,height:32,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.52,b:1},opacity:0.8}]})',
        'headerUser=I(headerRight,{type:"text",name:"UserName",content:"Tom Wang",' +
          'fontSize:13,fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:0.75}]})',

        // ── Body row: Sidebar + Content ────────────────────
        'body=I(root,{type:"frame",name:"Body",width:1024,height:668,x:0,y:60,' +
          'layoutMode:"HORIZONTAL",itemSpacing:0})',

        // Sidebar
        'sidebar=I(body,{type:"frame",name:"Sidebar",width:220,height:668,' +
          'layoutMode:"VERTICAL",itemSpacing:4,paddingTop:20,paddingLeft:12,paddingRight:12,' +
          'fills:[{type:"SOLID",color:{r:0.93,g:0.94,b:0.97},opacity:1}],' +
          'strokes:[{type:"SOLID",color:{r:0.88,g:0.9,b:0.94},opacity:1}],strokeWeight:1})',

        // Nav items
        'nav1=I(sidebar,{type:"frame",name:"NavOverview",width:196,height:40,' +
          'layoutMode:"HORIZONTAL",counterAxisAlignItems:"CENTER",itemSpacing:10,paddingLeft:14,' +
          'cornerRadius:10,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:1}],' +
          'effects:[{type:"DROP_SHADOW",color:{r:0.25,g:0.48,b:1,a:0.3},offset:{x:0,y:4},radius:12,spread:0,visible:true}]})',
        'nav1dot=I(nav1,{type:"ellipse",name:"NavDot1",width:8,height:8,' +
          'fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:0.8}]})',
        'nav1t=I(nav1,{type:"text",name:"NavText1",content:"Overview",' +
          'fontSize:13,fontWeight:600,fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:1}]})',

        'nav2=I(sidebar,{type:"frame",name:"NavAnalytics",width:196,height:40,' +
          'layoutMode:"HORIZONTAL",counterAxisAlignItems:"CENTER",itemSpacing:10,paddingLeft:14,' +
          'cornerRadius:10,fills:[]})',
        'nav2dot=I(nav2,{type:"ellipse",name:"NavDot2",width:8,height:8,' +
          'fills:[{type:"SOLID",color:{r:0.4,g:0.45,b:0.55},opacity:0.5}]})',
        'nav2t=I(nav2,{type:"text",name:"NavText2",content:"Analytics",' +
          'fontSize:13,fills:[{type:"SOLID",color:{r:0.35,g:0.38,b:0.45},opacity:1}]})',

        'nav3=I(sidebar,{type:"frame",name:"NavReports",width:196,height:40,' +
          'layoutMode:"HORIZONTAL",counterAxisAlignItems:"CENTER",itemSpacing:10,paddingLeft:14,' +
          'cornerRadius:10,fills:[]})',
        'nav3dot=I(nav3,{type:"ellipse",name:"NavDot3",width:8,height:8,' +
          'fills:[{type:"SOLID",color:{r:0.4,g:0.45,b:0.55},opacity:0.5}]})',
        'nav3t=I(nav3,{type:"text",name:"NavText3",content:"Reports",' +
          'fontSize:13,fills:[{type:"SOLID",color:{r:0.35,g:0.38,b:0.45},opacity:1}]})',

        'nav4=I(sidebar,{type:"frame",name:"NavUsers",width:196,height:40,' +
          'layoutMode:"HORIZONTAL",counterAxisAlignItems:"CENTER",itemSpacing:10,paddingLeft:14,' +
          'cornerRadius:10,fills:[]})',
        'nav4dot=I(nav4,{type:"ellipse",name:"NavDot4",width:8,height:8,' +
          'fills:[{type:"SOLID",color:{r:0.4,g:0.45,b:0.55},opacity:0.5}]})',
        'nav4t=I(nav4,{type:"text",name:"NavText4",content:"Users",' +
          'fontSize:13,fills:[{type:"SOLID",color:{r:0.35,g:0.38,b:0.45},opacity:1}]})',

        // Sidebar divider
        'sideDiv=I(sidebar,{type:"rectangle",name:"SideDiv",width:196,height:1,' +
          'fills:[{type:"SOLID",color:{r:0.85,g:0.87,b:0.92},opacity:1}]})',

        'nav5=I(sidebar,{type:"frame",name:"NavSettings",width:196,height:40,' +
          'layoutMode:"HORIZONTAL",counterAxisAlignItems:"CENTER",itemSpacing:10,paddingLeft:14,' +
          'cornerRadius:10,fills:[]})',
        'nav5dot=I(nav5,{type:"ellipse",name:"NavDot5",width:8,height:8,' +
          'fills:[{type:"SOLID",color:{r:0.4,g:0.45,b:0.55},opacity:0.5}]})',
        'nav5t=I(nav5,{type:"text",name:"NavText5",content:"Settings",' +
          'fontSize:13,fills:[{type:"SOLID",color:{r:0.35,g:0.38,b:0.45},opacity:1}]})',

        // Content area
        'content=I(body,{type:"frame",name:"Content",width:804,height:668,' +
          'layoutMode:"VERTICAL",itemSpacing:24,' +
          'paddingTop:28,paddingLeft:28,paddingRight:28,paddingBottom:28,' +
          'fills:[{type:"SOLID",color:{r:1,g:1,b:1},opacity:1}]})',

        // Page title row
        'titleRow=I(content,{type:"frame",name:"TitleRow",width:748,height:36,' +
          'layoutMode:"HORIZONTAL",primaryAxisAlignItems:"SPACE_BETWEEN",counterAxisAlignItems:"CENTER"})',
        'pageTitle=I(titleRow,{type:"text",name:"PageTitle",content:"Overview",' +
          'fontSize:24,fontWeight:700,fills:[{type:"SOLID",color:{r:0.1,g:0.12,b:0.18},opacity:1}]})',
        'dateTag=I(titleRow,{type:"frame",name:"DateTag",width:120,height:28,cornerRadius:6,' +
          'fills:[{type:"SOLID",color:{r:0.94,g:0.96,b:1},opacity:1}],' +
          'layoutMode:"HORIZONTAL",counterAxisAlignItems:"CENTER",primaryAxisAlignItems:"CENTER"})',
        'dateTxt=I(dateTag,{type:"text",name:"DateText",content:"Mar 2026",' +
          'fontSize:12,fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:1}]})',

        // Stat cards row — 4 cards
        'cardRow=I(content,{type:"frame",name:"StatCards",width:748,height:108,' +
          'layoutMode:"HORIZONTAL",itemSpacing:16})',

        // Card 1 — Users (blue)
        'c1=I(cardRow,{type:"frame",name:"CardUsers",width:175,height:108,' +
          'layoutMode:"VERTICAL",itemSpacing:6,paddingTop:18,paddingLeft:18,paddingRight:18,paddingBottom:18,' +
          'cornerRadius:14,' +
          'fills:[{type:"SOLID",color:{r:0.93,g:0.95,b:1},opacity:1}],' +
          'strokes:[{type:"SOLID",color:{r:0.8,g:0.86,b:0.98},opacity:1}],strokeWeight:1,' +
          'effects:[{type:"DROP_SHADOW",color:{r:0.2,g:0.4,b:1,a:0.07},offset:{x:0,y:4},radius:12,spread:0,visible:true}]})',
        'c1lbl=I(c1,{type:"text",name:"C1Label",content:"Total Users",' +
          'fontSize:11,fills:[{type:"SOLID",color:{r:0.4,g:0.5,b:0.7},opacity:1}]})',
        'c1val=I(c1,{type:"text",name:"C1Value",content:"12,847",' +
          'fontSize:26,fontWeight:700,fills:[{type:"SOLID",color:{r:0.1,g:0.15,b:0.25},opacity:1}]})',
        'c1trend=I(c1,{type:"text",name:"C1Trend",content:"↑ +8.4%",' +
          'fontSize:11,fills:[{type:"SOLID",color:{r:0.15,g:0.65,b:0.4},opacity:1}]})',

        // Card 2 — Revenue (green)
        'c2=I(cardRow,{type:"frame",name:"CardRevenue",width:175,height:108,' +
          'layoutMode:"VERTICAL",itemSpacing:6,paddingTop:18,paddingLeft:18,paddingRight:18,paddingBottom:18,' +
          'cornerRadius:14,' +
          'fills:[{type:"SOLID",color:{r:0.92,g:0.98,b:0.94},opacity:1}],' +
          'strokes:[{type:"SOLID",color:{r:0.78,g:0.93,b:0.83},opacity:1}],strokeWeight:1,' +
          'effects:[{type:"DROP_SHADOW",color:{r:0.1,g:0.65,b:0.35,a:0.07},offset:{x:0,y:4},radius:12,spread:0,visible:true}]})',
        'c2lbl=I(c2,{type:"text",name:"C2Label",content:"Revenue",' +
          'fontSize:11,fills:[{type:"SOLID",color:{r:0.25,g:0.5,b:0.35},opacity:1}]})',
        'c2val=I(c2,{type:"text",name:"C2Value",content:"$48.2K",' +
          'fontSize:26,fontWeight:700,fills:[{type:"SOLID",color:{r:0.05,g:0.2,b:0.1},opacity:1}]})',
        'c2trend=I(c2,{type:"text",name:"C2Trend",content:"↑ +12.1%",' +
          'fontSize:11,fills:[{type:"SOLID",color:{r:0.15,g:0.65,b:0.4},opacity:1}]})',

        // Card 3 — Active (amber)
        'c3=I(cardRow,{type:"frame",name:"CardActive",width:175,height:108,' +
          'layoutMode:"VERTICAL",itemSpacing:6,paddingTop:18,paddingLeft:18,paddingRight:18,paddingBottom:18,' +
          'cornerRadius:14,' +
          'fills:[{type:"SOLID",color:{r:1,g:0.97,b:0.91},opacity:1}],' +
          'strokes:[{type:"SOLID",color:{r:0.98,g:0.87,b:0.65},opacity:1}],strokeWeight:1,' +
          'effects:[{type:"DROP_SHADOW",color:{r:0.9,g:0.6,b:0.1,a:0.07},offset:{x:0,y:4},radius:12,spread:0,visible:true}]})',
        'c3lbl=I(c3,{type:"text",name:"C3Label",content:"Active Sessions",' +
          'fontSize:11,fills:[{type:"SOLID",color:{r:0.55,g:0.38,b:0.05},opacity:1}]})',
        'c3val=I(c3,{type:"text",name:"C3Value",content:"3,291",' +
          'fontSize:26,fontWeight:700,fills:[{type:"SOLID",color:{r:0.3,g:0.18,b:0},opacity:1}]})',
        'c3trend=I(c3,{type:"text",name:"C3Trend",content:"↓ -2.3%",' +
          'fontSize:11,fills:[{type:"SOLID",color:{r:0.85,g:0.3,b:0.2},opacity:1}]})',

        // Card 4 — Errors (red)
        'c4=I(cardRow,{type:"frame",name:"CardErrors",width:175,height:108,' +
          'layoutMode:"VERTICAL",itemSpacing:6,paddingTop:18,paddingLeft:18,paddingRight:18,paddingBottom:18,' +
          'cornerRadius:14,' +
          'fills:[{type:"SOLID",color:{r:1,g:0.94,b:0.93},opacity:1}],' +
          'strokes:[{type:"SOLID",color:{r:0.98,g:0.82,b:0.8},opacity:1}],strokeWeight:1,' +
          'effects:[{type:"DROP_SHADOW",color:{r:0.9,g:0.2,b:0.15,a:0.07},offset:{x:0,y:4},radius:12,spread:0,visible:true}]})',
        'c4lbl=I(c4,{type:"text",name:"C4Label",content:"Error Rate",' +
          'fontSize:11,fills:[{type:"SOLID",color:{r:0.6,g:0.2,b:0.15},opacity:1}]})',
        'c4val=I(c4,{type:"text",name:"C4Value",content:"0.24%",' +
          'fontSize:26,fontWeight:700,fills:[{type:"SOLID",color:{r:0.5,g:0.1,b:0.05},opacity:1}]})',
        'c4trend=I(c4,{type:"text",name:"C4Trend",content:"↓ -0.08%",' +
          'fontSize:11,fills:[{type:"SOLID",color:{r:0.15,g:0.65,b:0.4},opacity:1}]})',

        // Chart section
        'chartSection=I(content,{type:"frame",name:"ChartSection",width:748,height:240,' +
          'layoutMode:"HORIZONTAL",itemSpacing:16})',

        // Main chart area
        'chart=I(chartSection,{type:"frame",name:"MainChart",width:480,height:240,' +
          'cornerRadius:14,' +
          'fills:[{type:"SOLID",color:{r:0.97,g:0.98,b:1},opacity:1}],' +
          'strokes:[{type:"SOLID",color:{r:0.88,g:0.9,b:0.95},opacity:1}],strokeWeight:1,' +
          'paddingTop:16,paddingLeft:16,paddingRight:16,paddingBottom:16,' +
          'layoutMode:"VERTICAL",itemSpacing:12})',
        'chartTitle=I(chart,{type:"text",name:"ChartTitle",content:"User Growth · Last 7 Days",' +
          'fontSize:13,fontWeight:600,fills:[{type:"SOLID",color:{r:0.2,g:0.22,b:0.3},opacity:1}]})',
        // Simulated bar chart row
        'bars=I(chart,{type:"frame",name:"Bars",width:448,height:160,' +
          'layoutMode:"HORIZONTAL",itemSpacing:10,counterAxisAlignItems:"MAX",paddingTop:8})',
        'bar1=I(bars,{type:"rectangle",name:"Bar1",width:52,height:80,cornerRadius:4,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:0.3}]})',
        'bar2=I(bars,{type:"rectangle",name:"Bar2",width:52,height:100,cornerRadius:4,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:0.45}]})',
        'bar3=I(bars,{type:"rectangle",name:"Bar3",width:52,height:120,cornerRadius:4,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:0.6}]})',
        'bar4=I(bars,{type:"rectangle",name:"Bar4",width:52,height:90,cornerRadius:4,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:0.45}]})',
        'bar5=I(bars,{type:"rectangle",name:"Bar5",width:52,height:140,cornerRadius:4,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:0.8}]})',
        'bar6=I(bars,{type:"rectangle",name:"Bar6",width:52,height:160,cornerRadius:4,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:1}],' +
          'effects:[{type:"DROP_SHADOW",color:{r:0.2,g:0.45,b:1,a:0.3},offset:{x:0,y:4},radius:8,spread:0,visible:true}]})',
        'bar7=I(bars,{type:"rectangle",name:"Bar7",width:52,height:150,cornerRadius:4,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:0.9}]})',

        // Activity list (right panel)
        'activity=I(chartSection,{type:"frame",name:"ActivityList",width:252,height:240,' +
          'cornerRadius:14,' +
          'fills:[{type:"SOLID",color:{r:0.97,g:0.98,b:1},opacity:1}],' +
          'strokes:[{type:"SOLID",color:{r:0.88,g:0.9,b:0.95},opacity:1}],strokeWeight:1,' +
          'paddingTop:16,paddingLeft:16,paddingRight:16,' +
          'layoutMode:"VERTICAL",itemSpacing:4})',
        'actTitle=I(activity,{type:"text",name:"ActivityTitle",content:"Recent Activity",' +
          'fontSize:13,fontWeight:600,fills:[{type:"SOLID",color:{r:0.2,g:0.22,b:0.3},opacity:1}]})',
        'actDiv=I(activity,{type:"rectangle",name:"ActDiv",width:220,height:1,' +
          'fills:[{type:"SOLID",color:{r:0.88,g:0.9,b:0.95},opacity:1}]})',

        // Activity rows
        'act1=I(activity,{type:"frame",name:"Act1",width:220,height:36,' +
          'layoutMode:"HORIZONTAL",counterAxisAlignItems:"CENTER",itemSpacing:8})',
        'act1dot=I(act1,{type:"ellipse",name:"Act1Dot",width:8,height:8,' +
          'fills:[{type:"SOLID",color:{r:0.15,g:0.65,b:0.4},opacity:1}]})',
        'act1txt=I(act1,{type:"text",name:"Act1Text",content:"New signup: alice@ex.com",' +
          'fontSize:11,fills:[{type:"SOLID",color:{r:0.3,g:0.33,b:0.42},opacity:1}]})',

        'act2=I(activity,{type:"frame",name:"Act2",width:220,height:36,' +
          'layoutMode:"HORIZONTAL",counterAxisAlignItems:"CENTER",itemSpacing:8})',
        'act2dot=I(act2,{type:"ellipse",name:"Act2Dot",width:8,height:8,' +
          'fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:1}]})',
        'act2txt=I(act2,{type:"text",name:"Act2Text",content:"Payment: $249 received",' +
          'fontSize:11,fills:[{type:"SOLID",color:{r:0.3,g:0.33,b:0.42},opacity:1}]})',

        'act3=I(activity,{type:"frame",name:"Act3",width:220,height:36,' +
          'layoutMode:"HORIZONTAL",counterAxisAlignItems:"CENTER",itemSpacing:8})',
        'act3dot=I(act3,{type:"ellipse",name:"Act3Dot",width:8,height:8,' +
          'fills:[{type:"SOLID",color:{r:0.9,g:0.5,b:0.1},opacity:1}]})',
        'act3txt=I(act3,{type:"text",name:"Act3Text",content:"Alert: CPU > 80%",' +
          'fontSize:11,fills:[{type:"SOLID",color:{r:0.3,g:0.33,b:0.42},opacity:1}]})',

        'act4=I(activity,{type:"frame",name:"Act4",width:220,height:36,' +
          'layoutMode:"HORIZONTAL",counterAxisAlignItems:"CENTER",itemSpacing:8})',
        'act4dot=I(act4,{type:"ellipse",name:"Act4Dot",width:8,height:8,' +
          'fills:[{type:"SOLID",color:{r:0.15,g:0.65,b:0.4},opacity:1}]})',
        'act4txt=I(act4,{type:"text",name:"Act4Text",content:"Deploy v2.4.1 success",' +
          'fontSize:11,fills:[{type:"SOLID",color:{r:0.3,g:0.33,b:0.42},opacity:1}]})',

        // Table section
        'tableSection=I(content,{type:"frame",name:"TableSection",width:748,height:180,' +
          'cornerRadius:14,' +
          'fills:[{type:"SOLID",color:{r:0.97,g:0.98,b:1},opacity:1}],' +
          'strokes:[{type:"SOLID",color:{r:0.88,g:0.9,b:0.95},opacity:1}],strokeWeight:1,' +
          'layoutMode:"VERTICAL",itemSpacing:0,' +
          'paddingTop:16,paddingLeft:20,paddingRight:20,paddingBottom:16})',
        'tableTitle=I(tableSection,{type:"text",name:"TableTitle",content:"Top Pages",' +
          'fontSize:13,fontWeight:600,fills:[{type:"SOLID",color:{r:0.2,g:0.22,b:0.3},opacity:1}]})',
        'tableHead=I(tableSection,{type:"frame",name:"TableHead",width:708,height:32,' +
          'layoutMode:"HORIZONTAL",itemSpacing:0,counterAxisAlignItems:"CENTER",' +
          'fills:[{type:"SOLID",color:{r:0.93,g:0.95,b:0.99},opacity:1}],cornerRadius:6})',
        'th1=I(tableHead,{type:"text",name:"TH1",content:"Page",x:12,fontSize:11,fontWeight:600,' +
          'fills:[{type:"SOLID",color:{r:0.4,g:0.45,b:0.58},opacity:1}]})',
        'tableRow1=I(tableSection,{type:"frame",name:"TR1",width:708,height:32,' +
          'layoutMode:"HORIZONTAL",itemSpacing:0,counterAxisAlignItems:"CENTER"})',
        'tr1c1=I(tableRow1,{type:"text",name:"TR1C1",content:"/dashboard · 4,210 views",' +
          'fontSize:12,fills:[{type:"SOLID",color:{r:0.25,g:0.28,b:0.38},opacity:1}]})',
        'tableRow2=I(tableSection,{type:"frame",name:"TR2",width:708,height:32,' +
          'layoutMode:"HORIZONTAL",itemSpacing:0,counterAxisAlignItems:"CENTER"})',
        'tr2c1=I(tableRow2,{type:"text",name:"TR2C1",content:"/pricing · 2,854 views",' +
          'fontSize:12,fills:[{type:"SOLID",color:{r:0.25,g:0.28,b:0.38},opacity:1}]})',
        'tableRow3=I(tableSection,{type:"frame",name:"TR3",width:708,height:32,' +
          'layoutMode:"HORIZONTAL",itemSpacing:0,counterAxisAlignItems:"CENTER"})',
        'tr3c1=I(tableRow3,{type:"text",name:"TR3C1",content:"/docs · 1,937 views",' +
          'fontSize:12,fills:[{type:"SOLID",color:{r:0.25,g:0.28,b:0.38},opacity:1}]})',
      ].join('\n');

      const resp = await transport.sendCommand('BATCH_DESIGN', { operations: dsl });
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };

      const ids = collectNodeIds(resp.data);
      allNodeIds.push(...ids);
      rootId = ids[0] ?? '';
      return { passed: ids.length >= 20, detail: `${ids.length} nodes, rootId=${rootId.substring(0, 12)}` };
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
      const childCount = data?.childCount ?? (data?.children ? (data.children as unknown[])?.length : 0);
      return { passed: true, detail: `type=${data?.type} children=${childCount}` };
    });

    // Step 5: Check file styles
    await step('Get local styles', async () => {
      const resp = await transport.sendCommand('GET_LOCAL_STYLES', {});
      if (!resp.success) return { passed: false, detail: resp.error?.message ?? 'failed' };
      const data = resp.data as Record<string, unknown>;
      const keys = Object.keys(data ?? {});
      return {
        passed: true,
        detail: keys.map((k) => `${k}=${Array.isArray(data[k]) ? (data[k] as unknown[]).length : '?'}`).join(' '),
      };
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
      const resp = await transport.sendCommand('GET_SCREENSHOT', { nodeId: rootId, scale: 1 });
      if (resp.success) {
        const data = resp.data as Record<string, unknown>;
        return { passed: true, detail: `base64 length=${data?.base64 ? String(data.base64).length : 0}` };
      }
      return { passed: false, detail: resp.error?.message ?? 'failed' };
    });

    return rootId ? [rootId] : allNodeIds;
  }),
];
