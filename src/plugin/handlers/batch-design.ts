import { registerHandler } from './index.js';
import { parseBatchDSL, validateBindings } from '../utils/dsl-parser.js';
import type { ParsedOperation } from '../utils/dsl-parser.js';
import { createNode, applyPropsToNode, applyLayoutSizing } from './nodes/index.js';
import { serializeNode } from '../utils/serializer.js';

const MAX_OPERATIONS = 25;

export function registerBatchDesignHandlers(): void {
  registerHandler('BATCH_DESIGN', async (params) => {
    const { operations: dslString } = params as { operations: string };

    if (!dslString || typeof dslString !== 'string') {
      throw Object.assign(new Error('Missing or invalid "operations" parameter'), { code: 'INVALID_PARAMS' });
    }

    // Parse DSL
    let operations: ParsedOperation[];
    try {
      operations = parseBatchDSL(dslString);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      throw Object.assign(new Error(`DSL parse error: ${msg}`), { code: 'PARSE_ERROR' });
    }

    // Validate limits
    if (operations.length > MAX_OPERATIONS) {
      throw Object.assign(
        new Error(`Batch exceeds maximum of ${MAX_OPERATIONS} operations (got ${operations.length})`),
        { code: 'INVALID_PARAMS' }
      );
    }

    if (operations.length === 0) {
      return { results: [], operationCount: 0, warnings: ['No operations to execute'] };
    }

    // Validate bindings
    try {
      validateBindings(operations);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      throw Object.assign(new Error(`Binding validation error: ${msg}`), { code: 'PARSE_ERROR' });
    }

    // Execute operations
    const bindings = new Map<string, SceneNode>();
    bindings.set('body', figma.currentPage as unknown as SceneNode);
    bindings.set('document', figma.currentPage as unknown as SceneNode);

    const results: Array<{
      line: number;
      binding?: string;
      nodeId?: string;
      nodeType?: string;
      error?: string;
      warnings?: string[];
    }> = [];
    const createdNodes: SceneNode[] = [];
    const allWarnings: string[] = [];

    try {
      for (const op of operations) {
        const result = await executeOperation(op, bindings, createdNodes);
        results.push(result);
        if (result.warnings) allWarnings.push(...result.warnings);
      }
    } catch (error) {
      // Rollback: remove all created nodes
      for (const node of createdNodes.reverse()) {
        try { node.remove(); } catch { /* already removed */ }
      }
      const msg = error instanceof Error ? error.message : String(error);
      const code = (error as { code?: string })?.code || 'INTERNAL_ERROR';
      throw Object.assign(new Error(`Operation failed (rolled back ${createdNodes.length} nodes): ${msg}`), { code });
    }

    // Serialize created/modified nodes for response (depth 2)
    const resultNodes: Array<Record<string, unknown> | null> = [];
    for (const r of results) {
      if (!r.nodeId) continue;
      try {
        const node = await figma.getNodeByIdAsync(r.nodeId);
        if (node) resultNodes.push(serializeNode(node as SceneNode, { depth: 2 }));
      } catch { /* node might have been moved/deleted */ }
    }

    return {
      results,
      operationCount: operations.length,
      warnings: allWarnings.length > 0 ? allWarnings : undefined,
      nodes: resultNodes,
    };
  });
}

/** Strip quotes from a string if surrounded by them */
function stripQuotes(s: string): string {
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  return s;
}

/** Resolve a binding expression with + concatenation into a resolved string */
function resolveBindingExpr(expr: string, bindings: Map<string, SceneNode>): string {
  if (!expr.includes('+')) {
    const cleaned = stripQuotes(expr.trim());
    // If it's a binding name, resolve to node ID
    const bound = bindings.get(cleaned);
    if (bound) return bound.id;
    return cleaned;
  }

  // Split on + and resolve each part
  const parts = expr.split('+').map(p => p.trim());
  const resolved = parts.map(part => {
    const cleaned = stripQuotes(part);
    const bound = bindings.get(cleaned);
    if (bound) return bound.id;
    return cleaned;
  });

  return resolved.join('');
}

/** Resolve a target reference to a SceneNode */
async function resolveTarget(ref: string, bindings: Map<string, SceneNode>): Promise<SceneNode> {
  // First resolve any binding expressions (foo+"/bar" → "16:4/bar")
  const resolved = ref.includes('+') ? resolveBindingExpr(ref, bindings) : stripQuotes(ref.trim());

  // Check bindings first (for simple binding names)
  const fromBinding = bindings.get(resolved);
  if (fromBinding) return fromBinding;

  // Handle path expressions: "binding/childName" or "nodeId/childName"
  if (resolved.includes('/')) {
    const parts = resolved.split('/');
    // The first part might be a binding name or nodeId
    let current: SceneNode;
    const firstPart = parts[0];
    const firstBinding = bindings.get(firstPart);
    if (firstBinding) {
      current = firstBinding;
    } else {
      const firstNode = await figma.getNodeByIdAsync(firstPart);
      if (!firstNode) {
        throw Object.assign(new Error(`Node not found: "${firstPart}" in path "${resolved}"`), { code: 'NOT_FOUND' });
      }
      current = firstNode as SceneNode;
    }

    for (let i = 1; i < parts.length; i++) {
      if (!('children' in current)) {
        throw Object.assign(new Error(`Node "${parts.slice(0, i).join('/')}" has no children`), { code: 'NOT_FOUND' });
      }
      const children = (current as ChildrenMixin).children;
      const childName = parts[i];

      // Try by name first, then by ID
      let found = children.find(c => c.name === childName) as SceneNode | undefined;
      if (!found) {
        found = children.find(c => c.id === childName) as SceneNode | undefined;
      }
      if (!found) {
        throw Object.assign(
          new Error(`Child "${childName}" not found in "${parts.slice(0, i).join('/')}"`),
          { code: 'NOT_FOUND' }
        );
      }
      current = found;
    }
    return current;
  }

  // Try as node ID (async)
  const node = await figma.getNodeByIdAsync(resolved);
  if (!node) {
    throw Object.assign(new Error(`Node not found: "${resolved}"`), { code: 'NOT_FOUND' });
  }
  return node as SceneNode;
}

async function executeOperation(
  op: ParsedOperation,
  bindings: Map<string, SceneNode>,
  createdNodes: SceneNode[]
): Promise<{
  line: number;
  binding?: string;
  nodeId?: string;
  nodeType?: string;
  error?: string;
  warnings?: string[];
}> {
  const warnings: string[] = [];

  switch (op.op) {
    case 'I': {
      // Insert: binding=I(parent, {props})
      const parent = await resolveTarget(op.target, bindings);
      if (!('appendChild' in parent)) {
        throw Object.assign(
          new Error(`Target "${op.target}" (${parent.type}) cannot have children`),
          { code: 'INVALID_PARAMS' }
        );
      }

      const props = op.args || {};
      const nodeType = String(props.type || 'FRAME').toUpperCase();

      let newNode: SceneNode;

      // Handle ref type — component instance creation
      if (nodeType === 'REF' && props.ref) {
        const refId = stripQuotes(String(props.ref));
        const compNode = await figma.getNodeByIdAsync(refId);
        if (!compNode || compNode.type !== 'COMPONENT') {
          throw Object.assign(
            new Error(`Component ref "${refId}" not found or not a component`),
            { code: 'NOT_FOUND' }
          );
        }
        newNode = (compNode as ComponentNode).createInstance();
        // Apply properties to the instance
        const propWarnings = await applyPropsToNode(newNode, props);
        warnings.push(...propWarnings);
      } else {
        newNode = await createNode(nodeType, props);
      }

      (parent as FrameNode).appendChild(newNode);
      createdNodes.push(newNode);

      // Apply layout sizing AFTER appendChild — requires Auto Layout parent
      const sizingWarnings = applyLayoutSizing(newNode, props);
      warnings.push(...sizingWarnings);

      // Handle inline children (used in component instances with overridden children)
      if (props.children && Array.isArray(props.children) && 'appendChild' in newNode) {
        for (const childProps of props.children as Record<string, unknown>[]) {
          const childType = String(childProps.type || 'FRAME').toUpperCase();
          const childNode = await createNode(childType, childProps);
          (newNode as FrameNode).appendChild(childNode);
          createdNodes.push(childNode);
        }
      }

      if (op.binding) bindings.set(op.binding, newNode);

      return { line: op.line, binding: op.binding, nodeId: newNode.id, nodeType: newNode.type, warnings: warnings.length > 0 ? warnings : undefined };
    }

    case 'U': {
      // Update: U(target, {props})
      const node = await resolveTarget(op.target, bindings);
      const props = op.args || {};
      const propWarnings = await applyPropsToNode(node, props);
      warnings.push(...propWarnings);
      // Apply layout sizing — node already has a parent
      const sizingWarnings = applyLayoutSizing(node, props);
      warnings.push(...sizingWarnings);

      return { line: op.line, nodeId: node.id, nodeType: node.type, warnings: warnings.length > 0 ? warnings : undefined };
    }

    case 'R': {
      // Replace: binding=R(target, {props})
      const oldNode = await resolveTarget(op.target, bindings);
      const parent = oldNode.parent;
      let index = 0;
      if (parent && 'children' in parent) {
        index = (parent as ChildrenMixin).children.indexOf(oldNode as SceneNode);
      }

      const props = op.args || {};
      const nodeType = String(props.type || oldNode.type).toUpperCase();

      let newNode: SceneNode;
      if (nodeType === 'REF' && props.ref) {
        const refId = stripQuotes(String(props.ref));
        const compNode = await figma.getNodeByIdAsync(refId);
        if (!compNode || compNode.type !== 'COMPONENT') {
          throw Object.assign(
            new Error(`Component ref "${refId}" not found or not a component`),
            { code: 'NOT_FOUND' }
          );
        }
        newNode = (compNode as ComponentNode).createInstance();
        const propWarnings = await applyPropsToNode(newNode, props);
        warnings.push(...propWarnings);
      } else {
        newNode = await createNode(nodeType, props);
      }

      if (parent && 'insertChild' in parent) {
        (parent as FrameNode).insertChild(index, newNode);
      }
      oldNode.remove();
      createdNodes.push(newNode);

      // Apply layout sizing AFTER insertChild — requires Auto Layout parent
      const sizingWarnings = applyLayoutSizing(newNode, op.args || {});
      warnings.push(...sizingWarnings);

      if (op.binding) bindings.set(op.binding, newNode);

      return { line: op.line, binding: op.binding, nodeId: newNode.id, nodeType: newNode.type, warnings: warnings.length > 0 ? warnings : undefined };
    }

    case 'M': {
      // Move: M(nodeId, parentId, index?)
      // Parse args — M has special format: M(nodeId, parent, index)
      const node = await resolveTarget(op.target, bindings);
      const props = op.args || {};

      // Support both M(nodeId, parentId) and M(nodeId, {parentId, index})
      if (op.secondArg) {
        const newParent = await resolveTarget(op.secondArg, bindings);
        if ('appendChild' in newParent) {
          const idx = op.thirdArg !== undefined ? Number(op.thirdArg) : undefined;
          if (idx !== undefined) {
            (newParent as FrameNode).insertChild(idx, node);
          } else {
            (newParent as FrameNode).appendChild(node);
          }
        }
      } else if (props.parent || props.parentId) {
        const parentRef = String(props.parent || props.parentId);
        const newParent = await resolveTarget(parentRef, bindings);
        if ('appendChild' in newParent) {
          const idx = props.index !== undefined ? Number(props.index) : undefined;
          if (idx !== undefined) {
            (newParent as FrameNode).insertChild(idx, node);
          } else {
            (newParent as FrameNode).appendChild(node);
          }
        }
      }

      // Apply position changes
      if (props.x !== undefined && 'x' in node) (node as any).x = Number(props.x);
      if (props.y !== undefined && 'y' in node) (node as any).y = Number(props.y);

      return { line: op.line, nodeId: node.id, nodeType: node.type };
    }

    case 'D': {
      // Delete: D(nodeId)
      const node = await resolveTarget(op.target, bindings);
      const nodeId = node.id;
      node.remove();
      return { line: op.line, nodeId };
    }

    case 'C': {
      // Copy: binding=C(sourceId, parent, {overrides})
      const node = await resolveTarget(op.target, bindings);
      const clone = node.clone();
      createdNodes.push(clone);

      // If secondArg is specified, append to that parent
      if (op.secondArg) {
        const newParent = await resolveTarget(op.secondArg, bindings);
        if ('appendChild' in newParent) {
          (newParent as FrameNode).appendChild(clone);
        }
      }

      // Apply override props
      if (op.args) {
        const propWarnings = await applyPropsToNode(clone, op.args);
        warnings.push(...propWarnings);
        // Apply layout sizing AFTER appendChild — requires Auto Layout parent
        const sizingWarnings = applyLayoutSizing(clone, op.args);
        warnings.push(...sizingWarnings);
      }

      if (op.binding) bindings.set(op.binding, clone);
      return { line: op.line, binding: op.binding, nodeId: clone.id, nodeType: clone.type, warnings: warnings.length > 0 ? warnings : undefined };
    }

    case 'IMG': {
      // Image: IMG(nodeId, type, prompt) — requires UI bridge for fetching
      const node = await resolveTarget(op.target, bindings);
      if (!op.url) {
        throw Object.assign(new Error('IMG requires a prompt/URL'), { code: 'INVALID_PARAMS' });
      }
      // TODO: Implement image fetching via ui.html bridge
      return {
        line: op.line,
        nodeId: node.id,
        nodeType: node.type,
        error: 'IMG operation requires ui.html bridge (not yet implemented)',
      };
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
    case 'SVG': {
      const svgString = props.svg as string;
      if (!svgString || typeof svgString !== 'string') {
        throw Object.assign(
          new Error('SVG node requires an "svg" property containing a valid SVG string'),
          { code: 'INVALID_PARAMS' }
        );
      }
      node = figma.createNodeFromSvg(svgString);
      break;
    }
    case 'COMPONENT': node = figma.createComponent(); break;
    default: node = figma.createFrame(); break;
  }

  await applyProps(node, props);
  return node;
}

async function applyProps(node: SceneNode, props: Record<string, unknown>): Promise<void> {
  for (const [key, value] of Object.entries(props)) {
    if (key === 'type' || key === 'svg' || key === 'ref' || key === 'children') continue; // Skip, handled during creation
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
