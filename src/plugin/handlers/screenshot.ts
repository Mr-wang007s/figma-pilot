import { registerHandler } from './index.js';

export function registerScreenshotHandlers(): void {
  registerHandler('GET_SCREENSHOT', async (params) => {
    const { nodeId, scale = 1 } = params as { nodeId: string; scale?: number };
    const node = await figma.getNodeByIdAsync(nodeId) as SceneNode;
    if (!node) throw Object.assign(new Error(`Node not found: ${nodeId}`), { code: 'NOT_FOUND' });

    const bytes = await (node as ExportMixin).exportAsync({
      format: 'PNG',
      constraint: { type: 'SCALE', value: Math.min(Math.max(scale, 0.5), 4) },
    });

    // Convert to base64
    const base64 = figma.base64Encode(bytes);
    return { base64, format: 'PNG', size: bytes.length };
  });
}
