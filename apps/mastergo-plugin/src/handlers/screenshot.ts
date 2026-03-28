import { registerHandler } from './index.js';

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

export function registerScreenshotHandlers(): void {
  registerHandler('GET_SCREENSHOT', async (params) => {
    const { nodeId, scale = 1 } = params as { nodeId: string; scale?: number };
    const node = mg.getNodeById(nodeId) as SceneNode;
    if (!node) throw Object.assign(new Error(`Node not found: ${nodeId}`), { code: 'NOT_FOUND' });

    const result = await (node as ExportMixin).exportAsync({
      format: 'PNG',
      constraint: { type: 'SCALE', value: Math.min(Math.max(scale, 0.5), 4) },
    });

    const bytes = toUint8Array(result);
    const base64 = base64Encode(bytes);
    return { base64, format: 'PNG', size: bytes.length };
  });
}
