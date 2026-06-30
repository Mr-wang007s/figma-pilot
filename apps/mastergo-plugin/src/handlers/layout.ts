import { registerHandler } from './index.js';

export function registerLayoutHandlers(): void {
  registerHandler('SNAPSHOT_LAYOUT', async (params) => {
    const { nodeId, maxDepth, problemsOnly = false } = params as {
      nodeId?: string;
      maxDepth?: number;
      problemsOnly?: boolean;
    };

    // Resolve target node: specific node or current page
    let targetNode: BaseNode;
    if (nodeId) {
      const found = mg.getNodeById(nodeId);
      if (!found) throw Object.assign(new Error(`Node not found: ${nodeId}`), { code: 'NOT_FOUND' });
      targetNode = found;
    } else {
      targetNode = mg.document.currentPage;
    }

    // Effective depth: maxDepth controls how deep into the subtree we go
    // maxDepth=0 → target node + children as stubs (names, positions, sizes)
    // maxDepth=1 → target node + children fully expanded, grandchildren as stubs
    // undefined  → default to 1 (node + direct children)
    const effectiveMaxDepth = maxDepth ?? 1;

    // PageNode is not a SceneNode — treat it as a root container
    if (targetNode.type === 'PAGE') {
      const page = targetNode as PageNode;
      const children = page.children as SceneNode[];
      const childLayouts: LayoutNodeInfo[] = [];
      const problems: LayoutProblem[] = [];

      // Check for overlapping top-level frames
      detectOverlaps(children, problems);

      for (const child of children) {
        childLayouts.push(buildLayoutInfo(child, 0, effectiveMaxDepth, problems));
      }

      const result: SnapshotResult = {
        id: page.id,
        name: page.name,
        type: 'PAGE',
        childCount: children.length,
        children: childLayouts,
        problems,
      };

      if (problemsOnly) {
        return { id: page.id, name: page.name, type: 'PAGE', problems };
      }
      return result;
    }

    // SceneNode path
    const sceneNode = targetNode as SceneNode;
    const problems: LayoutProblem[] = [];
    const layout = buildLayoutInfo(sceneNode, 0, effectiveMaxDepth, problems);

    if (problemsOnly) {
      return { id: sceneNode.id, name: sceneNode.name, type: sceneNode.type, problems };
    }

    return { ...layout, problems };
  });
}

// ─── Types ───────────────────────────────────────────────────

interface SnapshotResult {
  id: string;
  name: string;
  type: string;
  childCount: number;
  children: LayoutNodeInfo[];
  problems: LayoutProblem[];
}

interface LayoutNodeInfo {
  id: string;
  name: string;
  type: string;
  visible: boolean;
  // Absolute bounding box (canvas coordinates)
  absoluteBoundingBox: Rect | null;
  // Relative position within parent
  x: number;
  y: number;
  width: number;
  height: number;
  // Auto-layout properties (only for frames with auto-layout)
  autoLayout?: {
    mode: string;           // "HORIZONTAL" | "VERTICAL" | "NONE"
    primaryAxisSizing: string;
    counterAxisSizing: string;
    primaryAxisAlign: string;
    counterAxisAlign: string;
    padding: { top: number; right: number; bottom: number; left: number };
    gap: number;
  };
  // Clip content
  clipsContent?: boolean;
  // Constraints
  constraints?: { horizontal: string; vertical: string };
  // Rotation & opacity (only if non-default)
  rotation?: number;
  opacity?: number;
  // Text content (for TEXT nodes)
  characters?: string;
  fontSize?: number;
  // Component info
  componentId?: string;   // for INSTANCE nodes
  // Children
  childCount?: number;
  children?: LayoutNodeInfo[];
}

interface LayoutProblem {
  nodeId: string;
  nodeName: string;
  type: 'overlap' | 'overflow';
  details: string;
  relatedNodeId?: string;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// ─── Layout Info Builder ─────────────────────────────────────

function buildLayoutInfo(
  node: SceneNode,
  currentDepth: number,
  maxDepth: number,
  problems: LayoutProblem[],
): LayoutNodeInfo {
  const info: LayoutNodeInfo = {
    id: node.id,
    name: node.name,
    type: node.type,
    visible: node.isVisible,
    absoluteBoundingBox: getAbsoluteBoundingBox(node),
    x: 'x' in node ? (node as LayoutMixin).x : 0,
    y: 'y' in node ? (node as LayoutMixin).y : 0,
    width: 'width' in node ? (node as LayoutMixin).width : 0,
    height: 'height' in node ? (node as LayoutMixin).height : 0,
  };

  // Auto-layout info (frames only)
  if ('flexMode' in node) {
    const frame = node as FrameNode;
    if (frame.flexMode !== 'NONE') {
      info.autoLayout = {
        mode: frame.flexMode,
        primaryAxisSizing: frame.mainAxisSizingMode,
        counterAxisSizing: frame.crossAxisSizingMode,
        primaryAxisAlign: frame.mainAxisAlignItems,
        counterAxisAlign: frame.crossAxisAlignItems,
        padding: {
          top: frame.paddingTop,
          right: frame.paddingRight,
          bottom: frame.paddingBottom,
          left: frame.paddingLeft,
        },
        gap: frame.itemSpacing,
      };
    }
    info.clipsContent = frame.clipsContent;
  }

  // Constraints
  if ('constraints' in node) {
    info.constraints = (node as ConstraintMixin).constraints;
  }

  // Rotation / opacity (only include if non-default to save space)
  if ('rotation' in node) {
    const rot = (node as LayoutMixin).rotation;
    if (rot !== 0) info.rotation = rot;
  }
  if ('opacity' in node) {
    const op = (node as BlendMixin).opacity;
    if (op !== 1) info.opacity = op;
  }

  // Text info (lightweight — only content & size, not full styling)
  if (node.type === 'TEXT') {
    const textNode = node as TextNode;
    info.characters = textNode.characters;
    const firstStyle = textNode.textStyles[0];
    if (firstStyle) info.fontSize = firstStyle.textStyle.fontSize;
  }

  // Instance component reference
  if (node.type === 'INSTANCE') {
    info.componentId = (node as InstanceNode).mainComponent?.id;
  }

  // Children handling
  if ('children' in node) {
    const children = (node as ChildrenMixin).children as SceneNode[];
    info.childCount = children.length;

    if (currentDepth < maxDepth) {
      // Recurse: full layout info for children
      detectOverlaps(children, problems);
      detectOverflow(node as SceneNode, children, problems);

      info.children = children.map((child) =>
        buildLayoutInfo(child, currentDepth + 1, maxDepth, problems)
      );
    } else if (children.length > 0) {
      // Stub: just enough info to understand the layout
      info.children = children.map((child) => ({
        id: child.id,
        name: child.name,
        type: child.type,
        visible: child.isVisible,
        absoluteBoundingBox: getAbsoluteBoundingBox(child),
        x: 'x' in child ? (child as LayoutMixin).x : 0,
        y: 'y' in child ? (child as LayoutMixin).y : 0,
        width: 'width' in child ? (child as LayoutMixin).width : 0,
        height: 'height' in child ? (child as LayoutMixin).height : 0,
        childCount: 'children' in child ? (child as ChildrenMixin).children.length : 0,
      }));
    }
  }

  return info;
}

// ─── Helpers ─────────────────────────────────────────────────

function getAbsoluteBoundingBox(node: SceneNode): Rect | null {
  if ('absoluteBoundingBox' in node) {
    const bbox = (node as LayoutMixin).absoluteBoundingBox;
    if (bbox) return { x: bbox.x, y: bbox.y, width: bbox.width, height: bbox.height };
  }
  return null;
}

function detectOverlaps(children: SceneNode[], problems: LayoutProblem[]): void {
  for (let i = 0; i < children.length; i++) {
    for (let j = i + 1; j < children.length; j++) {
      const a = children[i];
      const b = children[j];
      if (a.isVisible && b.isVisible && nodesOverlap(a, b)) {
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
}

function detectOverflow(parent: SceneNode, children: SceneNode[], problems: LayoutProblem[]): void {
  if (!('absoluteBoundingBox' in parent)) return;
  const parentBounds = (parent as LayoutMixin).absoluteBoundingBox;
  if (!parentBounds) return;
  if (!('clipsContent' in parent) || !(parent as FrameNode).clipsContent) return;

  for (const child of children) {
    if (!child.isVisible) continue;
    if (!('absoluteBoundingBox' in child)) continue;
    const childBounds = (child as LayoutMixin).absoluteBoundingBox;
    if (!childBounds) continue;
    if (isOverflowing(parentBounds, childBounds)) {
      problems.push({
        nodeId: child.id,
        nodeName: child.name,
        type: 'overflow',
        details: `Overflows parent "${parent.name}" bounds (clipped)`,
      });
    }
  }
}

function nodesOverlap(a: SceneNode, b: SceneNode): boolean {
  const ab = getAbsoluteBoundingBox(a);
  const bb = getAbsoluteBoundingBox(b);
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
