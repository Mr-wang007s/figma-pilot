import { registerHandler } from './index.js';
import { serializeNode } from '../utils/serializer.js';
import { findMatchingNodes } from '../utils/traversal.js';
import type { SearchPattern } from '../utils/traversal.js';

export function registerBatchGetHandlers(): void {
  registerHandler('BATCH_GET', async (params) => {
    const {
      patterns,
      nodeIds,
      parentId,
      searchDepth,
      readDepth = 1,
      resolveInstances = false,
      resolveVariables = false,
    } = params as {
      patterns?: SearchPattern[];
      nodeIds?: string[];
      parentId?: string;
      searchDepth?: number;
      readDepth?: number;
      resolveInstances?: boolean;
      resolveVariables?: boolean;
    };

    const clampedDepth = Math.min(Math.max(readDepth, 0), 10);
    const results: { searched: Record<string, unknown>[]; read: Record<string, unknown>[] } = {
      searched: [],
      read: [],
    };

    // Determine search root
    let searchRoot: PageNode | SceneNode = figma.currentPage;
    if (parentId) {
      const node = await figma.getNodeByIdAsync(parentId);
      if (!node) throw Object.assign(new Error(`Parent node not found: ${parentId}`), { code: 'NOT_FOUND' });
      searchRoot = node as SceneNode;
    }

    // Pattern search
    if (patterns && patterns.length > 0) {
      for (const pattern of patterns) {
        const matches = findMatchingNodes(searchRoot, pattern, searchDepth);
        for (const node of matches) {
          results.searched.push(serializeNode(node, { depth: clampedDepth }));
        }
      }
    }

    // Direct node ID reads
    if (nodeIds && nodeIds.length > 0) {
      for (const nodeId of nodeIds) {
        const node = await figma.getNodeByIdAsync(nodeId);
        if (!node || node.type === 'DOCUMENT') {
          results.read.push({ id: nodeId, error: 'NOT_FOUND' });
        } else {
          results.read.push(serializeNode(node as SceneNode, { depth: clampedDepth }));
        }
      }
    }

    return results;
  });
}
