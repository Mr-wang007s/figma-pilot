import { registerHandler } from './index.js';

const MAX_EXPORT_SIZE = 10 * 1024 * 1024; // 10MB

function base64Encode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let result = '';
  for (let i = 0; i < binary.length; i += 3) {
    const a = binary.charCodeAt(i);
    const b = i + 1 < binary.length ? binary.charCodeAt(i + 1) : 0;
    const c = i + 2 < binary.length ? binary.charCodeAt(i + 2) : 0;
    result += chars[a >> 2] + chars[((a & 3) << 4) | (b >> 4)] +
      (i + 1 < binary.length ? chars[((b & 15) << 2) | (c >> 6)] : '=') +
      (i + 2 < binary.length ? chars[c & 63] : '=');
  }
  return result;
}

function toUint8Array(data: Uint8Array | string): Uint8Array {
  if (typeof data === 'string') {
    const arr = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i++) arr[i] = data.charCodeAt(i);
    return arr;
  }
  return data;
}

export function registerExportHandlers(): void {
  registerHandler('EXPORT_NODES', async (params) => {
    const { nodeId, format, scale = 1 } = params as {
      nodeId: string;
      format: 'PNG' | 'SVG' | 'PDF';
      scale?: number;
    };

    const node = mg.getNodeById(nodeId) as SceneNode;
    if (!node) throw Object.assign(new Error(`Node not found: ${nodeId}`), { code: 'NOT_FOUND' });

    const clampedScale = Math.min(Math.max(scale, 1), 4);

    if (format === 'SVG') {
      const bytes = toUint8Array(await (node as ExportMixin).exportAsync({ format: 'SVG' }));
      const svgString = String.fromCharCode(...bytes);
      return { data: svgString, format: 'SVG', size: bytes.length };
    }

    const exportSettings: ExportSettings = format === 'PDF'
      ? { format: 'PDF' }
      : { format: 'PNG', constraint: { type: 'SCALE', value: clampedScale as number } };

    const bytes = toUint8Array(await (node as ExportMixin).exportAsync(exportSettings));

    if (bytes.length > MAX_EXPORT_SIZE) {
      throw Object.assign(
        new Error(`Export size (${(bytes.length / 1024 / 1024).toFixed(1)}MB) exceeds maximum (10MB). Try reducing scale or selecting a smaller subtree.`),
        { code: 'EXPORT_TOO_LARGE' }
      );
    }

    const base64 = base64Encode(bytes);
    return { data: base64, format, size: bytes.length };
  });
}
