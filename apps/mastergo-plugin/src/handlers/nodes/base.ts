/**
 * Base node property applier — handles properties common to ALL SceneNode types.
 *
 * IMPORTANT: MasterGo Plugin API differs from Figma Plugin API in many names.
 * This module accepts BOTH Figma-style and MasterGo-style property names from
 * the DSL caller, but internally writes to MasterGo's real fields.
 *
 * Key differences (Figma → MasterGo):
 *   layoutMode                  → flexMode          ('NONE' | 'HORIZONTAL' | 'VERTICAL')
 *   primaryAxisAlignItems       → mainAxisAlignItems ('FLEX_START' | 'FLEX_END' | 'CENTER' | 'SPACING_BETWEEN')
 *   counterAxisAlignItems       → crossAxisAlignItems('FLEX_START' | 'FLEX_END' | 'CENTER')
 *   primaryAxisSizingMode       → mainAxisSizingMode ('FIXED' | 'AUTO')
 *   counterAxisSizingMode       → crossAxisSizingMode('FIXED' | 'AUTO')
 *   layoutAlign                 → alignSelf          ('STRETCH' | 'INHERIT')
 *   layoutGrow                  → flexGrow           (0 | 1)
 *   layoutWrap                  → flexWrap           ('WRAP' | 'NO_WRAP')
 *   layoutSizingHorizontal/Vertical → synthesised via mainAxisSizingMode / crossAxisSizingMode / alignSelf / flexGrow
 *   visible                     → isVisible
 *   locked                      → isLocked
 *   SPACE_BETWEEN               → SPACING_BETWEEN   (value of mainAxisAlignItems)
 *
 * MasterGo has no `resize()` method — assign `width` / `height` directly.
 * MasterGo SolidPaint.color is RGBA (alpha baked in); there is no outer `opacity` field
 *   on SOLID paints — fold any incoming `opacity`/`alpha` into color.a.
 */

import { hexToRgb } from '../../utils/color.js';

// ───────────────────────────────────────────────────────────────────────────
// Paint helpers
// ───────────────────────────────────────────────────────────────────────────

/** Normalize a fill/stroke paint value from DSL shorthand to MasterGo Paint[] */
export function normalizePaints(value: unknown): Paint[] | null {
  if (value === null || value === undefined) return null;

  if (Array.isArray(value)) {
    return value.map(normalizeSinglePaint);
  }

  // String shorthand: "#RRGGBB"
  if (typeof value === 'string') {
    if (value.startsWith('#')) {
      const rgb = hexToRgb(value);
      return [{ type: 'SOLID', color: { r: rgb.r, g: rgb.g, b: rgb.b, a: 1 } } as unknown as SolidPaint];
    }
    return [];
  }

  if (typeof value === 'object') {
    return [normalizeSinglePaint(value as Record<string, unknown>)];
  }

  return null;
}

function normalizeSinglePaint(raw: Record<string, unknown>): Paint {
  const type = (raw.type as string) || 'SOLID';

  if (type === 'SOLID') {
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 1;

    if (raw.color && typeof raw.color === 'object') {
      const c = raw.color as Record<string, unknown>;
      r = Number(c.r) || 0;
      g = Number(c.g) || 0;
      b = Number(c.b) || 0;
      if (c.a !== undefined) a = Number(c.a);
    } else if (typeof raw.color === 'string' && (raw.color as string).startsWith('#')) {
      const rgb = hexToRgb(raw.color as string);
      r = rgb.r;
      g = rgb.g;
      b = rgb.b;
    }

    // Fold any outer alpha/opacity (Figma-style) into RGBA.a for MasterGo.
    if (raw.a !== undefined) a = Number(raw.a);
    if (raw.alpha !== undefined) a = Number(raw.alpha);
    if (raw.opacity !== undefined) a = Number(raw.opacity);

    // MasterGo format: { type: 'SOLID', color: { r, g, b, a } }
    return { type: 'SOLID', color: { r, g, b, a } } as unknown as SolidPaint;
  }

  // GRADIENT_* / IMAGE: pass through (caller must already use MasterGo shape).
  return raw as unknown as Paint;
}

// ───────────────────────────────────────────────────────────────────────────
// Value normalisers for DSL → MasterGo enum conversions
// ───────────────────────────────────────────────────────────────────────────

/** Figma value "SPACE_BETWEEN" maps to MasterGo "SPACING_BETWEEN". */
function mapMainAxisAlign(value: unknown): 'FLEX_START' | 'FLEX_END' | 'CENTER' | 'SPACING_BETWEEN' | null {
  const v = String(value).toUpperCase();
  if (v === 'SPACE_BETWEEN' || v === 'SPACING_BETWEEN') return 'SPACING_BETWEEN';
  if (v === 'FLEX_START' || v === 'START' || v === 'MIN') return 'FLEX_START';
  if (v === 'FLEX_END' || v === 'END' || v === 'MAX') return 'FLEX_END';
  if (v === 'CENTER') return 'CENTER';
  return null;
}

function mapCrossAxisAlign(value: unknown): 'FLEX_START' | 'FLEX_END' | 'CENTER' | null {
  const v = String(value).toUpperCase();
  if (v === 'FLEX_START' || v === 'START' || v === 'MIN') return 'FLEX_START';
  if (v === 'FLEX_END' || v === 'END' || v === 'MAX') return 'FLEX_END';
  if (v === 'CENTER') return 'CENTER';
  return null;
}

function mapFlexMode(value: unknown): 'NONE' | 'HORIZONTAL' | 'VERTICAL' | null {
  const v = String(value).toUpperCase();
  if (v === 'NONE' || v === 'HORIZONTAL' || v === 'VERTICAL') return v;
  return null;
}

function mapSizingMode(value: unknown): 'FIXED' | 'AUTO' | null {
  const v = String(value).toUpperCase();
  if (v === 'FIXED' || v === 'AUTO') return v;
  // Figma-isms.
  if (v === 'HUG') return 'AUTO';
  if (v === 'FILL') return 'FIXED';
  return null;
}

/**
 * Figma-style layoutSizingHorizontal/Vertical synthesiser for MasterGo.
 *   - 'FILL' / 'fill_container': stretch along cross axis (alignSelf:STRETCH) OR grow along main axis (flexGrow:1).
 *   - 'HUG'  / 'hug_contents' : mainAxisSizingMode / crossAxisSizingMode = AUTO.
 *   - 'FIXED'                 : sizing = FIXED (keep given width/height).
 * Requires the parent to be an Auto-Layout frame.
 */
export function applyLayoutSizing(node: SceneNode, props: Record<string, unknown>): string[] {
  const warnings: string[] = [];
  const parent = (node as any).parent;
  const parentFlex: string | undefined = parent && (parent as any).flexMode;
  const isHorizontalStack = parentFlex === 'HORIZONTAL';
  const isVerticalStack = parentFlex === 'VERTICAL';
  const inAutoLayout = isHorizontalStack || isVerticalStack;

  try {
    for (const axis of ['width', 'height'] as const) {
      const raw = props[`layoutSizing${axis === 'width' ? 'Horizontal' : 'Vertical'}`] ?? props[axis];
      if (raw === undefined) continue;
      const v = String(raw).toUpperCase();
      const isMainAxis = (axis === 'width' && isHorizontalStack) || (axis === 'height' && isVerticalStack);

      if (v === 'FILL' || v === 'FILL_CONTAINER') {
        if (!inAutoLayout) continue;
        if (isMainAxis) (node as any).flexGrow = 1;
        else (node as any).alignSelf = 'STRETCH';
      } else if (v === 'HUG' || v === 'HUG_CONTENTS') {
        if ('flexMode' in (node as any)) {
          if (isMainAxis) (node as any).mainAxisSizingMode = 'AUTO';
          else (node as any).crossAxisSizingMode = 'AUTO';
        }
      } else if (v === 'FIXED') {
        if ('flexMode' in (node as any)) {
          if (isMainAxis) (node as any).mainAxisSizingMode = 'FIXED';
          else (node as any).crossAxisSizingMode = 'FIXED';
        }
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    warnings.push(`Layout sizing: ${msg}`);
  }

  return warnings;
}

// ───────────────────────────────────────────────────────────────────────────
// applyBaseProps — the workhorse
// ───────────────────────────────────────────────────────────────────────────

/**
 * Apply base properties common to most node types.
 *
 * For Auto-Layout sizing strings (FILL/HUG/FIXED) pass the same props through
 * `applyLayoutSizing()` AFTER `appendChild()` since MasterGo requires the parent
 * to be auto-layout first.
 */
export async function applyBaseProps(node: SceneNode, props: Record<string, unknown>): Promise<string[]> {
  const warnings: string[] = [];

  // ── Set size first (MasterGo has no resize(); direct assignment) ──
  const numW = props.width !== undefined && typeof props.width !== 'string' ? Number(props.width) : NaN;
  const numH = props.height !== undefined && typeof props.height !== 'string' ? Number(props.height) : NaN;
  if (!isNaN(numW) && 'width' in node) {
    try { (node as any).width = numW; } catch (e) { warnings.push(`width=${numW}: ${String(e)}`); }
  }
  if (!isNaN(numH) && 'height' in node) {
    try { (node as any).height = numH; } catch (e) { warnings.push(`height=${numH}: ${String(e)}`); }
  }

  for (const [key, value] of Object.entries(props)) {
    if (key === 'type' || key === 'ref' || key === 'children') continue;

    try {
      switch (key) {
        // ── Identity ──
        case 'name':
          node.name = String(value);
          break;
        case 'visible':
        case 'isVisible':
          (node as any).isVisible = Boolean(value);
          break;
        case 'locked':
        case 'isLocked':
          (node as any).isLocked = Boolean(value);
          break;

        // ── Position ──
        case 'x':
          if ('x' in node) (node as any).x = Number(value);
          break;
        case 'y':
          if ('y' in node) (node as any).y = Number(value);
          break;

        // ── Size (already handled above) ──
        case 'width':
        case 'height':
          break;

        // ── Rotation ──
        case 'rotation':
          if ('rotation' in node) (node as any).rotation = Number(value);
          break;

        // ── Blend ──
        case 'opacity':
          if ('opacity' in node) (node as any).opacity = Number(value);
          break;
        case 'blendMode':
          if ('blendMode' in node) (node as any).blendMode = value as BlendMode;
          break;

        // ── Fills & Strokes ──
        // NOTE: for TEXT nodes, fills are handled by applyTextProps (setRangeFills).
        case 'fills': {
          if (node.type === 'TEXT') break; // defer to applyTextProps
          if (!('fills' in node)) break;
          const paints = normalizePaints(value);
          if (paints) (node as GeometryMixin).fills = paints;
          break;
        }
        case 'fill': {
          if (node.type === 'TEXT') break;
          if (!('fills' in node)) break;
          const paints = normalizePaints(value);
          if (paints) (node as GeometryMixin).fills = paints;
          break;
        }
        case 'strokes': {
          if (!('strokes' in node)) break;
          const paints = normalizePaints(value);
          if (paints) (node as GeometryMixin).strokes = paints;
          break;
        }
        case 'stroke': {
          if (!('strokes' in node)) break;
          const paints = normalizePaints(value);
          if (paints) (node as GeometryMixin).strokes = paints;
          break;
        }
        case 'strokeWeight':
          if ('strokeWeight' in node) (node as GeometryMixin).strokeWeight = Number(value);
          break;
        case 'strokeAlign':
          if ('strokeAlign' in node) (node as GeometryMixin).strokeAlign = value as StrokeAlign;
          break;
        case 'strokeCap':
          if ('strokeCap' in node) (node as any).strokeCap = value as StrokeCap;
          break;
        case 'strokeJoin':
          if ('strokeJoin' in node) (node as any).strokeJoin = value as StrokeJoin;
          break;
        case 'strokeStyle':
          if ('strokeStyle' in node) (node as any).strokeStyle = value as StrokeStyle;
          break;
        case 'dashCap':
          if ('dashCap' in node) (node as any).dashCap = value as DashCap;
          break;
        case 'strokeDashes':
          if ('strokeDashes' in node && Array.isArray(value)) {
            (node as any).strokeDashes = value as number[];
          }
          break;
        case 'strokeTopWeight':
        case 'strokeRightWeight':
        case 'strokeBottomWeight':
        case 'strokeLeftWeight':
          if (key in node) (node as any)[key] = Number(value);
          break;

        // ── Corner Radius ──
        case 'cornerRadius':
          if ('cornerRadius' in node) (node as any).cornerRadius = Number(value);
          break;
        case 'cornerSmooth':
          if ('cornerSmooth' in node) (node as any).cornerSmooth = Number(value);
          break;
        case 'topLeftRadius':
        case 'topRightRadius':
        case 'bottomLeftRadius':
        case 'bottomRightRadius':
          if (key in node) (node as any)[key] = Number(value);
          break;

        // ── Effects ──
        case 'effects':
          if ('effects' in node) (node as BlendMixin).effects = value as Effect[];
          break;

        // ── Constraints ──
        case 'constraints':
          if ('constraints' in node) (node as ConstraintMixin).constraints = value as Constraints;
          break;

        // ── Clip ──
        case 'clipContent':
        case 'clipsContent':
          if ('clipsContent' in node) (node as any).clipsContent = Boolean(value);
          break;

        // ── Auto Layout ── (MasterGo naming on the RIGHT side of the =)
        case 'layoutMode':
        case 'flexMode':
        case 'layout': {
          const fm = mapFlexMode(value);
          if (fm && 'flexMode' in (node as any)) (node as any).flexMode = fm;
          break;
        }
        case 'primaryAxisAlignItems':
        case 'mainAxisAlignItems': {
          const v = mapMainAxisAlign(value);
          if (v && 'mainAxisAlignItems' in (node as any)) (node as any).mainAxisAlignItems = v;
          break;
        }
        case 'counterAxisAlignItems':
        case 'crossAxisAlignItems': {
          const v = mapCrossAxisAlign(value);
          if (v && 'crossAxisAlignItems' in (node as any)) (node as any).crossAxisAlignItems = v;
          break;
        }
        case 'primaryAxisSizingMode':
        case 'mainAxisSizingMode': {
          const v = mapSizingMode(value);
          if (v && 'mainAxisSizingMode' in (node as any)) (node as any).mainAxisSizingMode = v;
          break;
        }
        case 'counterAxisSizingMode':
        case 'crossAxisSizingMode': {
          const v = mapSizingMode(value);
          if (v && 'crossAxisSizingMode' in (node as any)) (node as any).crossAxisSizingMode = v;
          break;
        }
        case 'layoutAlign':
        case 'alignSelf': {
          const v = String(value).toUpperCase();
          if ((v === 'STRETCH' || v === 'INHERIT') && 'alignSelf' in (node as any)) {
            (node as any).alignSelf = v;
          }
          break;
        }
        case 'layoutGrow':
        case 'flexGrow':
          if ('flexGrow' in (node as any)) (node as any).flexGrow = Number(value) ? 1 : 0;
          break;
        case 'layoutWrap':
        case 'flexWrap': {
          const v = String(value).toUpperCase();
          if ((v === 'WRAP' || v === 'NO_WRAP') && 'flexWrap' in (node as any)) {
            (node as any).flexWrap = v;
          }
          break;
        }
        case 'itemSpacing':
        case 'gap':
          if ('itemSpacing' in (node as any)) (node as any).itemSpacing = Number(value);
          break;
        case 'counterAxisSpacing':
        case 'crossAxisSpacing':
          if ('crossAxisSpacing' in (node as any)) (node as any).crossAxisSpacing = Number(value);
          break;
        case 'paddingLeft':
        case 'paddingRight':
        case 'paddingTop':
        case 'paddingBottom':
          if (key in (node as any)) (node as any)[key] = Number(value);
          break;
        case 'padding': {
          if (!('paddingLeft' in (node as any))) break;
          const f = node as any;
          if (typeof value === 'number') {
            f.paddingLeft = f.paddingRight = f.paddingTop = f.paddingBottom = value;
          } else if (Array.isArray(value)) {
            // [t,r,b,l] or [v,h] CSS-ish shorthand.
            const arr = value as number[];
            if (arr.length === 2) {
              f.paddingTop = f.paddingBottom = Number(arr[0]);
              f.paddingLeft = f.paddingRight = Number(arr[1]);
            } else if (arr.length === 4) {
              f.paddingTop = Number(arr[0]);
              f.paddingRight = Number(arr[1]);
              f.paddingBottom = Number(arr[2]);
              f.paddingLeft = Number(arr[3]);
            }
          } else if (typeof value === 'object' && value !== null) {
            const p = value as Record<string, unknown>;
            if (p.top !== undefined) f.paddingTop = Number(p.top);
            if (p.right !== undefined) f.paddingRight = Number(p.right);
            if (p.bottom !== undefined) f.paddingBottom = Number(p.bottom);
            if (p.left !== undefined) f.paddingLeft = Number(p.left);
          }
          break;
        }
        case 'itemReverseZIndex':
          if ('itemReverseZIndex' in (node as any)) (node as any).itemReverseZIndex = Boolean(value);
          break;
        case 'strokesIncludedInLayout':
          if ('strokesIncludedInLayout' in (node as any)) (node as any).strokesIncludedInLayout = Boolean(value);
          break;
        case 'layoutPositioning':
          if ('layoutPositioning' in (node as any)) (node as any).layoutPositioning = value as 'AUTO' | 'ABSOLUTE';
          break;

        // ── Sizing shorthand strings ── (deferred to applyLayoutSizing)
        case 'layoutSizingHorizontal':
        case 'layoutSizingVertical':
          break;

        // ── Min/Max size ──
        case 'minWidth':
        case 'maxWidth':
        case 'minHeight':
        case 'maxHeight':
          if (key in (node as any)) (node as any)[key] = value === null ? null : Number(value);
          break;

        // ── isMask ──
        case 'isMask':
          if ('isMask' in node) (node as any).isMask = Boolean(value);
          break;

        // ── design-pilot convention markers ──
        case 'placeholder':
        case 'positionDirection':
        case 'positionPadding':
        case 'descendants':
          break;

        // ── Text-specific props — handled by applyTextProps ──
        case 'content':
        case 'characters':
        case 'fontSize':
        case 'fontFamily':
        case 'fontStyle':
        case 'fontWeight':
        case 'fontName':
        case 'textAlign':
        case 'textAlignHorizontal':
        case 'textAlignVertical':
        case 'textAutoResize':
        case 'textDecoration':
        case 'textCase':
        case 'lineHeight':
        case 'letterSpacing':
        case 'paragraphSpacing':
        case 'paragraphIndent':
          break;

        // ── Style IDs ──
        case 'fillStyleId':
        case 'strokeStyleId':
        case 'strokeFillStyleId':
        case 'strokeWidthStyleId':
        case 'effectStyleId':
        case 'paddingStyleId':
        case 'spacingStyleId':
        case 'cornerRadiusStyleId':
        case 'gridStyleId':
          if (key in (node as any)) (node as any)[key] = String(value);
          break;

        default:
          warnings.push(`Unknown property "${key}" on ${node.type} node`);
          break;
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      warnings.push(`Failed to set "${key}" on ${node.type}: ${msg}`);
    }
  }

  return warnings;
}
