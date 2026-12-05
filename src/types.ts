export type Vec2 = { x: number; z: number };

export type SolidType = 'box' | 'cylinder' | 'pyramid' | 'sphere' | 'platform';
export type ElementType = SolidType | 'arrow' | 'text' | 'freehand';

export type Tool = 'select' | 'hand' | ElementType;

export type ArrowHead = 'none' | 'arrow' | 'dot';

export interface Style {
  fill: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  fontSize: number;
}

interface BaseElement {
  id: string;
  type: ElementType;
  /** World position on the ground plane (centre for solids/text, origin for polylines). */
  x: number;
  z: number;
  /** Base height above the ground. */
  elevation: number;
  /** Yaw in radians around the vertical axis. */
  rotation: number;
  groupIds: string[];
  locked: boolean;
  style: Style;
}

export interface SolidElement extends BaseElement {
  type: SolidType;
  /** Footprint size along local X / Z and height along Y. */
  w: number;
  d: number;
  h: number;
  cornerRadius: number;
  label: string;
}

export interface Binding {
  elementId: string;
}

export interface ArrowElement extends BaseElement {
  type: 'arrow';
  /** Points relative to (x, z). */
  points: Vec2[];
  startBinding: Binding | null;
  endBinding: Binding | null;
  startHead: ArrowHead;
  endHead: ArrowHead;
  dashed: boolean;
  animated: boolean;
}

export interface TextElement extends BaseElement {
  type: 'text';
  text: string;
  pill: boolean;
}

export interface FreehandElement extends BaseElement {
  type: 'freehand';
  /** Points relative to (x, z). */
  points: Vec2[];
}

export type El = SolidElement | ArrowElement | TextElement | FreehandElement;

export type Theme = 'light' | 'dark';

export interface Settings {
  theme: Theme;
  showGrid: boolean;
  snap: boolean;
  /** Camera elevation angle in degrees above the ground plane. */
  tilt: number;
  autoStack: boolean;
  animateArrows: boolean;
}

export interface CameraState {
  target: Vec2;
  /** Pixels per world unit. */
  zoom: number;
  /** Number of 90° steps the view is rotated by (can be any integer). */
  rotationStep: number;
}

export interface SceneData {
  elements: Record<string, El>;
  order: string[];
}

export const isSolid = (el: El | undefined | null): el is SolidElement =>
  !!el &&
  (el.type === 'box' ||
    el.type === 'cylinder' ||
    el.type === 'pyramid' ||
    el.type === 'sphere' ||
    el.type === 'platform');

export const isSolidType = (t: string): t is SolidType =>
  t === 'box' || t === 'cylinder' || t === 'pyramid' || t === 'sphere' || t === 'platform';
