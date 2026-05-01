/**
 * Plugin typings bridge — re-export the two upstream plugin API typings
 * as namespaced, import-style modules so cross-platform adapter code can
 * reference both without triggering the `declare global` conflicts you'd
 * get if you put both packages into the same tsconfig `types` array.
 *
 * Why this file exists:
 *   - `@figma/plugin-typings` and `@mastergo/plugin-typings` both use
 *     `declare global` to inject ~70 same-named interfaces (FrameNode,
 *     SceneNode, Paint, …). Loading both globally at once produces 73+
 *     "Duplicate identifier" errors. Not useful.
 *   - Adapter / serialization code in `@vibe-design/shared` and
 *     `@vibe-design/mcp-server` often needs to talk about both shapes.
 *     Importing from this module is how you do that.
 *
 * Usage:
 *   import type { Figma, MasterGo } from '@vibe-design/shared/plugin-types';
 *
 *   function toMG(p: Figma.SolidPaint): MasterGo.SolidPaint { … }
 *
 * If you find yourself needing a type that isn't re-exported below, add it
 * here — do NOT `import *`; the 200+ global interfaces would explode the
 * bundle. Keep re-exports minimal and purposeful.
 */

// ─────────────────────────────────────────────────────────────────────────
// Figma side
// ─────────────────────────────────────────────────────────────────────────

/// <reference types="@figma/plugin-typings" />

export namespace Figma {
  // Nodes
  export type SceneNode = globalThis.SceneNode;
  export type BaseNode = globalThis.BaseNode;
  export type DocumentNode = globalThis.DocumentNode;
  export type PageNode = globalThis.PageNode;
  export type FrameNode = globalThis.FrameNode;
  export type GroupNode = globalThis.GroupNode;
  export type RectangleNode = globalThis.RectangleNode;
  export type EllipseNode = globalThis.EllipseNode;
  export type PolygonNode = globalThis.PolygonNode;
  export type StarNode = globalThis.StarNode;
  export type LineNode = globalThis.LineNode;
  export type VectorNode = globalThis.VectorNode;
  export type TextNode = globalThis.TextNode;
  export type ComponentNode = globalThis.ComponentNode;
  export type ComponentSetNode = globalThis.ComponentSetNode;
  export type InstanceNode = globalThis.InstanceNode;
  export type SectionNode = globalThis.SectionNode;
  export type SliceNode = globalThis.SliceNode;

  // Paints
  export type Paint = globalThis.Paint;
  export type SolidPaint = globalThis.SolidPaint;
  export type GradientPaint = globalThis.GradientPaint;
  export type ImagePaint = globalThis.ImagePaint;
  export type RGB = globalThis.RGB;
  export type RGBA = globalThis.RGBA;
  export type ColorStop = globalThis.ColorStop;

  // Text / font
  export type FontName = globalThis.FontName;
  export type LineHeight = globalThis.LineHeight;
  export type LetterSpacing = globalThis.LetterSpacing;
  export type TextDecoration = globalThis.TextDecoration;
  export type TextCase = globalThis.TextCase;

  // Effects
  export type Effect = globalThis.Effect;
  export type BlendMode = globalThis.BlendMode;

  // Layout / geometry
  export type Transform = globalThis.Transform;
  export type Constraints = globalThis.Constraints;
  export type NodeType = globalThis.NodeType;
}

// ─────────────────────────────────────────────────────────────────────────
// MasterGo side
// ─────────────────────────────────────────────────────────────────────────
//
// MasterGo's d.ts is also `declare global`, but loading it here alongside
// Figma would collide. To avoid that, we shape-copy the subset we care
// about by hand from `@mastergo/plugin-typings@^2.10.0`
// (see .codebuddy/rules/api-typings/mastergo-plugin-api.d.ts).
//
// This keeps @vibe-design/shared free of any runtime / global dependency
// on the MasterGo package, which is the whole point.

export namespace MasterGo {
  // ── Colors / paints ──
  export interface RGB {
    readonly r: number;
    readonly g: number;
    readonly b: number;
  }
  export interface RGBA {
    readonly r: number;
    readonly g: number;
    readonly b: number;
    readonly a: number;
  }
  export interface ColorStop {
    readonly position: number;
    readonly color: RGBA;
  }
  export interface SolidPaint {
    readonly type: 'SOLID';
    readonly color: RGBA;
    readonly isVisible?: boolean;
    /** Always 1 when type === 'SOLID'. Use color.a for transparency. */
    readonly alpha?: number;
    readonly blendMode?: BlendMode;
  }
  export type GradientType =
    | 'GRADIENT_LINEAR'
    | 'GRADIENT_RADIAL'
    | 'GRADIENT_ANGULAR'
    | 'GRADIENT_DIAMOND';
  export interface GradientPaint {
    readonly type: GradientType;
    /** In MasterGo this is called `transform`, not `gradientTransform`. */
    readonly transform: Transform;
    readonly gradientStops: ReadonlyArray<ColorStop>;
    readonly gradientHandlePositions?: [{ x: number; y: number }, { x: number; y: number }];
    readonly isVisible?: boolean;
    readonly alpha?: number;
    readonly blendMode?: BlendMode;
  }
  export interface ImagePaint {
    readonly type: 'IMAGE';
    /** In MasterGo this is called `imageRef`, not `imageHash`. */
    readonly imageRef: string;
    readonly scaleMode?: 'FILL' | 'TILE' | 'STRETCH' | 'FIT' | 'CROP';
    readonly isVisible?: boolean;
    readonly alpha?: number;
    readonly blendMode?: BlendMode;
    readonly name?: string;
    readonly ratio?: number;
  }
  export type Paint = SolidPaint | GradientPaint | ImagePaint;

  export type BlendMode =
    | 'NORMAL' | 'DARKEN' | 'MULTIPLY' | 'COLOR_BURN' | 'LIGHTEN' | 'SCREEN'
    | 'COLOR_DODGE' | 'OVERLAY' | 'SOFT_LIGHT' | 'HARD_LIGHT' | 'DIFFERENCE'
    | 'EXCLUSION' | 'HUE' | 'SATURATION' | 'COLOR' | 'LUMINOSITY'
    | 'PLUS_DARKER' | 'PLUS_LIGHTER' | 'PASS_THROUGH';

  export type Transform = [[number, number, number], [number, number, number]];

  // ── Text / font ──
  export interface FontName {
    readonly family: string;
    readonly style: string;
  }
  export type LineHeight =
    | { readonly value: number; readonly unit: 'PIXELS' | 'PERCENT' }
    | { readonly unit: 'AUTO' };
  export type LetterSpacing = {
    readonly value: number;
    readonly unit: 'PIXELS' | 'PERCENT';
  };
  export type TextDecoration = 'NONE' | 'UNDERLINE' | 'STRIKETHROUGH';
  export type TextCase = 'ORIGINAL' | 'UPPER' | 'LOWER' | 'TITLE';

  // ── Auto-Layout (differences from Figma are the whole reason this exists) ──
  export interface AutoLayout {
    flexMode: 'NONE' | 'HORIZONTAL' | 'VERTICAL';
    flexWrap: 'WRAP' | 'NO_WRAP';
    itemSpacing: number;
    /** NOTE: MasterGo uses SPACING_BETWEEN (Figma: SPACE_BETWEEN). */
    mainAxisAlignItems: 'FLEX_START' | 'FLEX_END' | 'CENTER' | 'SPACING_BETWEEN';
    crossAxisAlignItems: 'FLEX_START' | 'FLEX_END' | 'CENTER';
    mainAxisSizingMode: 'FIXED' | 'AUTO';
    crossAxisSizingMode: 'FIXED' | 'AUTO';
    crossAxisAlignContent: 'AUTO' | 'SPACE_BETWEEN';
    crossAxisSpacing: number | null;
    strokesIncludedInLayout: boolean;
    itemReverseZIndex: boolean;
    paddingTop: number;
    paddingRight: number;
    paddingBottom: number;
    paddingLeft: number;
  }

  export type NodeType =
    | 'DOCUMENT' | 'PAGE' | 'GROUP' | 'FRAME' | 'RECTANGLE' | 'ELLIPSE'
    | 'POLYGON' | 'STAR' | 'LINE' | 'PEN' | 'TEXT' | 'COMPONENT'
    | 'COMPONENT_SET' | 'INSTANCE' | 'SECTION' | 'SLICE' | 'CONNECTOR'
    | 'BOOLEAN_OPERATION' | 'STAMP' | 'WIDGET';
}
