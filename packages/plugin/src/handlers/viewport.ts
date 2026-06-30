import { registerHandler } from './index.js';

export function registerViewportHandlers(): void {
  registerHandler('SET_VIEWPORT', async (params) => {
    const { nodeId, x, y, zoom } = params as {
      nodeId?: string;
      x?: number;
      y?: number;
      zoom?: number;
    };

    if (nodeId) {
      const node = await figma.getNodeByIdAsync(nodeId) as SceneNode;
      if (!node) throw Object.assign(new Error(`Node not found: ${nodeId}`), { code: 'NOT_FOUND' });
      figma.viewport.scrollAndZoomIntoView([node]);
      return { success: true, viewport: { center: figma.viewport.center, zoom: figma.viewport.zoom } };
    }

    if (x !== undefined && y !== undefined) {
      figma.viewport.center = { x, y };
    }
    if (zoom !== undefined) {
      figma.viewport.zoom = zoom;
    }

    return { success: true, viewport: { center: figma.viewport.center, zoom: figma.viewport.zoom } };
  });
}
