import { registerHandler } from './index.js';

export function registerEditorStateHandlers(): void {
  registerHandler('GET_EDITOR_STATE', async () => {
    console.log('[VibeDesign][GET_EDITOR_STATE] Handler entered');
    try {
      const page = mg.document.currentPage;
      console.log('[VibeDesign][GET_EDITOR_STATE] currentPage:', page?.name, 'id:', page?.id);
      console.log('[VibeDesign][GET_EDITOR_STATE] fileName:', mg.document?.name);
      console.log('[VibeDesign][GET_EDITOR_STATE] selection count:', page?.selection?.length);
      console.log('[VibeDesign][GET_EDITOR_STATE] viewport:', JSON.stringify({
        center: mg.viewport?.center,
        zoom: mg.viewport?.zoom,
      }));

      const result = {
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
      console.log('[VibeDesign][GET_EDITOR_STATE] Result built OK, pages:', result.pages?.length);
      return result;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const stack = e instanceof Error ? e.stack : undefined;
      console.error('[VibeDesign][GET_EDITOR_STATE] Error:', msg);
      if (stack) console.error('[VibeDesign][GET_EDITOR_STATE] Stack:', stack);
      throw e;
    }
  });
}
