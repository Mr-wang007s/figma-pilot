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
      const node = await figma.getNodeByIdAsync(parentId);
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
      const node = await figma.getNodeByIdAsync(parentId);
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
          if (fills !== figma.mixed && Array.isArray(fills)) {
            for (const fill of fills) {
              if (fill.type === 'SOLID' && fill.color) {
                results[prop].add(rgbToHex(fill.color.r, fill.color.g, fill.color.b));
              }
            }
          }
        }
        break;
      case 'textColor':
        if (node.type === 'TEXT') {
          const fills = (node as TextNode).fills;
          if (fills !== figma.mixed && Array.isArray(fills)) {
            for (const fill of fills) {
              if (fill.type === 'SOLID' && fill.color) {
                results[prop].add(rgbToHex(fill.color.r, fill.color.g, fill.color.b));
              }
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
          const fs = (node as TextNode).fontSize;
          if (fs !== figma.mixed) results[prop].add(String(fs));
        }
        break;
      case 'fontFamily':
        if (node.type === 'TEXT') {
          const fn = (node as TextNode).fontName;
          if (fn !== figma.mixed) results[prop].add(fn.family);
        }
        break;
      case 'fontWeight':
        if (node.type === 'TEXT') {
          const fn = (node as TextNode).fontName;
          if (fn !== figma.mixed) results[prop].add(fn.style);
        }
        break;
      case 'cornerRadius':
        if ('cornerRadius' in node) {
          const cr = (node as RectangleNode).cornerRadius;
          if (cr !== figma.mixed) results[prop].add(String(cr));
        }
        break;
      case 'strokeThickness':
        if ('strokeWeight' in node) {
          const sw = (node as GeometryMixin).strokeWeight;
          if (sw !== figma.mixed) results[prop].add(String(sw));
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
            if (fills !== figma.mixed && Array.isArray(fills)) {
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
            const fn = (node as TextNode).fontName;
            if (fn !== figma.mixed && fn.family === from) {
              // Note: font loading should be done — this is a sync check
              try {
                (node as TextNode).fontName = { family: to, style: fn.style };
                count++;
              } catch (_e) { /* font not loaded */ }
            }
          }
          break;
        case 'fontSize':
          if (node.type === 'TEXT') {
            const fs = (node as TextNode).fontSize;
            if (fs !== figma.mixed && String(fs) === from) {
              (node as TextNode).fontSize = Number(to);
              count++;
            }
          }
          break;
        case 'cornerRadius':
          if ('cornerRadius' in node) {
            const cr = (node as RectangleNode).cornerRadius;
            if (cr !== figma.mixed && String(cr) === from) {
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
