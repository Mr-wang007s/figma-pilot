/**
 * Node factory — single entry point for creating any Figma node type.
 * Routes to the appropriate specialized creator based on type string.
 */

export { applyBaseProps, applyLayoutSizing, normalizePaints } from './base.js';
export { createTextNode, applyTextProps } from './text.js';
export { createFrameNode, createComponentNode } from './frame.js';
export { createRectangleNode, createEllipseNode, createPolygonNode, createStarNode, createLineNode, createVectorNode, createSvgNode } from './shapes.js';

import { applyBaseProps, applyLayoutSizing } from './base.js';
import { createTextNode, applyTextProps } from './text.js';
import { createFrameNode, createComponentNode } from './frame.js';
import { createRectangleNode, createEllipseNode, createPolygonNode, createStarNode, createLineNode, createVectorNode, createSvgNode } from './shapes.js';

/**
 * Create a new Figma node of the given type with properties applied.
 * @param type - Figma node type string (FRAME, TEXT, RECTANGLE, etc.)
 * @param props - Properties to apply
 * @returns Created SceneNode
 */
export async function createNode(type: string, props: Record<string, unknown>): Promise<SceneNode> {
  const normalizedType = type.toUpperCase();

  switch (normalizedType) {
    case 'FRAME':
      return createFrameNode(props);
    case 'TEXT':
      return createTextNode(props);
    case 'RECTANGLE':
      return createRectangleNode(props);
    case 'ELLIPSE':
      return createEllipseNode(props);
    case 'POLYGON':
      return createPolygonNode(props);
    case 'STAR':
      return createStarNode(props);
    case 'LINE':
      return createLineNode(props);
    case 'VECTOR':
      return createVectorNode(props);
    case 'SVG':
      return createSvgNode(props);
    case 'COMPONENT':
      return createComponentNode(props);
    default:
      // Fallback to frame for unknown types
      console.warn(`[VibeDesign] Unknown node type "${type}", falling back to FRAME`);
      return createFrameNode(props);
  }
}

/**
 * Apply properties to an existing node, dispatching to the right applier
 * based on node type.
 */
export async function applyPropsToNode(node: SceneNode, props: Record<string, unknown>): Promise<string[]> {
  const warnings: string[] = [];

  // Text nodes need special handling
  if (node.type === 'TEXT') {
    const textWarnings = await applyTextProps(node as TextNode, props);
    warnings.push(...textWarnings);
  }

  // Apply base props for all node types
  const baseWarnings = await applyBaseProps(node, props);
  warnings.push(...baseWarnings);

  return warnings;
}
