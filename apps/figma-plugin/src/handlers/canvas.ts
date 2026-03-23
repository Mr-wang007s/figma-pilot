import { registerHandler } from './index.js';

export function registerCanvasHandlers(): void {
  registerHandler('FIND_EMPTY_SPACE_ON_CANVAS', async (params) => {
    const { direction, width, height, padding = 100, nodeId } = params as {
      direction: 'top' | 'right' | 'bottom' | 'left';
      width: number; height: number; padding?: number; nodeId?: string;
    };

    let referenceNodes: SceneNode[] = [];
    if (nodeId) {
      const node = await figma.getNodeByIdAsync(nodeId) as SceneNode;
      if (!node) throw Object.assign(new Error(`Node not found: ${nodeId}`), { code: 'NOT_FOUND' });
      referenceNodes = [node];
    } else {
      referenceNodes = figma.currentPage.children.filter((n) => n.visible) as SceneNode[];
    }

    if (referenceNodes.length === 0) {
      return { x: 0, y: 0 };
    }

    // Compute bounding box of all reference nodes
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const node of referenceNodes) {
      if ('absoluteBoundingBox' in node) {
        const bounds = (node as LayoutMixin).absoluteBoundingBox;
        if (bounds) {
          minX = Math.min(minX, bounds.x);
          minY = Math.min(minY, bounds.y);
          maxX = Math.max(maxX, bounds.x + bounds.width);
          maxY = Math.max(maxY, bounds.y + bounds.height);
        }
      }
    }

    switch (direction) {
      case 'right': return { x: maxX + padding, y: minY };
      case 'left': return { x: minX - padding - width, y: minY };
      case 'bottom': return { x: minX, y: maxY + padding };
      case 'top': return { x: minX, y: minY - padding - height };
      default: return { x: maxX + padding, y: minY };
    }
  });
}
