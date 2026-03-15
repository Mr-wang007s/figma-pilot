const DEFAULT_DEPTH = 1;
const MAX_DEPTH = 10;

interface SerializeOptions {
  depth?: number;
  currentDepth?: number;
}

export function serializeNode(node: SceneNode, options: SerializeOptions = {}): Record<string, unknown> {
  const { depth = DEFAULT_DEPTH, currentDepth = 0 } = options;

  const result: Record<string, unknown> = {
    id: node.id,
    name: node.name,
    type: node.type,
    visible: node.visible,
    locked: node.locked,
  };

  // Position and size
  if ('x' in node) result.x = (node as LayoutMixin).x;
  if ('y' in node) result.y = (node as LayoutMixin).y;
  if ('width' in node) result.width = (node as LayoutMixin).width;
  if ('height' in node) result.height = (node as LayoutMixin).height;
  if ('rotation' in node) result.rotation = (node as LayoutMixin).rotation;

  // Visual properties
  if ('opacity' in node) result.opacity = (node as BlendMixin).opacity;
  if ('fills' in node) {
    try {
      const fills = (node as GeometryMixin).fills;
      if (fills !== figma.mixed) result.fills = JSON.parse(JSON.stringify(fills));
    } catch {}
  }
  if ('strokes' in node) {
    try {
      result.strokes = JSON.parse(JSON.stringify((node as GeometryMixin).strokes));
    } catch {}
  }
  if ('strokeWeight' in node) {
    const sw = (node as GeometryMixin).strokeWeight;
    if (sw !== figma.mixed) result.strokeWeight = sw;
  }
  if ('cornerRadius' in node) {
    const cr = (node as CornerMixin).cornerRadius;
    if (cr !== figma.mixed) result.cornerRadius = cr;
  }
  if ('effects' in node) {
    try {
      result.effects = JSON.parse(JSON.stringify((node as BlendMixin).effects));
    } catch (_e) {}
  }

  // Layout properties
  if ('layoutMode' in node) {
    const frame = node as FrameNode;
    result.layoutMode = frame.layoutMode;
    if (frame.layoutMode !== 'NONE') {
      result.primaryAxisSizingMode = frame.primaryAxisSizingMode;
      result.counterAxisSizingMode = frame.counterAxisSizingMode;
      result.primaryAxisAlignItems = frame.primaryAxisAlignItems;
      result.counterAxisAlignItems = frame.counterAxisAlignItems;
      result.paddingLeft = frame.paddingLeft;
      result.paddingRight = frame.paddingRight;
      result.paddingTop = frame.paddingTop;
      result.paddingBottom = frame.paddingBottom;
      result.itemSpacing = frame.itemSpacing;
    }
  }

  // Constraints
  if ('constraints' in node) {
    result.constraints = (node as ConstraintMixin).constraints;
  }

  // Text properties
  if (node.type === 'TEXT') {
    const textNode = node as TextNode;
    result.characters = textNode.characters;
    const fs = textNode.fontSize;
    if (fs !== figma.mixed) result.fontSize = fs;
    const fn = textNode.fontName;
    if (fn !== figma.mixed) result.fontName = fn;
    result.textAlignHorizontal = textNode.textAlignHorizontal;
    result.textAlignVertical = textNode.textAlignVertical;
  }

  // Component properties
  if (node.type === 'COMPONENT' || node.type === 'COMPONENT_SET') {
    try {
      result.componentPropertyDefinitions = (node as ComponentNode).componentPropertyDefinitions;
    } catch {}
  }
  if (node.type === 'INSTANCE') {
    result.mainComponentId = (node as InstanceNode).mainComponent?.id;
  }

  // Children
  if ('children' in node) {
    const children = (node as ChildrenMixin).children;
    result.childCount = children.length;
    if (currentDepth < depth) {
      result.children = children.map((child) =>
        serializeNode(child as SceneNode, { depth, currentDepth: currentDepth + 1 })
      );
    } else if (children.length > 0) {
      // Stub children: just id, name, type
      result.children = children.map((child) => ({
        id: child.id,
        name: child.name,
        type: child.type,
      }));
    }
  }

  return result;
}
