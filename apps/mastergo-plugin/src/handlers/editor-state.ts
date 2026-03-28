import { registerHandler } from './index.js';

export function registerEditorStateHandlers(): void {
  registerHandler('GET_EDITOR_STATE', async () => {
    const page = mg.document.currentPage;
    return {
      fileName: mg.document.name,
      currentPage: {
        id: page.id,
        name: page.name,
      },
      selection: mg.document.currentPage.selection.map((node) => ({
        id: node.id,
        name: node.name,
        type: node.type,
      })),
      viewport: {
        x: mg.viewport.center.x,
        y: mg.viewport.center.y,
        zoom: mg.viewport.zoom,
        bounds: (mg.viewport as any).bound,
      },
      pages: mg.document.children.map((p) => ({
        id: p.id,
        name: p.name,
      })),
    };
  });
}
