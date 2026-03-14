import { registerHandler } from './index.js';
import { parseBatchDSL, validateBindings } from '../utils/dsl-parser.js';
import type { ParsedOperation } from '../utils/dsl-parser.js';

const MAX_OPERATIONS = 25;

export function registerBatchDesignHandlers(): void {
  registerHandler('BATCH_DESIGN', async (params) => {
    const { operations: dslString } = params as { operations: string };

    // Parse DSL
    const operations = parseBatchDSL(dslString);

    // Validate limits
    if (operations.length > MAX_OPERATIONS) {
      throw Object.assign(
        new Error(`Batch exceeds maximum of ${MAX_OPERATIONS} operations (got ${operations.length})`),
        { code: 'INVALID_PARAMS' }
      );
    }

    // Validate bindings
    validateBindings(operations);

    // Execute operations
    const bindings = new Map<string, SceneNode>();
    bindings.set('body', figma.currentPage as unknown as SceneNode);
    const results: Array<{ line: number; binding?: string; nodeId?: string; error?: string }> = [];
    const createdNodes: SceneNode[] = [];

    try {
      for (const op of operations) {
        const result = await executeOperation(op, bindings, createdNodes);
        results.push(result);
      }
    } catch (error) {
      // Rollback: remove all created nodes
      for (const node of createdNodes.reverse()) {
        try { node.remove(); } catch {}
      }
      throw error;
    }

    return { results, operationCount: operations.length };
  });
}

async function executeOperation(
  op: ParsedOperation,
  bindings: Map<string, SceneNode>,
  createdNodes: SceneNode[]
): Promise<{ line: number; binding?: string; nodeId?: string; error?: string }> {
  const resolveTarget = (ref: string): SceneNode => {
    const fromBinding = bindings.get(ref);
    if (fromBinding) return fromBinding;
    const node = figma.getNodeById(ref);
    if (!node) throw Object.assign(new Error(`Node not found: ${ref}`), { code: 'NOT_FOUND' });
    return node as SceneNode;
  };

  switch (op.op) {
    case 'I': {
      const parent = resolveTarget(op.target);
      if (!('appendChild' in parent)) {
        throw Object.assign(new Error(`Target ${op.target} cannot have children`), { code: 'INVALID_PARAMS' });
      }
      const props = op.args || {};
      const nodeType = (props.type as string) || 'FRAME';
      const newNode = await createNode(nodeType, props);
      (parent as FrameNode).appendChild(newNode);
      createdNodes.push(newNode);
      if (op.binding) bindings.set(op.binding, newNode);
      return { line: op.line, binding: op.binding, nodeId: newNode.id };
    }

    case 'U': {
      const node = resolveTarget(op.target);
      const props = op.args || {};
      await applyProps(node, props);
      return { line: op.line, nodeId: node.id };
    }

    case 'R': {
      const oldNode = resolveTarget(op.target);
      const parent = oldNode.parent;
      const index = parent ? (parent as ChildrenMixin).children.indexOf(oldNode as SceneNode) : 0;
      const props = op.args || {};
      const nodeType = (props.type as string) || oldNode.type;
      const newNode = await createNode(nodeType, props);
      if (parent && 'insertChild' in parent) {
        (parent as FrameNode).insertChild(index, newNode);
      }
      oldNode.remove();
      createdNodes.push(newNode);
      if (op.binding) bindings.set(op.binding, newNode);
      return { line: op.line, binding: op.binding, nodeId: newNode.id };
    }

    case 'M': {
      const node = resolveTarget(op.target);
      const props = op.args || {};
      const parentId = props.parentId as string | undefined;
      const index = props.index as number | undefined;
      if (parentId) {
        const newParent = resolveTarget(parentId);
        if ('insertChild' in newParent) {
          (newParent as FrameNode).insertChild(index ?? 0, node);
        }
      }
      if (props.x !== undefined) (node as LayoutMixin).x = props.x as number;
      if (props.y !== undefined) (node as LayoutMixin).y = props.y as number;
      return { line: op.line, nodeId: node.id };
    }

    case 'D': {
      const node = resolveTarget(op.target);
      const nodeId = node.id;
      node.remove();
      return { line: op.line, nodeId };
    }

    case 'C': {
      const node = resolveTarget(op.target);
      const clone = node.clone();
      createdNodes.push(clone);
      if (op.binding) bindings.set(op.binding, clone);
      return { line: op.line, binding: op.binding, nodeId: clone.id };
    }

    case 'IMG': {
      const node = resolveTarget(op.target);
      if (!op.url) throw Object.assign(new Error('IMG requires a URL'), { code: 'INVALID_PARAMS' });
      // In plugin sandbox, we can't fetch URLs directly from code.ts
      // We'd need to relay through ui.html — for now, set a placeholder
      // TODO: Implement image fetching via ui.html bridge
      return { line: op.line, nodeId: node.id, error: 'IMG operation requires ui.html bridge (not yet implemented)' };
    }

    default:
      throw Object.assign(new Error(`Unknown operation: ${op.op}`), { code: 'PARSE_ERROR' });
  }
}

async function createNode(type: string, props: Record<string, unknown>): Promise<SceneNode> {
  let node: SceneNode;

  switch (type) {
    case 'FRAME': node = figma.createFrame(); break;
    case 'RECTANGLE': node = figma.createRectangle(); break;
    case 'ELLIPSE': node = figma.createEllipse(); break;
    case 'POLYGON': node = figma.createPolygon(); break;
    case 'STAR': node = figma.createStar(); break;
    case 'LINE': node = figma.createLine(); break;
    case 'TEXT': {
      const textNode = figma.createText();
      // Must load font before setting text
      const family = (props.fontFamily as string) || 'Inter';
      const style = (props.fontStyle as string) || 'Regular';
      try {
        await figma.loadFontAsync({ family, style });
      } catch (_e) {
        // Fallback to Inter
        try {
          await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
        } catch (_e2) {
          throw Object.assign(
            new Error(`Failed to load font "${family} ${style}" and fallback "Inter Regular"`),
            { code: 'FIGMA_ERROR' }
          );
        }
      }
      node = textNode;
      break;
    }
    case 'VECTOR': node = figma.createVector(); break;
    case 'COMPONENT': node = figma.createComponent(); break;
    default: node = figma.createFrame(); break;
  }

  await applyProps(node, props);
  return node;
}

async function applyProps(node: SceneNode, props: Record<string, unknown>): Promise<void> {
  for (const [key, value] of Object.entries(props)) {
    if (key === 'type') continue; // Skip type, handled during creation
    try {
      switch (key) {
        case 'x': (node as LayoutMixin).x = value as number; break;
        case 'y': (node as LayoutMixin).y = value as number; break;
        case 'width': (node as LayoutMixin).resize(value as number, (node as LayoutMixin).height); break;
        case 'height': (node as LayoutMixin).resize((node as LayoutMixin).width, value as number); break;
        case 'name': node.name = value as string; break;
        case 'visible': node.visible = value as boolean; break;
        case 'locked': node.locked = value as boolean; break;
        case 'opacity': (node as BlendMixin).opacity = value as number; break;
        case 'fills': (node as GeometryMixin).fills = value as Paint[]; break;
        case 'strokes': (node as GeometryMixin).strokes = value as Paint[]; break;
        case 'strokeWeight': (node as GeometryMixin).strokeWeight = value as number; break;
        case 'cornerRadius':
          if ('cornerRadius' in node) (node as RectangleNode).cornerRadius = value as number;
          break;
        case 'content':
        case 'characters':
          if (node.type === 'TEXT') {
            const tn = node as TextNode;
            const fn = tn.fontName;
            if (fn !== figma.mixed) await figma.loadFontAsync(fn);
            tn.characters = value as string;
          }
          break;
        case 'fontSize':
          if (node.type === 'TEXT') {
            const tn = node as TextNode;
            const fn = tn.fontName;
            if (fn !== figma.mixed) await figma.loadFontAsync(fn);
            tn.fontSize = value as number;
          }
          break;
        case 'fontFamily':
          if (node.type === 'TEXT') {
            const tn = node as TextNode;
            const style = (props as Record<string, unknown>).fontStyle as string || 'Regular';
            await figma.loadFontAsync({ family: value as string, style });
            tn.fontName = { family: value as string, style };
          }
          break;
        case 'fontWeight':
          // fontWeight maps to fontName style in Figma
          break;
        case 'layoutMode':
          if ('layoutMode' in node) (node as FrameNode).layoutMode = value as 'NONE' | 'HORIZONTAL' | 'VERTICAL';
          break;
        case 'itemSpacing':
          if ('itemSpacing' in node) (node as FrameNode).itemSpacing = value as number;
          break;
        case 'paddingLeft':
          if ('paddingLeft' in node) (node as FrameNode).paddingLeft = value as number;
          break;
        case 'paddingRight':
          if ('paddingRight' in node) (node as FrameNode).paddingRight = value as number;
          break;
        case 'paddingTop':
          if ('paddingTop' in node) (node as FrameNode).paddingTop = value as number;
          break;
        case 'paddingBottom':
          if ('paddingBottom' in node) (node as FrameNode).paddingBottom = value as number;
          break;
        case 'effects':
          if ('effects' in node) (node as BlendMixin).effects = value as Effect[];
          break;
      }
    } catch (e) {
      console.warn(`Failed to set ${key}:`, e);
    }
  }
}
