import { describe, expect, it } from 'vitest';
import { createArrow, createSolid } from '../store/factory';
import type { El } from '../types';
import { attachHeight, footprintContains, footprintExit, footprintProbes, resolveArrow, stackHeightAt } from './bindings';
import { boundsOf, pointsInsideRect } from './bounds';
import { panTarget, screenToPlane, worldToScreen, zoomAtTarget, type ViewParams } from './camera';
import { angleDelta, distToSegment, rotate, snap, snapVec } from './math';

const close = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);
const scene = (...els: El[]) => Object.fromEntries(els.map((e) => [e.id, e]));

describe('math', () => {
  it('snaps to the grid', () => {
    expect(snap(1.26, 0.5)).toBe(1.5);
    expect(snapVec({ x: -0.74, z: 0.24 }, 0.5)).toEqual({ x: -0.5, z: 0 });
  });

  it('rotates like three.js rotation.y', () => {
    const p = rotate({ x: 1, z: 0 }, Math.PI / 2);
    close(p.x, 0);
    close(p.z, -1);
  });

  it('measures distance to a segment', () => {
    close(distToSegment({ x: 0, z: 1 }, { x: -1, z: 0 }, { x: 1, z: 0 }), 1);
    close(distToSegment({ x: 3, z: 0 }, { x: -1, z: 0 }, { x: 1, z: 0 }), 2);
  });

  it('computes shortest angle difference', () => {
    close(angleDelta(0.1, Math.PI * 2 - 0.1), -0.2);
  });
});

describe('footprints', () => {
  const box = createSolid('box', { x: 0, z: 0, w: 4, d: 2 });

  it('contains points inside an axis-aligned box', () => {
    expect(footprintContains(box, { x: 1.9, z: 0.9 })).toBe(true);
    expect(footprintContains(box, { x: 2.1, z: 0 })).toBe(false);
  });

  it('contains points inside a rotated box', () => {
    const rotated = { ...box, rotation: Math.PI / 2 };
    expect(footprintContains(rotated, { x: 0, z: 1.9 })).toBe(true);
    expect(footprintContains(rotated, { x: 1.9, z: 0 })).toBe(false);
  });

  it('finds where a ray leaves a box, plus the gap', () => {
    const p = footprintExit(box, { x: 10, z: 0 }, 0.1);
    close(p.x, 2.1);
    close(p.z, 0);
    const q = footprintExit(box, { x: 0, z: -10 }, 0);
    close(q.z, -1);
  });

  it('finds where a ray leaves a rotated box', () => {
    const rotated = { ...box, rotation: Math.PI / 2 };
    const p = footprintExit(rotated, { x: 10, z: 0 }, 0);
    close(p.x, 1);
  });

  it('finds where a ray leaves an ellipse', () => {
    const cyl = createSolid('cylinder', { x: 1, z: 1, w: 2, d: 2 });
    const p = footprintExit(cyl, { x: 1 + 5, z: 1 + 5 }, 0);
    close(Math.hypot(p.x - 1, p.z - 1), 1);
  });
});

describe('arrows', () => {
  it('snaps bound ends to block edges and follows moved blocks', () => {
    const a = createSolid('box', { x: 0, z: 0, w: 2, d: 2, h: 2 });
    const b = createSolid('box', { x: 10, z: 0, w: 2, d: 2, h: 0.4 });
    const arrow = createArrow({
      x: 0,
      z: 0,
      points: [
        { x: 0, z: 0 },
        { x: 10, z: 0 },
      ],
      startBinding: { elementId: a.id },
      endBinding: { elementId: b.id },
    });
    const pts = resolveArrow(arrow, scene(a, b));
    close(pts[0].x, 1.15);
    close(pts[1].x, 8.85);
    close(pts[0].y, 0.5); // min(h/2, 0.5)
    close(pts[1].y, 0.2);

    const moved = { ...b, z: 10, x: 0 };
    const pts2 = resolveArrow(arrow, scene(a, moved));
    close(pts2[0].z, 1.15);
    close(pts2[1].z, 8.85);
  });

  it('attaches far-side ends at the top rim so the block does not hide them', () => {
    const block = createSolid('cylinder', { x: 0, z: 0, w: 2, d: 2, h: 1.6 });
    const away = { x: 0, z: -1 }; // camera looks towards -z
    expect(attachHeight(block, { x: 0, z: -1 }, away)).toBeCloseTo(1.6); // arrow behind the block
    expect(attachHeight(block, { x: 0, z: 1 }, away)).toBeCloseTo(0.5); // arrow in front
    expect(attachHeight(block)).toBeCloseTo(0.5);
  });

  it('keeps free ends where they are', () => {
    const arrow = createArrow({ x: 1, z: 2, points: [{ x: 0, z: 0 }, { x: 3, z: 0 }], elevation: 0.5 });
    const pts = resolveArrow(arrow, {});
    expect(pts).toEqual([
      { x: 1, y: 0.5, z: 2 },
      { x: 4, y: 0.5, z: 2 },
    ]);
  });
});

describe('stacking', () => {
  it('rests a block on the highest block under it', () => {
    const base = createSolid('platform', { x: 0, z: 0, w: 4, d: 4, h: 0.3 });
    const box = createSolid('box', { x: 0, z: 0, w: 2, d: 2, h: 1, elevation: 0.3 });
    const els = scene(base, box);
    const probe = createSolid('box', { x: 0.5, z: 0.5, w: 1, d: 1 });
    expect(stackHeightAt(els, [base.id, box.id], footprintProbes(probe), new Set())).toBeCloseTo(1.3);
    const off = createSolid('box', { x: 10, z: 10, w: 1, d: 1 });
    expect(stackHeightAt(els, [base.id, box.id], footprintProbes(off), new Set())).toBe(0);
  });
});

describe('bounds', () => {
  it('covers block corners and heights', () => {
    const box = createSolid('box', { x: 1, z: 1, w: 2, d: 2, h: 3, elevation: 1 });
    const b = boundsOf([box], scene(box))!;
    expect(b.min).toEqual({ x: 0, y: 1, z: 0 });
    expect(b.max).toEqual({ x: 2, y: 4, z: 2 });
  });

  it('tests points against a screen rectangle in any drag direction', () => {
    expect(pointsInsideRect([{ x: 5, y: 5 }], { x0: 10, y0: 10, x1: 0, y1: 0 })).toBe(true);
    expect(pointsInsideRect([{ x: 5, y: 15 }], { x0: 0, y0: 0, x1: 10, y1: 10 })).toBe(false);
  });
});

describe('camera', () => {
  const v: ViewParams = { target: { x: 2, z: -1 }, zoom: 50, azimuth: Math.PI / 4 + Math.PI / 2, tiltDeg: 35.26, width: 800, height: 600 };

  it('projects the target to the centre of the screen', () => {
    const p = worldToScreen({ x: 2, y: 0, z: -1 }, v);
    close(p.x, 400);
    close(p.y, 300);
  });

  it('round-trips ground points through the screen', () => {
    for (const g of [{ x: 0, z: 0 }, { x: 5, z: -3 }, { x: -2.5, z: 7 }]) {
      const s = worldToScreen({ x: g.x, y: 0, z: g.z }, v);
      const back = screenToPlane(s.x, s.y, v, 0);
      close(back.x, g.x, 1e-6);
      close(back.z, g.z, 1e-6);
    }
    const s = worldToScreen({ x: 1, y: 2, z: 1 }, v);
    const back = screenToPlane(s.x, s.y, v, 2);
    close(back.x, 1);
    close(back.z, 1);
  });

  it('pans so that the ground follows the pointer', () => {
    const g = { x: 1, y: 0, z: 1 };
    const before = worldToScreen(g, v);
    const after = worldToScreen(g, { ...v, target: panTarget(v, 30, -20) });
    close(after.x - before.x, 30);
    close(after.y - before.y, -20);
  });

  it('keeps the point under the cursor fixed while zooming', () => {
    const cursor = { x: 120, y: 450 };
    const g = screenToPlane(cursor.x, cursor.y, v);
    const v2 = { ...v, zoom: 90, target: zoomAtTarget(v, cursor.x, cursor.y, 90) };
    const p = worldToScreen({ x: g.x, y: 0, z: g.z }, v2);
    close(p.x, cursor.x, 1e-6);
    close(p.y, cursor.y, 1e-6);
  });
});
