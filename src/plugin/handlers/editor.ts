import { registerHandler } from './index.js';

export function registerEditorHandlers(): void {
  registerHandler('GET_EDITOR_STATE', async () => {
    const page = figma.currentPage;
    return {
      fileName: figma.root.name,
      currentPage: {
        id: page.id,
        name: page.name,
      },
      selection: figma.currentPage.selection.map((node) => ({
        id: node.id,
        name: node.name,
        type: node.type,
      })),
      viewport: {
        x: figma.viewport.center.x,
        y: figma.viewport.center.y,
        zoom: figma.viewport.zoom,
        bounds: figma.viewport.bounds,
      },
      pages: figma.root.children.map((p) => ({
        id: p.id,
        name: p.name,
      })),
    };
  });

  registerHandler('SET_VIEWPORT', async (params) => {
    const { nodeId, x, y, zoom } = params as {
      nodeId?: string;
      x?: number;
      y?: number;
      zoom?: number;
    };

    if (nodeId) {
      const node = figma.getNodeById(nodeId) as SceneNode;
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
