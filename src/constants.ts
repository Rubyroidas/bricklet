import type { CameraState, Settings, SolidType, Style, Theme, Tool } from './types';

export const STORAGE_KEY = 'blockie:v1';
export const STORAGE_VERSION = 1;

export const ISO_TILT = (Math.atan(1 / Math.SQRT2) * 180) / Math.PI; // 35.264°

export const FILLS = [
  '#fdf6ec', // cream
  '#a9c5e8', // blue
  '#cbbae6', // purple
  '#9fd28f', // green
  '#f3b47f', // orange
  '#f4b6b0', // pink
  '#f2dc8c', // yellow
  '#9fd8cf', // teal
  '#d9d2c5', // stone
  '#5b5750', // graphite
];

export const STROKES = ['#1d1b18', '#6f6961', '#2f86ce', '#7c63d0', '#3fa456', '#e8834d', '#8f2a22', '#2a9d8f'];

export const PACKET_COLORS = ['#e8834d', '#3fa456', '#7c63d0', '#2f86ce'];

export interface ThemeColors {
  background: string;
  grid: string;
  gridSection: string;
  selection: string;
  selectionFill: string;
  handleFill: string;
  handleStroke: string;
  shadow: string;
  ui: string;
  uiText: string;
  uiBorder: string;
}

export const THEMES: Record<Theme, ThemeColors> = {
  light: {
    background: '#f4ebe0',
    grid: '#d9cfc0',
    gridSection: '#cdbfac',
    selection: '#3fa456',
    selectionFill: '#9fd28f',
    handleFill: '#ffffff',
    handleStroke: '#1d1b18',
    shadow: '#6b5236',
    ui: '#fbf6ef',
    uiText: '#1d1b18',
    uiBorder: '#1d1b18',
  },
  dark: {
    background: '#1f1d1a',
    grid: '#34312c',
    gridSection: '#3d3933',
    selection: '#6cc777',
    selectionFill: '#3f6e3a',
    handleFill: '#2a2723',
    handleStroke: '#f4ebe0',
    shadow: '#000000',
    ui: '#2a2723',
    uiText: '#f4ebe0',
    uiBorder: '#4a453e',
  },
};

export const DEFAULT_STYLE: Style = {
  fill: '#a9c5e8',
  stroke: '#1d1b18',
  strokeWidth: 2,
  opacity: 1,
  fontSize: 0.32,
};

export const DEFAULT_SETTINGS: Settings = {
  theme: 'light',
  showGrid: true,
  snap: true,
  tilt: ISO_TILT,
  autoStack: true,
  animateArrows: true,
};

export const DEFAULT_CAMERA: CameraState = {
  target: { x: 0, z: 0 },
  zoom: 60,
  rotationStep: 0,
};

export const MIN_ZOOM = 8;
export const MAX_ZOOM = 400;

export const GRID_STEP = 0.5;

/** Default dimensions [w, d, h] used when a solid is created with a single click. */
export const DEFAULT_SIZES: Record<SolidType, [number, number, number]> = {
  box: [2, 2, 1],
  cylinder: [2, 2, 1.5],
  pyramid: [2, 2, 1.5],
  sphere: [1.5, 1.5, 1.5],
  platform: [4, 3, 0.25],
};

export const DEFAULT_CORNER: Record<SolidType, number> = {
  box: 0.2,
  cylinder: 0,
  pyramid: 0,
  sphere: 0,
  platform: 0.3,
};

/** Gap between a bound arrow end and the block it is attached to. */
export const BINDING_GAP = 0.15;

export interface ToolDef {
  tool: Tool;
  label: string;
  key: string;
  num?: string;
}

export const TOOLS: ToolDef[] = [
  { tool: 'select', label: 'Select', key: 'v', num: '1' },
  { tool: 'hand', label: 'Hand (pan)', key: 'h' },
  { tool: 'box', label: 'Box', key: 'r', num: '2' },
  { tool: 'cylinder', label: 'Cylinder', key: 'o', num: '3' },
  { tool: 'pyramid', label: 'Pyramid', key: 'g', num: '4' },
  { tool: 'sphere', label: 'Sphere', key: 's', num: '5' },
  { tool: 'platform', label: 'Platform', key: 'p', num: '6' },
  { tool: 'arrow', label: 'Arrow', key: 'a', num: '7' },
  { tool: 'text', label: 'Text', key: 't', num: '8' },
  { tool: 'freehand', label: 'Draw', key: 'd', num: '9' },
];

export const SHORTCUTS: [string, string][] = [
  ['Tools', 'V H R O G S P A T D  or  1–9'],
  ['Keep tool active', 'L (or the lock button)'],
  ['Rotate view', 'Q / E'],
  ['Pan', 'Scroll, Space+drag, middle mouse, or the hand tool'],
  ['Zoom', 'Ctrl+scroll or pinch'],
  ['Zoom to fit / reset zoom', 'Shift+1 / Ctrl+0'],
  ['Undo / redo', 'Ctrl+Z / Ctrl+Shift+Z or Ctrl+Y'],
  ['Copy / cut / paste', 'Ctrl+C / Ctrl+X / Ctrl+V'],
  ['Duplicate', 'Ctrl+D or Alt+drag'],
  ['Delete', 'Delete / Backspace'],
  ['Select all', 'Ctrl+A'],
  ['Group / ungroup', 'Ctrl+G / Ctrl+Shift+G'],
  ['Nudge', 'Arrow keys (Shift for fine steps)'],
  ['Raise / lower', 'PageUp / PageDown'],
  ['Edit label', 'Double-click or Enter'],
  ['Skip snapping', 'Hold Ctrl while dragging'],
  ['Deselect / select tool', 'Esc'],
  ['Help', '?'],
];

/** In dark mode the default ink is drawn light so lines stay visible on the dark ground. */
export const resolveInk = (color: string, theme: Theme) =>
  theme === 'dark' && color.toLowerCase() === '#1d1b18' ? '#ece4d8' : color;
