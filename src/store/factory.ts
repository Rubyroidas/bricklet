import { DEFAULT_CORNER, DEFAULT_SIZES, DEFAULT_STYLE } from '../constants';
import type { ArrowElement, FreehandElement, SolidElement, SolidType, Style, TextElement, Vec2 } from '../types';
import { newId } from './ops';

const base = (style: Style) => ({
  id: newId(),
  elevation: 0,
  rotation: 0,
  groupIds: [] as string[],
  locked: false,
  style: { ...style },
});

export function createSolid(
  type: SolidType,
  props: Partial<Omit<SolidElement, 'type'>> & { x: number; z: number },
  style: Style = DEFAULT_STYLE,
): SolidElement {
  const [w, d, h] = DEFAULT_SIZES[type];
  return {
    ...base(style),
    type,
    w,
    d,
    h,
    cornerRadius: DEFAULT_CORNER[type],
    label: '',
    ...props,
  };
}

export function createArrow(
  props: Partial<Omit<ArrowElement, 'type'>> & { x: number; z: number; points: Vec2[] },
  style: Style = DEFAULT_STYLE,
): ArrowElement {
  return {
    ...base(style),
    type: 'arrow',
    startBinding: null,
    endBinding: null,
    startHead: 'none',
    endHead: 'arrow',
    dashed: false,
    animated: false,
    ...props,
  };
}

export function createText(
  props: Partial<Omit<TextElement, 'type'>> & { x: number; z: number },
  style: Style = DEFAULT_STYLE,
): TextElement {
  return {
    ...base(style),
    type: 'text',
    text: 'Label',
    pill: true,
    ...props,
  };
}

export function createFreehand(
  props: Partial<Omit<FreehandElement, 'type'>> & { x: number; z: number; points: Vec2[] },
  style: Style = DEFAULT_STYLE,
): FreehandElement {
  return {
    ...base(style),
    type: 'freehand',
    ...props,
  };
}
