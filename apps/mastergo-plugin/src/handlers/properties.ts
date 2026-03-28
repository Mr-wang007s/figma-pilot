import { registerHandler } from './index.js';
import { traverseTree } from '../utils/traversal.js';
import { rgbToHex, hexToRgb, colorsEqual } from '../utils/color.js';

export function registerPropertiesHandlers(): void {
  registerHandler('SEARCH_ALL_UNIQUE_PROPERTIES', async (params) => {
    const { parentIds, properties } = params as {
      parentIds: string[];
      properties: string[];
    };

    const results: Record<string, Set<string>> = {};
    for (const prop of properties) results[prop] = new Set();

    for (const parentId of parentIds) {
      const node = mg.getNodeById(parentId);
      if (!node) continue;
      traverseTree(node as SceneNode, (child) => {
        collectProperties(child, properties, results);
      }, { maxDepth: 50 });
    }

    // Convert sets to arrays
    const output: Record<string, string[]> = {};
    for (const [key, set] of Object.entries(results)) {
      output[key] = [...set].sort();
    }
    return output;
  });

  registerHandler('REPLACE_ALL_MATCHING_PROPERTIES', async (params) => {
    const { parentIds, properties } = params as {
      parentIds: string[];
      properties: Record<string, Array<{ from: string; to: string }>>;
    };

    let totalReplaced = 0;

    for (const parentId of parentIds) {
      const node = mg.getNodeById(parentId);
      if (!node) continue;
      traverseTree(node as SceneNode, (child) => {
        totalReplaced += replaceProperties(child, properties);
      }, { maxDepth: 50 });
    }

    return { replaced: totalReplaced };
  });
}

function collectProperties(node: SceneNode, properties: string[], results: Record<string, Set<string>>): void {
  for (const prop of properties) {
    switch (prop) {
      case 'fillColor':
        if ('fills' in node) {
          const fills = (node as GeometryMixin).fills;
          for (const fill of fills) {
            if (fill.type === 'SOLID' && fill.color) {
              results[prop].add(rgbToHex(fill.color.r, fill.color.g, fill.color.b));
            }
          }
        }
        break;
      case 'textColor':
        if (node.type === 'TEXT') {
          const fills = (node as TextNode).fills;
          for (const fill of fills) {
            if (fill.type === 'SOLID' && fill.color) {
              results[prop].add(rgbToHex(fill.color.r, fill.color.g, fill.color.b));
            }
          }
        }
        break;
      case 'strokeColor':
        if ('strokes' in node) {
          for (const stroke of (node as GeometryMixin).strokes) {
            if (stroke.type === 'SOLID' && stroke.color) {
              results[prop].add(rgbToHex(stroke.color.r, stroke.color.g, stroke.color.b));
            }
          }
        }
        break;
      case 'fontSize':
        if (node.type === 'TEXT') {
          const firstStyle = (node as TextNode).textStyles[0];
          if (firstStyle) results[prop].add(String(firstStyle.textStyle.fontSize));
        }
        break;
      case 'fontFamily':
        if (node.type === 'TEXT') {
          const fnStyle = (node as TextNode).textStyles[0];
          if (fnStyle) results[prop].add(fnStyle.textStyle.fontName.family);
        }
        break;
      case 'fontWeight':
        if (node.type === 'TEXT') {
          const fwStyle = (node as TextNode).textStyles[0];
          if (fwStyle) results[prop].add(fwStyle.textStyle.fontName.style);
        }
        break;
      case 'cornerRadius':
        if ('cornerRadius' in node) {
          const cr = (node as RectangleNode).cornerRadius;
          if (cr !== mg.mixed) results[prop].add(String(cr as number));
        }
        break;
      case 'strokeThickness':
        if ('strokeWeight' in node) {
          const sw = (node as GeometryMixin).strokeWeight;
          results[prop].add(String(sw));
        }
        break;
      case 'gap':
        if ('itemSpacing' in node) results[prop].add(String((node as FrameNode).itemSpacing));
        break;
      case 'padding':
        if ('paddingLeft' in node) {
          const f = node as FrameNode;
          results[prop].add(`${f.paddingTop},${f.paddingRight},${f.paddingBottom},${f.paddingLeft}`);
        }
        break;
    }
  }
}

function replaceProperties(node: SceneNode, properties: Record<string, Array<{ from: string; to: string }>>): number {
  let count = 0;
  for (const [prop, replacements] of Object.entries(properties)) {
    for (const { from, to } of replacements) {
      switch (prop) {
        case 'fillColor':
          if ('fills' in node) {
            const fills = (node as GeometryMixin).fills;
            if (Array.isArray(fills)) {
              const fromRgb = hexToRgb(from);
              const newFills = fills.map((fill) => {
                if (fill.type === 'SOLID' && fill.color && colorsEqual(fill.color, fromRgb)) {
                  count++;
                  return { ...fill, color: hexToRgb(to) };
                }
                return fill;
              });
              (node as GeometryMixin).fills = newFills;
            }
          }
          break;
        case 'fontFamily':
          if (node.type === 'TEXT') {
            const fnSeg = (node as TextNode).textStyles[0];
            if (fnSeg && fnSeg.textStyle.fontName.family === from) {
              try {
                const textNode = node as TextNode;
                textNode.setRangeFontName(0, textNode.characters.length, { family: to, style: fnSeg.textStyle.fontName.style });
                count++;
              } catch (_e) { /* font not loaded */ }
            }
          }
          break;
        case 'fontSize':
          if (node.type === 'TEXT') {
            const fsSeg = (node as TextNode).textStyles[0];
            if (fsSeg && String(fsSeg.textStyle.fontSize) === from) {
              const textNode = node as TextNode;
              textNode.setRangeFontSize(0, textNode.characters.length, Number(to));
              count++;
            }
          }
          break;
        case 'cornerRadius':
          if ('cornerRadius' in node) {
            const cr = (node as RectangleNode).cornerRadius;
            if (cr !== mg.mixed && String(cr as number) === from) {
              (node as RectangleNode).cornerRadius = Number(to);
              count++;
            }
          }
          break;
      }
    }
  }
  return count;
}
