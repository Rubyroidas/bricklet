import { isSolid, type El } from '../types';
import { resolveArrow, type ResolvedPoint } from './bindings';
import { add, rotate } from './math';

/** Points that outline an element in 3D; used for marquee hit tests and zoom-to-fit. */
export function elementSamplePoints(el: El, elements: Record<string, El>): ResolvedPoint[] {
  if (isSolid(el)) {
    const out: ResolvedPoint[] = [];
    const hw = el.w / 2;
    const hd = el.d / 2;
    const corners =
      el.type === 'cylinder' || el.type === 'sphere'
        ? Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return { x: Math.cos(a) * hw, z: Math.sin(a) * hd };
          })
        : [
            { x: -hw, z: -hd },
            { x: hw, z: -hd },
            { x: hw, z: hd },
            { x: -hw, z: hd },
          ];
    for (const c of corners) {
      const p = add({ x: el.x, z: el.z }, rotate(c, el.rotation));
      out.push({ x: p.x, y: el.elevation, z: p.z });
      out.push({ x: p.x, y: el.elevation + el.h, z: p.z });
    }
    return out;
  }
  if (el.type === 'arrow') return resolveArrow(el, elements);
  if (el.type === 'freehand') return el.points.map((p) => ({ x: p.x + el.x, y: el.elevation, z: p.z + el.z }));
  // text: approximate the pill's extent around its anchor.
  const half = Math.max(0.4, el.text.length * el.style.fontSize * 0.32);
  return [
    { x: el.x - half, y: el.elevation, z: el.z },
    { x: el.x + half, y: el.elevation, z: el.z },
    { x: el.x, y: el.elevation, z: el.z - half },
    { x: el.x, y: el.elevation, z: el.z + half },
  ];
}

export interface Box3Like {
  min: ResolvedPoint;
  max: ResolvedPoint;
}

export function boundsOf(els: El[], elements: Record<string, El>): Box3Like | null {
  let min: ResolvedPoint | null = null;
  let max: ResolvedPoint | null = null;
  for (const el of els) {
    for (const p of elementSamplePoints(el, elements)) {
      if (!min || !max) {
        min = { ...p };
        max = { ...p };
        continue;
      }
      min.x = Math.min(min.x, p.x);
      min.y = Math.min(min.y, p.y);
      min.z = Math.min(min.z, p.z);
      max.x = Math.max(max.x, p.x);
      max.y = Math.max(max.y, p.y);
      max.z = Math.max(max.z, p.z);
    }
  }
  return min && max ? { min, max } : null;
}

/** Whether a set of screen points lies fully inside the screen rectangle. */
export function pointsInsideRect(
  pts: { x: number; y: number }[],
  rect: { x0: number; y0: number; x1: number; y1: number },
): boolean {
  if (pts.length === 0) return false;
  const lx = Math.min(rect.x0, rect.x1);
  const hx = Math.max(rect.x0, rect.x1);
  const ly = Math.min(rect.y0, rect.y1);
  const hy = Math.max(rect.y0, rect.y1);
  return pts.every((p) => p.x >= lx && p.x <= hx && p.y >= ly && p.y <= hy);
}
