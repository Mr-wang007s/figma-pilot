/**
 * Layer 1 — Direct message tests (4 tests).
 * These test the direct msg.type handlers: heartbeat-ping, get-editor-info, resize, get-user-id.
 */

import type { Transport, TestCase } from '../types.js';
import { errorMsg } from '../helpers.js';

const testHeartbeatPing: TestCase = async (transport) => {
  const name = '[L1] heartbeat-ping';
  const start = Date.now();
  try {
    const resp = await transport.sendDirect({ type: 'heartbeat-ping' }, 'heartbeat-pong');
    const duration = Date.now() - start;
    return { name, passed: true, duration, detail: `type=${resp.type}` };
  } catch (err) {
    return { name, passed: false, duration: Date.now() - start, detail: errorMsg(err) };
  }
};

const testGetEditorInfo: TestCase = async (transport) => {
  const name = '[L1] get-editor-info';
  const start = Date.now();
  try {
    const resp = await transport.sendDirect({ type: 'get-editor-info' }, 'editor-info');
    const duration = Date.now() - start;
    const data = resp.data as Record<string, unknown> | undefined;
    const detail = data
      ? `editor=${data.editorType} file="${data.fileName}" page="${data.currentPage}"`
      : 'no data';
    return { name, passed: true, duration, detail };
  } catch (err) {
    return { name, passed: false, duration: Date.now() - start, detail: errorMsg(err) };
  }
};

const testResize: TestCase = async (transport) => {
  const name = '[L1] resize';
  const start = Date.now();
  try {
    transport.postMessage({ type: 'resize', width: 320, height: 520 });
    await new Promise((r) => setTimeout(r, 200));
    const duration = Date.now() - start;
    return { name, passed: true, duration, detail: 'fire-and-forget (no error)' };
  } catch (err) {
    return { name, passed: false, duration: Date.now() - start, detail: errorMsg(err) };
  }
};

const testGetUserId: TestCase = async (transport) => {
  const name = '[L1] get-user-id';
  const start = Date.now();
  try {
    const resp = await transport.sendDirect({ type: 'get-user-id' }, 'user-id');
    const duration = Date.now() - start;
    const data = resp.data as Record<string, unknown> | undefined;
    const userId = data?.userId;
    const detail = userId ? `userId=${String(userId).substring(0, 16)}…` : 'userId=null';
    return { name, passed: true, duration, detail };
  } catch (err) {
    return { name, passed: false, duration: Date.now() - start, detail: errorMsg(err) };
  }
};

export const l1Tests: TestCase[] = [
  testHeartbeatPing,
  testGetEditorInfo,
  testResize,
  testGetUserId,
];
