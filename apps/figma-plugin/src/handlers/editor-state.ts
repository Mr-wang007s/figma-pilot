import { registerHandler } from './index.js';

export function registerEditorStateHandlers(): void {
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
}
