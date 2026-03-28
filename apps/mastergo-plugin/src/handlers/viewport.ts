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
      const node = mg.getNodeById(nodeId) as SceneNode;
      if (!node) throw Object.assign(new Error(`Node not found: ${nodeId}`), { code: 'NOT_FOUND' });
      mg.viewport.scrollAndZoomIntoView([node]);
      return { success: true, viewport: { center: mg.viewport.center, zoom: mg.viewport.zoom } };
    }

    if (x !== undefined && y !== undefined) {
      mg.viewport.center = { x, y };
    }
    if (zoom !== undefined) {
      mg.viewport.zoom = zoom;
    }

    return { success: true, viewport: { center: mg.viewport.center, zoom: mg.viewport.zoom } };
  });
}
