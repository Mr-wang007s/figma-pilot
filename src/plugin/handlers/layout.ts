import { registerHandler } from './index.js';
import { serializeNode } from '../utils/serializer.js';

export function registerLayoutHandlers(): void {
  registerHandler('SNAPSHOT_LAYOUT', async (params) => {
    const { nodeId, problemsOnly = false } = params as { nodeId: string; problemsOnly?: boolean };
    const node = await figma.getNodeByIdAsync(nodeId) as SceneNode;
    if (!node) throw Object.assign(new Error(`Node not found: ${nodeId}`), { code: 'NOT_FOUND' });

    const layout = analyzeLayout(node);

    if (problemsOnly) {
      return { problems: layout.problems, nodeId: node.id, nodeName: node.name };
    }

    return layout;
  });
}

interface LayoutInfo {
  node: Record<string, unknown>;
  children: LayoutInfo[];
  problems: LayoutProblem[];
}

interface LayoutProblem {
  nodeId: string;
  nodeName: string;
  type: 'overlap' | 'clipping' | 'misalignment' | 'overflow';
  details: string;
  relatedNodeId?: string;
}

function analyzeLayout(node: SceneNode): LayoutInfo {
  const serialized = serializeNode(node, { depth: 0 });
  const problems: LayoutProblem[] = [];
  const childLayouts: LayoutInfo[] = [];

  if ('children' in node) {
    const children = (node as ChildrenMixin).children as SceneNode[];

    // Check for overlapping siblings
    for (let i = 0; i < children.length; i++) {
      for (let j = i + 1; j < children.length; j++) {
        const a = children[i];
        const b = children[j];
        if (a.visible && b.visible && nodesOverlap(a, b)) {
          problems.push({
            nodeId: a.id,
            nodeName: a.name,
            type: 'overlap',
            details: `Overlaps with "${b.name}"`,
            relatedNodeId: b.id,
          });
        }
      }
    }

    // Check for children overflowing parent
    if ('absoluteBoundingBox' in node) {
      const parentBounds = (node as LayoutMixin).absoluteBoundingBox;
      if (parentBounds && 'clipsContent' in node && (node as FrameNode).clipsContent) {
        for (const child of children) {
          if ('absoluteBoundingBox' in child && child.visible) {
            const childBounds = (child as LayoutMixin).absoluteBoundingBox;
            if (childBounds && isOverflowing(parentBounds, childBounds)) {
              problems.push({
                nodeId: child.id,
                nodeName: child.name,
                type: 'overflow',
                details: `Overflows parent "${node.name}" bounds (clipped)`,
              });
            }
          }
        }
      }
    }

    for (const child of children) {
      childLayouts.push(analyzeLayout(child));
    }
  }

  // Collect problems from children
  const allProblems = [...problems, ...childLayouts.flatMap((c) => c.problems)];

  return { node: serialized, children: childLayouts, problems: allProblems };
}

function nodesOverlap(a: SceneNode, b: SceneNode): boolean {
  if (!('absoluteBoundingBox' in a) || !('absoluteBoundingBox' in b)) return false;
  const ab = (a as LayoutMixin).absoluteBoundingBox;
  const bb = (b as LayoutMixin).absoluteBoundingBox;
  if (!ab || !bb) return false;
  const tolerance = 1;
  return !(
    ab.x + ab.width <= bb.x + tolerance ||
    bb.x + bb.width <= ab.x + tolerance ||
    ab.y + ab.height <= bb.y + tolerance ||
    bb.y + bb.height <= ab.y + tolerance
  );
}

function isOverflowing(parent: Rect, child: Rect): boolean {
  return (
    child.x < parent.x ||
    child.y < parent.y ||
    child.x + child.width > parent.x + parent.width ||
    child.y + child.height > parent.y + parent.height
  );
}

interface Rect { x: number; y: number; width: number; height: number; }
