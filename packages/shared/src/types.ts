export const CommandType = {
  BATCH_DESIGN: 'BATCH_DESIGN',
  BATCH_GET: 'BATCH_GET',
  GET_SCREENSHOT: 'GET_SCREENSHOT',
  SNAPSHOT_LAYOUT: 'SNAPSHOT_LAYOUT',
  GET_EDITOR_STATE: 'GET_EDITOR_STATE',
  GET_VARIABLES: 'GET_VARIABLES',
  SET_VARIABLES: 'SET_VARIABLES',
  GET_LOCAL_STYLES: 'GET_LOCAL_STYLES',
  GET_LOCAL_COMPONENTS: 'GET_LOCAL_COMPONENTS',
  FIND_EMPTY_SPACE_ON_CANVAS: 'FIND_EMPTY_SPACE_ON_CANVAS',
  SEARCH_ALL_UNIQUE_PROPERTIES: 'SEARCH_ALL_UNIQUE_PROPERTIES',
  REPLACE_ALL_MATCHING_PROPERTIES: 'REPLACE_ALL_MATCHING_PROPERTIES',
  EXPORT_NODES: 'EXPORT_NODES',
  SET_VIEWPORT: 'SET_VIEWPORT',
} as const;
export type CommandType = typeof CommandType[keyof typeof CommandType];

export const FigmaNodeType = {
  DOCUMENT: 'DOCUMENT',
  PAGE: 'PAGE',
  FRAME: 'FRAME',
  GROUP: 'GROUP',
  SECTION: 'SECTION',
  RECTANGLE: 'RECTANGLE',
  ELLIPSE: 'ELLIPSE',
  POLYGON: 'POLYGON',
  STAR: 'STAR',
  VECTOR: 'VECTOR',
  LINE: 'LINE',
  TEXT: 'TEXT',
  COMPONENT: 'COMPONENT',
  COMPONENT_SET: 'COMPONENT_SET',
  INSTANCE: 'INSTANCE',
  BOOLEAN_OPERATION: 'BOOLEAN_OPERATION',
  SLICE: 'SLICE',
  CONNECTOR: 'CONNECTOR',
  STICKY: 'STICKY',
  SHAPE_WITH_TEXT: 'SHAPE_WITH_TEXT',
  WIDGET: 'WIDGET',
  STAMP: 'STAMP',
  HIGHLIGHT: 'HIGHLIGHT',
  WASHI_TAPE: 'WASHI_TAPE',
  TABLE: 'TABLE',
  TABLE_CELL: 'TABLE_CELL',
} as const;
export type FigmaNodeType = typeof FigmaNodeType[keyof typeof FigmaNodeType];

export type ClientRole = 'server' | 'plugin';

export type ChannelAction = 'join' | 'leave' | 'list';

export interface SerializedNode {
  id: string;
  name: string;
  type: string;
  visible: boolean;
  locked: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  opacity?: number;
  fills?: SerializedPaint[];
  strokes?: SerializedPaint[];
  strokeWeight?: number;
  cornerRadius?: number;
  effects?: SerializedEffect[];
  constraints?: { horizontal: string; vertical: string };
  layoutMode?: string;
  primaryAxisSizingMode?: string;
  counterAxisSizingMode?: string;
  primaryAxisAlignItems?: string;
  counterAxisAlignItems?: string;
  paddingLeft?: number;
  paddingRight?: number;
  paddingTop?: number;
  paddingBottom?: number;
  itemSpacing?: number;
  // Text-specific
  characters?: string;
  fontSize?: number;
  fontName?: { family: string; style: string };
  textAlignHorizontal?: string;
  textAlignVertical?: string;
  lineHeight?: unknown;
  letterSpacing?: unknown;
  // Component-specific
  componentPropertyDefinitions?: Record<string, unknown>;
  // Children (depth-controlled)
  children?: SerializedNode[];
  childCount?: number;
}

export interface SerializedPaint {
  type: string;
  visible?: boolean;
  opacity?: number;
  color?: { r: number; g: number; b: number };
  gradientStops?: Array<{ position: number; color: { r: number; g: number; b: number; a: number } }>;
  scaleMode?: string;
  imageRef?: string;
}

export interface SerializedEffect {
  type: string;
  visible?: boolean;
  radius?: number;
  offset?: { x: number; y: number };
  color?: { r: number; g: number; b: number; a: number };
  spread?: number;
}

export interface SearchPattern {
  type?: string;
  name?: string;
  visible?: boolean;
  locked?: boolean;
}

export interface PropertyReplacement {
  from: string;
  to: string;
}

export type ReplaceableProperty =
  | 'fillColor'
  | 'textColor'
  | 'strokeColor'
  | 'strokeThickness'
  | 'cornerRadius'
  | 'padding'
  | 'gap'
  | 'fontSize'
  | 'fontFamily'
  | 'fontWeight';

export interface LayoutProblem {
  nodeId: string;
  nodeName: string;
  type: 'overlap' | 'clipping' | 'misalignment' | 'overflow';
  details: string;
  relatedNodeId?: string;
}

export type ExportFormat = 'PNG' | 'SVG' | 'PDF' | 'JPEG' | 'WEBP';

export interface ViewportBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  zoom: number;
}
