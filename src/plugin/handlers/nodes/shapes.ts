/**
 * Shape node creators — Rectangle, Ellipse, Polygon, Star, Line, Vector, SVG.
 * These share DefaultShapeMixin properties.
 */

import { applyBaseProps } from './base.js';

export async function createRectangleNode(props: Record<string, unknown>): Promise<RectangleNode> {
  const node = figma.createRectangle();
  await applyBaseProps(node, props);
  return node;
}

export async function createEllipseNode(props: Record<string, unknown>): Promise<EllipseNode> {
  const node = figma.createEllipse();
  await applyBaseProps(node, props);
  return node;
}

export async function createPolygonNode(props: Record<string, unknown>): Promise<PolygonNode> {
  const node = figma.createPolygon();
  await applyBaseProps(node, props);
  return node;
}

export async function createStarNode(props: Record<string, unknown>): Promise<StarNode> {
  const node = figma.createStar();
  await applyBaseProps(node, props);
  return node;
}

export async function createLineNode(props: Record<string, unknown>): Promise<LineNode> {
  const node = figma.createLine();
  await applyBaseProps(node, props);
  return node;
}

export async function createVectorNode(props: Record<string, unknown>): Promise<VectorNode> {
  const node = figma.createVector();
  await applyBaseProps(node, props);
  return node;
}

/**
 * Create a node from an SVG string using figma.createNodeFromSvg().
 * The SVG content is passed via the `svg` property in props.
 * Returns a FrameNode containing the parsed SVG paths.
 */
export async function createSvgNode(props: Record<string, unknown>): Promise<FrameNode> {
  const svgString = props.svg as string;
  if (!svgString || typeof svgString !== 'string') {
    throw Object.assign(
      new Error('SVG node requires an "svg" property containing a valid SVG string'),
      { code: 'INVALID_PARAMS' }
    );
  }

  const node = figma.createNodeFromSvg(svgString);
  await applyBaseProps(node, props);
  return node;
}
