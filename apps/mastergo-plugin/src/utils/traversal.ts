export interface TraversalOptions {
  maxDepth?: number;
  currentDepth?: number;
}

/** Traverse a node tree with depth control */
export function traverseTree(
  node: SceneNode | PageNode,
  callback: (node: SceneNode, depth: number) => boolean | void,
  options: TraversalOptions = {}
): void {
  const { maxDepth = Infinity, currentDepth = 0 } = options;
  if (currentDepth > maxDepth) return;

  if ('children' in node) {
    for (const child of (node as ChildrenMixin).children) {
      const stop = callback(child as SceneNode, currentDepth);
      if (stop === true) return;
      if ('children' in child) {
        traverseTree(child as SceneNode, callback, {
          maxDepth,
          currentDepth: currentDepth + 1,
        });
      }
    }
  }
}

export interface SearchPattern {
  type?: string;
  name?: string;
  visible?: boolean;
  locked?: boolean;
}

/** Match a node against a search pattern */
export function matchPattern(node: SceneNode, pattern: SearchPattern): boolean {
  if (pattern.type && node.type !== pattern.type) return false;
  if (pattern.name) {
    try {
      const regex = new RegExp(pattern.name);
      if (!regex.test(node.name)) return false;
    } catch (_e) {
      if (node.name !== pattern.name) return false;
    }
  }
  if (pattern.visible !== undefined && (node as any).isVisible !== pattern.visible) return false;
  if (pattern.locked !== undefined && (node as any).isLocked !== pattern.locked) return false;
  return true;
}

/** Find all nodes matching a pattern within a subtree */
export function findMatchingNodes(
  root: SceneNode | PageNode,
  pattern: SearchPattern,
  maxDepth?: number
): SceneNode[] {
  const results: SceneNode[] = [];
  traverseTree(root, (node, depth) => {
    if (matchPattern(node, pattern)) {
      results.push(node);
    }
  }, { maxDepth });
  return results;
}
