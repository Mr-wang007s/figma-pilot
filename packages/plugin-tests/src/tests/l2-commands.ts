/**
 * Layer 2 — Command pipeline tests (14 tests).
 * Each test verifies that the command can be dispatched and a response received.
 */

import type { TestCase } from '../types.js';
import { cmdTest, summarizeData } from '../helpers.js';

const testGetEditorState = cmdTest('GET_EDITOR_STATE', {}, {
  summarize: (d) => {
    const data = d as Record<string, unknown> | null;
    return data ? `editor=${data.editorType ?? '?'} file="${data.fileName ?? '?'}"` : 'null';
  },
});

const testSetViewport = cmdTest('SET_VIEWPORT', { zoomToFit: true });

const testBatchGet = cmdTest('BATCH_GET', {}, {
  summarize: (d) => {
    const data = d as Record<string, unknown> | null;
    if (data?.results && Array.isArray(data.results)) {
      return `${data.results.length} top-level node(s)`;
    }
    return summarizeData(d);
  },
});

const testBatchDesign = cmdTest('BATCH_DESIGN', {
  operations: [
    'testFrame=I(document,{type:"frame",name:"__api_test__",width:1,height:1,x:99999,y:99999})',
    'D(testFrame)',
  ].join('\n'),
}, {
  summarize: (d) => {
    const data = d as Record<string, unknown> | null;
    return data?.message ? String(data.message) : summarizeData(d);
  },
});

const testGetScreenshot = cmdTest('GET_SCREENSHOT', {
  nodeId: '__test_nonexistent__',
  scale: 0.5,
}, {
  allowError: ['INTERNAL_ERROR', 'INVALID_NODE', 'NOT_FOUND'],
  summarize: (d) => {
    const data = d as Record<string, unknown> | null;
    if (data?.base64) {
      return `base64 length=${String(data.base64).length}`;
    }
    return summarizeData(d);
  },
});

const testSnapshotLayout = cmdTest('SNAPSHOT_LAYOUT', { maxDepth: 0 });

const testGetLocalStyles = cmdTest('GET_LOCAL_STYLES', {}, {
  summarize: (d) => {
    const data = d as Record<string, unknown> | null;
    if (!data) return 'null';
    const counts = Object.entries(data)
      .map(([k, v]) => `${k}=${Array.isArray(v) ? v.length : '?'}`)
      .join(' ');
    return counts || summarizeData(d);
  },
});

const testGetLocalComponents = cmdTest('GET_LOCAL_COMPONENTS', {}, {
  summarize: (d) => {
    const data = d as Record<string, unknown> | null;
    if (data?.components && Array.isArray(data.components)) {
      return `${data.components.length} component(s)`;
    }
    return summarizeData(d);
  },
});

const testGetVariables = cmdTest('GET_VARIABLES', {}, {
  allowError: ['NOT_SUPPORTED', 'INTERNAL_ERROR'],
});

const testSetVariables = cmdTest('SET_VARIABLES', { variables: [] }, {
  allowError: ['NOT_SUPPORTED', 'INTERNAL_ERROR'],
});

const testFindEmptySpace = cmdTest('FIND_EMPTY_SPACE_ON_CANVAS', {
  width: 100, height: 100, direction: 'right',
}, {
  summarize: (d) => {
    const data = d as Record<string, unknown> | null;
    if (data?.x !== undefined && data?.y !== undefined) {
      return `x=${data.x} y=${data.y}`;
    }
    return summarizeData(d);
  },
});

const testSearchProperties = cmdTest('SEARCH_ALL_UNIQUE_PROPERTIES', {
  parentIds: [], properties: ['name'],
}, {
  allowError: ['INTERNAL_ERROR'],
});

const testReplaceProperties = cmdTest('REPLACE_ALL_MATCHING_PROPERTIES', {
  parentIds: [], find: {}, replace: {},
}, {
  allowError: ['INTERNAL_ERROR'],
  summarize: (d) => {
    const data = d as Record<string, unknown> | null;
    return data?.replaced !== undefined ? `replaced=${data.replaced}` : summarizeData(d);
  },
});

const testExportNodes = cmdTest('EXPORT_NODES', {
  nodeId: '__test_nonexistent__', format: 'PNG',
}, {
  allowError: ['INTERNAL_ERROR', 'INVALID_PARAMS', 'NOT_FOUND'],
  summarize: (d) => {
    const data = d as Record<string, unknown> | null;
    if (data?.data) {
      return `data length=${String(data.data).length} format=${data.format ?? '?'}`;
    }
    return summarizeData(d);
  },
});

export const l2Tests: TestCase[] = [
  testGetEditorState,
  testSetViewport,
  testBatchGet,
  testBatchDesign,
  testGetScreenshot,
  testSnapshotLayout,
  testGetLocalStyles,
  testGetLocalComponents,
  testGetVariables,
  testSetVariables,
  testFindEmptySpace,
  testSearchProperties,
  testReplaceProperties,
  testExportNodes,
];
