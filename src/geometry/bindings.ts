import { BINDING_GAP } from '../constants';
import { isSolid, type ArrowElement, type El, type SolidElement, type Vec2 } from '../types';
import { add, dist, len, normalize, rotate, scale, sub } from './math';

export type FootprintKind = 'rect' | 'ellipse';

export const footprintKind = (el: SolidElement): FootprintKind =>
  el.type === 'cylinder' || el.type === 'sphere' ? 'ellipse' : 'rect';

/** Whether a ground point lies inside the element's footprint (optionally grown by `pad`). */
export function footprintContains(el: SolidElement, p: Vec2, pad = 0): boolean {
  const local = rotate(sub(p, el), -el.rotation);
  const a = el.w / 2 + pad;
  const b = el.d / 2 + pad;
  if (a <= 0 || b <= 0) return false;
  if (footprintKind(el) === 'rect') return Math.abs(local.x) <= a && Math.abs(local.z) <= b;
  return (local.x / a) ** 2 + (local.z / b) ** 2 <= 1;
}

/**
 * Point where a ray from the element's centre towards `toward` leaves its footprint,
 * pushed outward by `gap`.
 */
export function footprintExit(el: SolidElement, toward: Vec2, gap = BINDING_GAP): Vec2 {
  const center = { x: el.x, z: el.z };
  const dirWorld = sub(toward, center);
  if (len(dirWorld) < 1e-9) return center;
  const u = normalize(rotate(dirWorld, -el.rotation));
  const a = el.w / 2;
  const b = el.d / 2;
  let t: number;
  if (footprintKind(el) === 'rect') {
    const tx = Math.abs(u.x) < 1e-9 ? Infinity : a / Math.abs(u.x);
    const tz = Math.abs(u.z) < 1e-9 ? Infinity : b / Math.abs(u.z);
    t = Math.min(tx, tz);
  } else {
    t = 1 / Math.sqrt((u.x / a) ** 2 + (u.z / b) ** 2);
  }
  const localExit = scale(u, t + gap);
  return add(center, rotate(localExit, el.rotation));
}

/**
 * Height at which an arrow attaches to a solid. Ends that arrive from the far side of a block (as
 * seen from the camera) attach at its top rim, otherwise the block itself would hide them.
 * `dir` points from the block's centre towards the arrow; `away` is the horizontal view direction.
 */
export function attachHeight(el: SolidElement, dir?: Vec2, away?: Vec2 | null): number {
  const low = el.elevation + Math.min(el.h / 2, 0.5);
  if (!dir || !away || el.type === 'sphere' || el.type === 'pyramid') return low;
  const n = normalize(dir);
  const back = n.x * away.x + n.z * away.z; // > 0 when the end is on the far side
  const t = Math.min(1, Math.max(0, (back - 0.15) / 0.45));
  const k = t * t * (3 - 2 * t);
  return low + (el.elevation + el.h - low) * k;
}

export interface ResolvedPoint {
  x: number;
  y: number;
  z: number;
}

const getBound = (elements: Record<string, El>, id: string | undefined): SolidElement | null => {
  if (!id) return null;
  const el = elements[id];
  return isSolid(el) ? el : null;
};

/** Absolute ground positions of the arrow's stored points. */
export const absolutePoints = (arrow: { x: number; z: number; points: Vec2[] }): Vec2[] =>
  arrow.points.map((p) => ({ x: p.x + arrow.x, z: p.z + arrow.z }));

/**
 * Resolve an arrow's final 3D polyline: bound ends are snapped to the edge of their blocks,
 * so arrows follow blocks when those move.
 */
export function resolveArrow(
  arrow: ArrowElement,
  elements: Record<string, El>,
  away: Vec2 | null = null,
): ResolvedPoint[] {
  const pts = absolutePoints(arrow);
  if (pts.length < 2) return pts.map((p) => ({ x: p.x, y: arrow.elevation, z: p.z }));
  const startEl = getBound(elements, arrow.startBinding?.elementId);
  const endEl = getBound(elements, arrow.endBinding?.elementId);
  const n = pts.length;

  // Reference points the ends aim at.
  const startRef = n > 2 ? pts[1] : endEl ? { x: endEl.x, z: endEl.z } : pts[n - 1];
  const endRef = n > 2 ? pts[n - 2] : startEl ? { x: startEl.x, z: startEl.z } : pts[0];

  const start = startEl ? footprintExit(startEl, startRef) : pts[0];
  const end = endEl ? footprintExit(endEl, endRef) : pts[n - 1];
  const out: Vec2[] = [start, ...pts.slice(1, n - 1), end];

  const y0 = startEl ? attachHeight(startEl, sub(startRef, startEl), away) : arrow.elevation;
  const y1 = endEl ? attachHeight(endEl, sub(endRef, endEl), away) : arrow.elevation;

  // Interpolate heights along the path length.
  const seg: number[] = [0];
  for (let i = 1; i < out.length; i++) seg.push(seg[i - 1] + dist(out[i - 1], out[i]));
  const total = seg[seg.length - 1] || 1;
  return out.map((p, i) => ({ x: p.x, y: y0 + (y1 - y0) * (seg[i] / total), z: p.z }));
}

/** Topmost solid whose footprint contains `p`, ignoring `exclude`. */
export function solidAt(
  elements: Record<string, El>,
  order: string[],
  p: Vec2,
  exclude: Set<string> = new Set(),
  pad = 0,
): SolidElement | null {
  let best: SolidElement | null = null;
  for (const id of order) {
    if (exclude.has(id)) continue;
    const el = elements[id];
    if (!isSolid(el)) continue;
    if (!footprintContains(el, p, pad)) continue;
    if (!best || el.elevation + el.h > best.elevation + best.h) best = el;
  }
  return best;
}

/** Height of the highest solid top under the given footprint points. */
export function stackHeightAt(
  elements: Record<string, El>,
  order: string[],
  probes: Vec2[],
  exclude: Set<string>,
): number {
  let top = 0;
  for (const id of order) {
    if (exclude.has(id)) continue;
    const el = elements[id];
    if (!isSolid(el)) continue;
    if (el.type === 'sphere' || el.type === 'pyramid') continue; // nothing rests on these
    if (probes.some((p) => footprintContains(el, p, -0.01))) top = Math.max(top, el.elevation + el.h);
  }
  return top;
}

/** Sample points spread over a solid's footprint, used for stacking checks. */
export function footprintProbes(el: Pick<SolidElement, 'x' | 'z' | 'w' | 'd' | 'rotation'>): Vec2[] {
  const out: Vec2[] = [];
  const fx = [-0.35, 0, 0.35];
  for (const a of fx)
    for (const b of fx) out.push(add({ x: el.x, z: el.z }, rotate({ x: a * el.w, z: b * el.d }, el.rotation)));
  return out;
}
