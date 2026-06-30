/**
 * Shape node creators — Rectangle, Ellipse, Polygon, Star, Line, Vector.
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
