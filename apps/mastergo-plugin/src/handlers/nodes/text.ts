/**
 * Text node creator and property applier.
 *
 * MasterGo's TextNode exposes single-value `characters` + `textAlign*` + `paragraphSpacing`,
 * but font/fontSize/lineHeight/letterSpacing/textDecoration/textCase and per-range fills are
 * ONLY settable through the `setRange*` methods (whole-string range [0, characters.length]).
 * This is different from Figma where `fontSize`, `fontName`, etc. are direct properties.
 *
 * Also: `loadFontAsync()` MUST be awaited before writing characters or calling setRangeFontName.
 */

import { applyBaseProps, normalizePaints } from './base.js';

/**
 * Create a TextNode with all text-specific properties applied correctly.
 */
export async function createTextNode(props: Record<string, unknown>): Promise<TextNode> {
  const textNode = mg.createText();

  const family = (props.fontFamily as string) || 'Inter';
  const style = determineFontStyle(props);

  await loadFontWithFallback(family, style);

  // Initial fontName via whole-range setter before characters are written.
  try {
    (textNode as any).setRangeFontName?.(0, textNode.characters.length, { family, style });
  } catch {
    // best effort
  }

  // 1. Apply text-specific props (characters, fontSize, etc.).
  const textWarnings = await applyTextProps(textNode, props);

  // 2. Apply base props (position/size/visibility/…) — NOT fills, those are per-range.
  const baseWarnings = await applyBaseProps(textNode, props);

  const warnings = [...textWarnings, ...baseWarnings];
  if (warnings.length > 0) console.warn('[VibeDesign] createTextNode warnings:', warnings);

  return textNode;
}

/** Determine the font style from various prop formats. */
function determineFontStyle(props: Record<string, unknown>): string {
  if (props.fontStyle && typeof props.fontStyle === 'string') return props.fontStyle;
  if (props.fontName && typeof props.fontName === 'object') {
    return ((props.fontName as Record<string, unknown>).style as string) || 'Regular';
  }
  if (props.fontWeight !== undefined) return mapFontWeight(props.fontWeight);
  return 'Regular';
}

/** Map numeric font weight to a MasterGo / common font style name. */
function mapFontWeight(weight: unknown): string {
  if (typeof weight === 'string') return weight;
  const w = Number(weight);
  if (isNaN(w)) return 'Regular';
  if (w <= 100) return 'Thin';
  if (w <= 200) return 'Extra Light';
  if (w <= 300) return 'Light';
  if (w <= 400) return 'Regular';
  if (w <= 500) return 'Medium';
  if (w <= 600) return 'Semi Bold';
  if (w <= 700) return 'Bold';
  if (w <= 800) return 'Extra Bold';
  return 'Black';
}

/** Try requested font → requested family with Regular → Inter Regular. */
async function loadFontWithFallback(family: string, style: string): Promise<FontName> {
  try {
    await mg.loadFontAsync({ family, style });
    return { family, style };
  } catch { /* fallthrough */ }
  try {
    await mg.loadFontAsync({ family, style: 'Regular' });
    return { family, style: 'Regular' };
  } catch { /* fallthrough */ }
  try {
    await mg.loadFontAsync({ family: 'Inter', style: 'Regular' });
    return { family: 'Inter', style: 'Regular' };
  } catch {
    throw Object.assign(
      new Error(`Failed to load font "${family} ${style}" and any fallback`),
      { code: 'FIGMA_ERROR' }
    );
  }
}

/** Get the current fontName of the text node's first segment (or null). */
function getCurrentFontName(node: TextNode): FontName | null {
  try {
    const segs = (node as any).textStyles;
    if (Array.isArray(segs) && segs.length > 0) {
      const fn = segs[0]?.textStyle?.fontName as FontName | undefined;
      if (fn && typeof fn === 'object' && 'family' in fn && 'style' in fn) return fn;
    }
  } catch { /* ignore */ }
  return null;
}

/** Get character range [0, length] that covers the whole string. */
function wholeRange(node: TextNode): [number, number] {
  return [0, node.characters.length];
}

/**
 * Apply text-specific properties.
 *
 * Ordering matters:
 *   1. Font (family/style/weight/name) — must be loaded and set on range BEFORE characters.
 *   2. Content (characters).
 *   3. Range styling (fontSize / fontName / lineHeight / letterSpacing / textDecoration / textCase / fills).
 *   4. Whole-node styling (textAlignHorizontal / textAlignVertical / textAutoResize / paragraphSpacing).
 */
export async function applyTextProps(node: TextNode, props: Record<string, unknown>): Promise<string[]> {
  const warnings: string[] = [];

  // ── Phase 1: font resolution ──
  let desiredFamily: string | undefined;
  let desiredStyle: string | undefined;

  if (props.fontName && typeof props.fontName === 'object') {
    const fn = props.fontName as Record<string, unknown>;
    desiredFamily = String(fn.family ?? '') || undefined;
    desiredStyle = String(fn.style ?? '') || undefined;
  }
  if (props.fontFamily !== undefined) desiredFamily = String(props.fontFamily);
  if (props.fontStyle !== undefined) desiredStyle = String(props.fontStyle);
  if (desiredStyle === undefined && props.fontWeight !== undefined) {
    desiredStyle = mapFontWeight(props.fontWeight);
  }

  if (desiredFamily || desiredStyle) {
    const currentFn = getCurrentFontName(node);
    const family = desiredFamily ?? currentFn?.family ?? 'Inter';
    const style = desiredStyle ?? currentFn?.style ?? 'Regular';
    try {
      const loaded = await loadFontWithFallback(family, style);
      // Cover existing characters.
      const [s, e] = wholeRange(node);
      if (e > s && (node as any).setRangeFontName) {
        (node as any).setRangeFontName(s, e, loaded);
      }
    } catch (err) {
      warnings.push(`font "${family} ${style}": ${err instanceof Error ? err.message : String(err)}`);
    }
  } else {
    // No font change requested, but we still need to make sure current font is loaded
    // before we touch characters / setRange* calls.
    const cur = getCurrentFontName(node);
    if (cur) {
      try { await mg.loadFontAsync(cur); } catch { /* best effort */ }
    } else {
      try { await mg.loadFontAsync({ family: 'Inter', style: 'Regular' }); } catch { /* best effort */ }
    }
  }

  // ── Phase 2: characters ──
  if (props.content !== undefined || props.characters !== undefined) {
    try {
      node.characters = String(props.content ?? props.characters);
    } catch (e) {
      warnings.push(`characters: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // ── Phase 3: range styling (fontSize / lineHeight / letterSpacing / decoration / case / fills) ──
  const [rs, re] = wholeRange(node);
  if (re > rs) {
    if (props.fontSize !== undefined) {
      try {
        (node as any).setRangeFontSize?.(rs, re, Number(props.fontSize));
      } catch (e) {
        warnings.push(`fontSize=${props.fontSize}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }

    if (props.lineHeight !== undefined) {
      const lh = typeof props.lineHeight === 'number'
        ? { value: props.lineHeight, unit: 'PIXELS' as const }
        : (props.lineHeight as LineHeight);
      try {
        (node as any).setRangeLineHeight?.(rs, re, lh);
      } catch (e) {
        warnings.push(`lineHeight: ${e instanceof Error ? e.message : String(e)}`);
      }
    }

    if (props.letterSpacing !== undefined) {
      const ls = typeof props.letterSpacing === 'number'
        ? { value: props.letterSpacing, unit: 'PIXELS' as const }
        : (props.letterSpacing as LetterSpacing);
      try {
        (node as any).setRangeLetterSpacing?.(rs, re, ls);
      } catch (e) {
        warnings.push(`letterSpacing: ${e instanceof Error ? e.message : String(e)}`);
      }
    }

    if (props.textDecoration !== undefined) {
      try {
        (node as any).setRangeTextDecoration?.(rs, re, props.textDecoration as TextDecoration);
      } catch (e) {
        warnings.push(`textDecoration: ${e instanceof Error ? e.message : String(e)}`);
      }
    }

    if (props.textCase !== undefined) {
      try {
        (node as any).setRangeTextCase?.(rs, re, props.textCase as TextCase);
      } catch (e) {
        warnings.push(`textCase: ${e instanceof Error ? e.message : String(e)}`);
      }
    }

    if (props.fills !== undefined || props.fill !== undefined || props.color !== undefined) {
      const paintSource = props.fills ?? props.fill ?? props.color;
      const paints = normalizePaints(paintSource);
      if (paints && paints.length > 0) {
        try {
          (node as any).setRangeFills?.(rs, re, paints as Paint[]);
        } catch (e) {
          // fallback: whole-node fills (may be ignored on some versions).
          try {
            (node as any).fills = paints;
          } catch { /* ignore */ }
          warnings.push(`setRangeFills: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    }
  }

  // ── Phase 4: whole-node styling ──
  if (props.textAlign !== undefined || props.textAlignHorizontal !== undefined) {
    const v = String(props.textAlign ?? props.textAlignHorizontal).toUpperCase();
    try { node.textAlignHorizontal = v as 'LEFT' | 'CENTER' | 'RIGHT' | 'JUSTIFIED'; }
    catch (e) { warnings.push(`textAlignHorizontal: ${e instanceof Error ? e.message : String(e)}`); }
  }
  if (props.textAlignVertical !== undefined) {
    try { node.textAlignVertical = String(props.textAlignVertical).toUpperCase() as 'TOP' | 'CENTER' | 'BOTTOM'; }
    catch (e) { warnings.push(`textAlignVertical: ${e instanceof Error ? e.message : String(e)}`); }
  }
  if (props.textAutoResize !== undefined) {
    try { node.textAutoResize = props.textAutoResize as 'NONE' | 'WIDTH_AND_HEIGHT' | 'HEIGHT' | 'TRUNCATE'; }
    catch (e) { warnings.push(`textAutoResize: ${e instanceof Error ? e.message : String(e)}`); }
  }
  if (props.paragraphSpacing !== undefined) {
    try { node.paragraphSpacing = Number(props.paragraphSpacing); }
    catch (e) { warnings.push(`paragraphSpacing: ${e instanceof Error ? e.message : String(e)}`); }
  }

  return warnings;
}
