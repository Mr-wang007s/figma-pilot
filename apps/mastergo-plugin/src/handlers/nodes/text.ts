/**
 * Text node creator and property applier.
 * Handles font loading, characters, fontSize, fontFamily, fontStyle,
 * textAlignHorizontal, textAlignVertical, textAutoResize, lineHeight,
 * letterSpacing, textDecoration, textCase, paragraphSpacing, paragraphIndent, fills.
 */

import { applyBaseProps, normalizePaints } from './base.js';

/**
 * Create a TextNode with all text-specific properties applied correctly.
 * Font loading MUST happen before setting characters/fontSize/etc.
 */
export async function createTextNode(props: Record<string, unknown>): Promise<TextNode> {
  const textNode = mg.createText();

  // 1. Determine font — must load before any text property changes
  const family = (props.fontFamily as string) || 'Inter';
  const style = determineFontStyle(props);

  let fontLoaded = false;
  try {
    await mg.loadFontAsync({ family, style });
    fontLoaded = true;
  } catch {
    // Fallback: try without style variation
    try {
      await mg.loadFontAsync({ family, style: 'Regular' });
      fontLoaded = true;
    } catch {
      // Last resort: Inter Regular
      try {
        await mg.loadFontAsync({ family: 'Inter', style: 'Regular' });
        fontLoaded = true;
      } catch {
        throw Object.assign(
          new Error(`Failed to load any font (tried "${family} ${style}", "${family} Regular", "Inter Regular")`),
          { code: 'FIGMA_ERROR' }
        );
      }
    }
  }

  // 2. Set fontName first — required before characters/fontSize
  if (fontLoaded) {
    try {
      (textNode as any).fontName = { family, style };
    } catch {
      // fontName set might fail if exact family+style combo not found, 
      // but font is loaded — keep going with default
    }
  }

  // 3. Apply text-specific properties in correct order
  await applyTextProps(textNode, props);

  // 4. Apply base properties (position, size, opacity, etc.)
  await applyBaseProps(textNode, props);

  return textNode;
}

/** Determine the font style from various prop formats */
function determineFontStyle(props: Record<string, unknown>): string {
  if (props.fontStyle && typeof props.fontStyle === 'string') {
    return props.fontStyle;
  }
  if (props.fontName && typeof props.fontName === 'object') {
    return (props.fontName as Record<string, unknown>).style as string || 'Regular';
  }
  if (props.fontWeight) {
    return mapFontWeight(props.fontWeight);
  }
  return 'Regular';
}

/** Map numeric font weight to Figma font style name */
function mapFontWeight(weight: unknown): string {
  const w = Number(weight);
  if (isNaN(w)) return String(weight);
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

/** Apply text-specific properties (must be called after font is loaded) 
 * 
 * IMPORTANT: Properties are applied in a specific order:
 * 1. Font (fontFamily, fontStyle, fontWeight, fontName) — must be first
 * 2. Content (characters/content) — requires font to be loaded
 * 3. Text styling (fontSize, textAlign, lineHeight, etc.) — requires font
 * 4. Visual (fills) — can be any order
 */
export async function applyTextProps(node: TextNode, props: Record<string, unknown>): Promise<string[]> {
  const warnings: string[] = [];

  // Ensure current font is loaded for any modifications
  const currentFont = (node as any).fontName;
  if (currentFont !== mg.mixed) {
    try {
      await mg.loadFontAsync(currentFont as FontName);
    } catch {
      try {
        await mg.loadFontAsync({ family: 'Inter', style: 'Regular' });
      } catch { /* best effort */ }
    }
  }

  // ── Phase 1: Font changes (must happen before content/styling) ──
  const fontProps = ['fontFamily', 'fontStyle', 'fontWeight', 'fontName'];
  for (const key of fontProps) {
    if (!(key in props)) continue;
    const value = props[key];
    try {
      switch (key) {
        case 'fontFamily': {
          const style = determineFontStyle(props);
          try {
            await mg.loadFontAsync({ family: String(value), style });
            (node as any).fontName = { family: String(value), style };
          } catch {
            warnings.push(`Could not load font "${value} ${style}"`);
          }
          break;
        }
        case 'fontStyle': {
          // Skip if fontFamily also set (handled together above)
          if (props.fontFamily) break;
          const family = (node as any).fontName !== mg.mixed ? ((node as any).fontName as FontName).family : 'Inter';
          try {
            await mg.loadFontAsync({ family, style: String(value) });
            (node as any).fontName = { family, style: String(value) };
          } catch {
            warnings.push(`Could not load font "${family} ${value}"`);
          }
          break;
        }
        case 'fontWeight': {
          // Skip if fontFamily also set (handled together above)
          if (props.fontFamily || props.fontStyle) break;
          const family = (node as any).fontName !== mg.mixed ? ((node as any).fontName as FontName).family : 'Inter';
          const style = mapFontWeight(value);
          try {
            await mg.loadFontAsync({ family, style });
            (node as any).fontName = { family, style };
          } catch {
            warnings.push(`Could not load font "${family} ${style}" for weight ${value}`);
          }
          break;
        }
        case 'fontName': {
          if (typeof value === 'object' && value !== null) {
            const fn = value as Record<string, unknown>;
            const family = String(fn.family || 'Inter');
            const style = String(fn.style || 'Regular');
            try {
              await mg.loadFontAsync({ family, style });
              (node as any).fontName = { family, style };
            } catch {
              warnings.push(`Could not load font "${family} ${style}"`);
            }
          }
          break;
        }
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      warnings.push(`Font prop "${key}": ${msg}`);
    }
  }

  // ── Phase 2: Content (characters) ──
  if (props.content !== undefined || props.characters !== undefined) {
    try {
      node.characters = String(props.content ?? props.characters);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      warnings.push(`characters: ${msg}`);
    }
  }

  // ── Phase 3: Text styling ──
  const styleProps = ['fontSize', 'textAlign', 'textAlignHorizontal', 'textAlignVertical', 'textAutoResize',
    'textDecoration', 'textCase', 'lineHeight', 'letterSpacing', 'paragraphSpacing', 'paragraphIndent'];
  for (const key of styleProps) {
    if (!(key in props)) continue;
    const value = props[key];
    try {
      switch (key) {
        case 'fontSize':
          (node as any).fontSize = Number(value);
          break;
        case 'textAlign':
        case 'textAlignHorizontal':
          node.textAlignHorizontal = String(value).toUpperCase() as 'LEFT' | 'CENTER' | 'RIGHT' | 'JUSTIFIED';
          break;
        case 'textAlignVertical':
          node.textAlignVertical = value as 'TOP' | 'CENTER' | 'BOTTOM';
          break;
        case 'textAutoResize':
          node.textAutoResize = value as 'NONE' | 'WIDTH_AND_HEIGHT' | 'HEIGHT' | 'TRUNCATE';
          break;
        case 'textDecoration':
          (node as any).textDecoration = value as TextDecoration;
          break;
        case 'textCase':
          (node as any).textCase = value as TextCase;
          break;
        case 'lineHeight':
          if (typeof value === 'number') {
            (node as any).lineHeight = { value, unit: 'PIXELS' };
          } else if (typeof value === 'object' && value !== null) {
            (node as any).lineHeight = value as LineHeight;
          }
          break;
        case 'letterSpacing':
          if (typeof value === 'number') {
            (node as any).letterSpacing = { value, unit: 'PIXELS' };
          } else if (typeof value === 'object' && value !== null) {
            (node as any).letterSpacing = value as LetterSpacing;
          }
          break;
        case 'paragraphSpacing':
          node.paragraphSpacing = Number(value);
          break;
        case 'paragraphIndent':
          (node as any).paragraphIndent = Number(value);
          break;
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      warnings.push(`Text style "${key}": ${msg}`);
    }
  }

  // ── Phase 4: Visual fills ──
  if (props.fills !== undefined) {
    try {
      const paints = normalizePaints(props.fills);
      if (paints) node.fills = paints;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      warnings.push(`fills: ${msg}`);
    }
  }
  if (props.fill !== undefined) {
    try {
      const paints = normalizePaints(props.fill);
      if (paints) node.fills = paints;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      warnings.push(`fill: ${msg}`);
    }
  }

  return warnings;
}
