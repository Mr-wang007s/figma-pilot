/**
 * Shape node creators — Rectangle, Ellipse, Polygon, Star, Line, Vector.
 * These share DefaultShapeMixin properties.
 */

import { applyBaseProps } from './base.js';

export async function createRectangleNode(props: Record<string, unknown>): Promise<RectangleNode> {
  const node = mg.createRectangle();
  await applyBaseProps(node, props);
  return node;
}

export async function createEllipseNode(props: Record<string, unknown>): Promise<EllipseNode> {
  const node = mg.createEllipse();
  await applyBaseProps(node, props);
  return node;
}

export async function createPolygonNode(props: Record<string, unknown>): Promise<PolygonNode> {
  const node = mg.createPolygon();
  await applyBaseProps(node, props);
  return node;
}

export async function createStarNode(props: Record<string, unknown>): Promise<StarNode> {
  const node = mg.createStar();
  await applyBaseProps(node, props);
  return node;
}

export async function createLineNode(props: Record<string, unknown>): Promise<LineNode> {
  const node = mg.createLine();
  await applyBaseProps(node, props);
  return node;
}

export async function createVectorNode(props: Record<string, unknown>): Promise<PenNode> {
  const node = mg.createPen();
  await applyBaseProps(node, props);
  return node;
}
