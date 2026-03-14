import { registerHandler } from './index.js';

export function registerStylesHandlers(): void {
  registerHandler('GET_LOCAL_STYLES', async () => {
    const paintStyles = figma.getLocalPaintStyles().map((s) => ({
      id: s.id, name: s.name, description: s.description, type: 'PAINT',
      paints: JSON.parse(JSON.stringify(s.paints)),
    }));
    const textStyles = figma.getLocalTextStyles().map((s) => ({
      id: s.id, name: s.name, description: s.description, type: 'TEXT',
      fontName: s.fontName, fontSize: s.fontSize, lineHeight: s.lineHeight,
      letterSpacing: s.letterSpacing, textCase: s.textCase, textDecoration: s.textDecoration,
    }));
    const effectStyles = figma.getLocalEffectStyles().map((s) => ({
      id: s.id, name: s.name, description: s.description, type: 'EFFECT',
      effects: JSON.parse(JSON.stringify(s.effects)),
    }));
    const gridStyles = figma.getLocalGridStyles().map((s) => ({
      id: s.id, name: s.name, description: s.description, type: 'GRID',
      layoutGrids: JSON.parse(JSON.stringify(s.layoutGrids)),
    }));

    return { paintStyles, textStyles, effectStyles, gridStyles };
  });

  registerHandler('GET_LOCAL_COMPONENTS', async () => {
    const components: Array<Record<string, unknown>> = [];
    const processNode = (node: SceneNode) => {
      if (node.type === 'COMPONENT' || node.type === 'COMPONENT_SET') {
        const comp: Record<string, unknown> = {
          id: node.id, name: node.name, type: node.type, description: node.description,
        };
        try { comp.componentPropertyDefinitions = (node as ComponentNode).componentPropertyDefinitions; } catch (_e) {}
        if (node.type === 'COMPONENT_SET') {
          comp.variantGroupProperties = (node as ComponentSetNode).variantGroupProperties;
          comp.children = (node as ComponentSetNode).children.map((c) => ({
            id: c.id, name: c.name, type: c.type,
          }));
        }
        components.push(comp);
      }
      if ('children' in node) {
        for (const child of (node as ChildrenMixin).children) {
          processNode(child as SceneNode);
        }
      }
    };
    for (const child of figma.currentPage.children) { processNode(child); }
    return { components };
  });
}
