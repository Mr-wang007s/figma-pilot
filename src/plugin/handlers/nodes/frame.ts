/**
 * Frame node creator and property applier.
 * Handles Frame-specific properties + auto layout setup.
 */

import { applyBaseProps } from './base.js';

/**
 * Create a FrameNode with all frame-specific properties applied.
 */
export async function createFrameNode(props: Record<string, unknown>): Promise<FrameNode> {
  const frame = figma.createFrame();

  // Apply base props first (fills, position, size, etc.)
  await applyBaseProps(frame, props);

  // Apply frame-specific props
  await applyFrameProps(frame, props);

  return frame;
}

/** Apply frame-specific properties */
export async function applyFrameProps(node: FrameNode, _props: Record<string, unknown>): Promise<string[]> {
  const warnings: string[] = [];
  // Frame-specific properties are already handled by applyBaseProps
  // (clipsContent, layoutMode, padding, etc.)
  // This function exists for future frame-only extensions
  return warnings;
}

/**
 * Create a ComponentNode.
 */
export async function createComponentNode(props: Record<string, unknown>): Promise<ComponentNode> {
  const comp = figma.createComponent();
  await applyBaseProps(comp, props);
  return comp;
}
