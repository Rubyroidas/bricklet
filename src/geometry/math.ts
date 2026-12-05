import type { Vec2 } from '../types';

export const v2 = (x: number, z: number): Vec2 => ({ x, z });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, z: a.z + b.z });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, z: a.z - b.z });
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, z: a.z * s });
export const len = (a: Vec2) => Math.hypot(a.x, a.z);
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const normalize = (a: Vec2): Vec2 => {
  const l = len(a);
  return l < 1e-9 ? { x: 0, z: 0 } : { x: a.x / l, z: a.z / l };
};

/** Rotate a vector around the vertical axis. Matches three.js `rotation.y` on the XZ plane. */
export const rotate = (p: Vec2, angle: number): Vec2 => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  // three.js rotation.y: x' = x cos + z sin, z' = -x sin + z cos
  return { x: p.x * c + p.z * s, z: -p.x * s + p.z * c };
};

export const snap = (v: number, step: number) => Math.round(v / step) * step;
export const snapVec = (p: Vec2, step: number): Vec2 => ({ x: snap(p.x, step), z: snap(p.z, step) });

export const round = (v: number, digits = 4) => {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};

/** Distance from point p to segment ab. */
export const distToSegment = (p: Vec2, a: Vec2, b: Vec2) => {
  const ab = sub(b, a);
  const l2 = ab.x * ab.x + ab.z * ab.z;
  if (l2 < 1e-12) return dist(p, a);
  const t = clamp(((p.x - a.x) * ab.x + (p.z - a.z) * ab.z) / l2, 0, 1);
  return dist(p, { x: a.x + ab.x * t, z: a.z + ab.z * t });
};

export const polylineLength = (pts: { x: number; y: number; z: number }[]) => {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z);
  }
  return total;
};

/** Shortest signed angle difference. */
export const angleDelta = (a: number, b: number) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};
