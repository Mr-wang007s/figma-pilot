/**
 * Base node property applier — handles properties common to ALL SceneNode types.
 * Properties: name, visible, locked, opacity, x, y, width, height, rotation,
 *   fills, strokes, strokeWeight, strokeAlign, cornerRadius, effects, blendMode,
 *   constraints, clipContent/clipsContent, layoutMode (auto-layout), padding, gap, etc.
 */

import { hexToRgb } from '../../utils/color.js';

/** Normalize a fill/stroke paint value from DSL shorthand to MasterGo Paint[] */
export function normalizePaints(value: unknown): Paint[] | null {
  if (value === null || value === undefined) return null;

  // Already an array — validate each paint
  if (Array.isArray(value)) {
    return value.map(normalizeSinglePaint);
  }

  // String shorthand: "#RRGGBB" or "linear-gradient(...)"
  if (typeof value === 'string') {
    if (value.startsWith('#')) {
      const rgb = hexToRgb(value);
      return [{ type: 'SOLID', color: { r: rgb.r, g: rgb.g, b: rgb.b, a: 1 } } as unknown as SolidPaint];
    }
    // For now, ignore gradient strings — just return empty
    return [];
  }

  // Single paint object
  if (typeof value === 'object') {
    return [normalizeSinglePaint(value as Record<string, unknown>)];
  }

  return null;
}

function normalizeSinglePaint(raw: Record<string, unknown>): Paint {
  const type = (raw.type as string) || 'SOLID';

  if (type === 'SOLID') {
    let r = 0, g = 0, b = 0, a = 1;
    if (raw.color && typeof raw.color === 'object') {
      const c = raw.color as Record<string, unknown>;
      r = Number(c.r) || 0;
      g = Number(c.g) || 0;
      b = Number(c.b) || 0;
      a = c.a !== undefined ? Number(c.a) : (raw.alpha !== undefined ? Number(raw.alpha) : (raw.opacity !== undefined ? Number(raw.opacity) : 1));
    } else if (typeof raw.color === 'string' && (raw.color as string).startsWith('#')) {
      const rgb = hexToRgb(raw.color as string);
      r = rgb.r;
      g = rgb.g;
      b = rgb.b;
    }

    // MasterGo format: { type: 'SOLID', color: { r, g, b, a } }
    return {
      type: 'SOLID',
      color: { r, g, b, a },
    } as unknown as SolidPaint;
  }

  // Pass through other paint types as-is (GRADIENT_LINEAR, IMAGE, etc.)
  return raw as unknown as Paint;
}

/** Apply "fill" shorthand — single hex color string */
function applyFillShorthand(node: SceneNode, value: unknown): void {
  if (!('fills' in node)) return;
  const paints = normalizePaints(value);
  if (paints) {
    console.log('[VibeDesign] Setting fills:', JSON.stringify(paints));
    try {
      (node as GeometryMixin).fills = paints;
      console.log('[VibeDesign] fills set OK, result:', JSON.stringify((node as GeometryMixin).fills));
    } catch (e) {
      console.error('[VibeDesign] fills set FAILED:', e);
    }
  }
}

/** Apply base properties common to most node types.
 *  NOTE: Layout sizing properties (fill_container, hug_contents) require the node
 *  to already have an Auto Layout parent. Use applyLayoutSizing() AFTER appendChild.
 */
export async function applyBaseProps(node: SceneNode, props: Record<string, unknown>): Promise<string[]> {
  const warnings: string[] = [];

  // ── Layout sizing strings are DEFERRED — they require the node to be in an
  //    Auto Layout parent first. See applyLayoutSizing(). ──

  // ── Handle size as single resize call to avoid intermediate states ──
  const numW = props.width !== undefined ? Number(props.width) : NaN;
  const numH = props.height !== undefined ? Number(props.height) : NaN;
  if ('resize' in node && (!isNaN(numW) || !isNaN(numH))) {
    const w = !isNaN(numW) ? numW : (node as any).width;
    const h = !isNaN(numH) ? numH : (node as any).height;
    try {
      (node as any).resize(w, h);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      warnings.push(`resize(${w}, ${h}): ${msg}`);
    }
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
          (node as any).isVisible = Boolean(value);
          break;
        case 'locked':
          (node as any).isLocked = Boolean(value);
          break;

        // ── Position ──
        // NOTE: x/y are DEFERRED to applyPositionAfterAppend() — they must be set
        //   AFTER appendChild, because in MasterGo/Figma, x/y are relative to the
        //   parent's coordinate system. If set BEFORE appendChild (while node is
        //   still on the page), appendChild does not re-translate coordinates, so
        //   the node ends up at (x - parent.x, y - parent.y) in local space.
        case 'x':
        case 'y':
          // handled in applyPositionAfterAppend()
          break;

        // ── Size — handled above via single resize call ──
        case 'width':
        case 'height':
          break;

        // ── Rotation ──
        case 'rotation':
          if ('rotation' in node) (node as any).rotation = Number(value);
          break;

        // ── Blend ──
        case 'opacity':
          if ('opacity' in node) (node as BlendMixin).opacity = Number(value);
          break;
        case 'blendMode':
          if ('blendMode' in node) (node as BlendMixin).blendMode = value as BlendMode;
          break;

        // ── Fills & Strokes ──
        case 'fills': {
          if (!('fills' in node)) break;
          const paints = normalizePaints(value);
          if (paints) {
            console.log('[VibeDesign] Setting fills via "fills" key:', JSON.stringify(paints));
            try {
              (node as GeometryMixin).fills = paints;
              console.log('[VibeDesign] fills via "fills" key OK');
            } catch (e) {
              console.error('[VibeDesign] fills via "fills" key FAILED:', e);
            }
          }
          break;
        }
        case 'fill':
          applyFillShorthand(node, value);
          break;
        case 'strokes': {
          if (!('strokes' in node)) break;
          const paints = normalizePaints(value);
          if (paints) (node as GeometryMixin).strokes = paints;
          break;
        }
        case 'strokeWeight':
          if ('strokeWeight' in node) (node as GeometryMixin).strokeWeight = Number(value);
          break;
        case 'strokeAlign':
          if ('strokeAlign' in node) (node as GeometryMixin).strokeAlign = value as 'INSIDE' | 'OUTSIDE' | 'CENTER';
          break;

        // ── Corner Radius ──
        case 'cornerRadius':
          if ('cornerRadius' in node) (node as any).cornerRadius = Number(value);
          break;
        case 'topLeftRadius':
          if ('topLeftRadius' in node) (node as any).topLeftRadius = Number(value);
          break;
        case 'topRightRadius':
          if ('topRightRadius' in node) (node as any).topRightRadius = Number(value);
          break;
        case 'bottomLeftRadius':
          if ('bottomLeftRadius' in node) (node as any).bottomLeftRadius = Number(value);
          break;
        case 'bottomRightRadius':
          if ('bottomRightRadius' in node) (node as any).bottomRightRadius = Number(value);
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

        // ── Auto Layout (Frame) ──
        case 'layoutMode':
          if ('layoutMode' in node) (node as any).layoutMode = value as string;
          break;
        case 'layout': {
          // Shorthand: "horizontal" | "vertical" | "none"
          if ('layoutMode' in node) {
            const v = String(value).toUpperCase();
            if (v === 'HORIZONTAL' || v === 'VERTICAL' || v === 'NONE') {
              (node as any).layoutMode = v;
            }
          }
          break;
        }
        case 'primaryAxisSizingMode':
          if ('primaryAxisSizingMode' in node) (node as any).primaryAxisSizingMode = value as string;
          break;
        case 'counterAxisSizingMode':
          if ('counterAxisSizingMode' in node) (node as any).counterAxisSizingMode = value as string;
          break;
        case 'primaryAxisAlignItems':
          if ('primaryAxisAlignItems' in node) (node as any).primaryAxisAlignItems = value as string;
          break;
        case 'counterAxisAlignItems':
          if ('counterAxisAlignItems' in node) (node as any).counterAxisAlignItems = value as string;
          break;
        case 'layoutSizingHorizontal':
          if ('layoutSizingHorizontal' in node) (node as any).layoutSizingHorizontal = value as string;
          break;
        case 'layoutSizingVertical':
          if ('layoutSizingVertical' in node) (node as any).layoutSizingVertical = value as string;
          break;
        case 'layoutAlign':
          if ('layoutAlign' in node) (node as any).layoutAlign = value as string;
          break;
        case 'layoutGrow':
          if ('layoutGrow' in node) (node as any).layoutGrow = Number(value);
          break;
        case 'layoutWrap':
          if ('layoutWrap' in node) (node as any).layoutWrap = value as string;
          break;
        case 'itemSpacing':
          if ('itemSpacing' in node) (node as any).itemSpacing = Number(value);
          break;
        case 'counterAxisSpacing':
          if ('counterAxisSpacing' in node) (node as any).counterAxisSpacing = Number(value);
          break;
        case 'gap': {
          // Shorthand for itemSpacing
          if ('itemSpacing' in node) (node as any).itemSpacing = Number(value);
          break;
        }
        case 'paddingLeft':
          if ('paddingLeft' in node) (node as any).paddingLeft = Number(value);
          break;
        case 'paddingRight':
          if ('paddingRight' in node) (node as any).paddingRight = Number(value);
          break;
        case 'paddingTop':
          if ('paddingTop' in node) (node as any).paddingTop = Number(value);
          break;
        case 'paddingBottom':
          if ('paddingBottom' in node) (node as any).paddingBottom = Number(value);
          break;
        case 'padding': {
          // Shorthand: number or {top, right, bottom, left}
          if (!('paddingLeft' in node)) break;
          const f = node as any;
          if (typeof value === 'number') {
            f.paddingLeft = value;
            f.paddingRight = value;
            f.paddingTop = value;
            f.paddingBottom = value;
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
          if ('itemReverseZIndex' in node) (node as any).itemReverseZIndex = Boolean(value);
          break;
        case 'strokesIncludedInLayout':
          if ('strokesIncludedInLayout' in node) (node as any).strokesIncludedInLayout = Boolean(value);
          break;

        // ── placeholder (design-pilot convention) ──
        case 'placeholder':
          // Just a convention marker, no Figma API equivalent
          break;

        // ── isMask ──
        case 'isMask':
          if ('isMask' in node) (node as any).isMask = Boolean(value);
          break;

        // Skip text-specific and instance-specific props — handled by specialized appliers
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
          // Handled by text applier
          break;

        // Skip design-pilot convention props that aren't Figma API properties
        case 'positionDirection':
        case 'positionPadding':
        case 'descendants':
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

/**
 * Apply position (x, y) to a node AFTER it has been added to a parent.
 *
 * Why deferred:
 *   In MasterGo/Figma plugin API, a node's x/y are relative to its parent's
 *   coordinate system. When a freshly-created node lives on the page, setting
 *   x=20 places it at absolute (20, 20). If we then appendChild it to a frame
 *   positioned at (100949, 50000), the reparent does NOT re-translate the
 *   coords — they stay as absolute values, so the child ends up at local
 *   position (20 - 100949, 20 - 50000) = (-100929, -49980), i.e. far outside
 *   the parent. Setting x/y AFTER appendChild avoids this pitfall.
 *
 * MUST be called after parent.appendChild(node).
 */
export function applyPositionAfterAppend(node: SceneNode, props: Record<string, unknown>): string[] {
  const warnings: string[] = [];
  try {
    if (props.x !== undefined && 'x' in node) {
      (node as any).x = Number(props.x);
    }
    if (props.y !== undefined && 'y' in node) {
      (node as any).y = Number(props.y);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    warnings.push(`position x/y: ${msg}`);
  }
  return warnings;
}

/**
 * Apply layout sizing properties (fill_container, hug_contents) to a node.
 * MUST be called AFTER the node has been added to an Auto Layout parent.
 * These properties require a parent with layoutMode !== 'NONE'.
 */
export function applyLayoutSizing(node: SceneNode, props: Record<string, unknown>): string[] {
  const warnings: string[] = [];

  try {
    if (props.width === 'fill_container' || props.width === 'FILL') {
      if ('layoutSizingHorizontal' in node) (node as any).layoutSizingHorizontal = 'FILL';
    }
    if (props.height === 'fill_container' || props.height === 'FILL') {
      if ('layoutSizingVertical' in node) (node as any).layoutSizingVertical = 'FILL';
    }
    if (props.width === 'hug_contents' || props.width === 'HUG') {
      if ('layoutSizingHorizontal' in node) (node as any).layoutSizingHorizontal = 'HUG';
    }
    if (props.height === 'hug_contents' || props.height === 'HUG') {
      if ('layoutSizingVertical' in node) (node as any).layoutSizingVertical = 'HUG';
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    warnings.push(`Layout sizing: ${msg}`);
  }

  return warnings;
}

