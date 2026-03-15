import { registerHandler } from './index.js';

const MAX_EXPORT_SIZE = 10 * 1024 * 1024; // 10MB

export function registerExportHandlers(): void {
  registerHandler('EXPORT_NODES', async (params) => {
    const { nodeId, format, scale = 1 } = params as {
      nodeId: string;
      format: 'PNG' | 'SVG' | 'PDF';
      scale?: number;
    };

    const node = await figma.getNodeByIdAsync(nodeId) as SceneNode;
    if (!node) throw Object.assign(new Error(`Node not found: ${nodeId}`), { code: 'NOT_FOUND' });

    const clampedScale = Math.min(Math.max(scale, 1), 4);

    if (format === 'SVG') {
      const bytes = await (node as ExportMixin).exportAsync({ format: 'SVG' });
      const svgString = String.fromCharCode(...bytes);
      return { data: svgString, format: 'SVG', size: bytes.length };
    }

    const exportSettings: ExportSettings = format === 'PDF'
      ? { format: 'PDF' }
      : { format: 'PNG', constraint: { type: 'SCALE', value: clampedScale } };

    const bytes = await (node as ExportMixin).exportAsync(exportSettings);

    if (bytes.length > MAX_EXPORT_SIZE) {
      throw Object.assign(
        new Error(`Export size (${(bytes.length / 1024 / 1024).toFixed(1)}MB) exceeds maximum (10MB). Try reducing scale or selecting a smaller subtree.`),
        { code: 'EXPORT_TOO_LARGE' }
      );
    }

    const base64 = figma.base64Encode(bytes);
    return { data: base64, format, size: bytes.length };
  });
}
