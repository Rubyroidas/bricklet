import { resolveArrow, type ResolvedPoint } from '../geometry/bindings';
import { awayForStep } from '../geometry/camera';
import { add, rotate } from '../geometry/math';
import { isSolid, type El, type Tool } from '../types';

export type HandleKind = 'resize' | 'height' | 'rotate' | 'point' | 'midpoint';

export interface Handle {
  key: string;
  kind: HandleKind;
  elementId: string;
  pos: ResolvedPoint;
  /** Resize direction in the element's local frame (-1, 0 or 1). */
  sx?: number;
  sz?: number;
  /** Point index for arrow handles (for midpoints: the segment's start index). */
  index?: number;
}

export const ROTATE_HANDLE_OFFSET = 0.8;
export const HEIGHT_HANDLE_OFFSET = 1;

interface HandleState {
  camera?: { rotationStep: number };
  tool: Tool;
  selectedIds: string[];
  elements: Record<string, El>;
  editingId: string | null;
}

export function computeHandles(s: HandleState): Handle[] {
  if (s.tool !== 'select' || s.selectedIds.length !== 1 || s.editingId) return [];
  const el = s.elements[s.selectedIds[0]];
  if (!el || el.locked) return [];
  const out: Handle[] = [];

  if (isSolid(el)) {
    const c = { x: el.x, z: el.z };
    for (const sx of [-1, 0, 1]) {
      for (const sz of [-1, 0, 1]) {
        if (sx === 0 && sz === 0) continue;
        const p = add(c, rotate({ x: (sx * el.w) / 2, z: (sz * el.d) / 2 }, el.rotation));
        out.push({ key: `r${sx}${sz}`, kind: 'resize', elementId: el.id, pos: { x: p.x, y: el.elevation + el.h, z: p.z }, sx, sz });
      }
    }
    out.push({
      key: 'h',
      kind: 'height',
      elementId: el.id,
      pos: { x: el.x, y: el.elevation + el.h + HEIGHT_HANDLE_OFFSET, z: el.z },
    });
    const rp = add(c, rotate({ x: 0, z: -(el.d / 2 + ROTATE_HANDLE_OFFSET) }, el.rotation));
    out.push({ key: 'rot', kind: 'rotate', elementId: el.id, pos: { x: rp.x, y: el.elevation + el.h, z: rp.z } });
    return out;
  }

  if (el.type === 'arrow') {
    const pts = resolveArrow(el, s.elements, s.camera ? awayForStep(s.camera.rotationStep) : null);
    pts.forEach((p, i) => out.push({ key: `p${i}`, kind: 'point', elementId: el.id, pos: p, index: i }));
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      out.push({
        key: `m${i}`,
        kind: 'midpoint',
        elementId: el.id,
        pos: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 },
        index: i,
      });
    }
  }
  return out;
}
