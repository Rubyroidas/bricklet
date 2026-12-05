import * as THREE from 'three';
import { resolveArrow } from '../geometry/bindings';
import { awayForStep, viewParams, worldToScreen, type ViewParams } from '../geometry/camera';
import { distToSegment } from '../geometry/math';
import { textSizes } from '../scene/elements/TextLabel';
import { three } from '../scene/threeBridge';
import { editor } from '../store/editorStore';
import { isSolid, type El } from '../types';
import { computeHandles, type Handle } from './handles';

export type Pick =
  | { kind: 'handle'; handle: Handle }
  | { kind: 'element'; id: string; point: { x: number; y: number; z: number } | null; topY: number | null }
  | { kind: 'none' };

const HANDLE_PX = 10;
const LINE_PX = 7;

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const normalMatrix = new THREE.Matrix3();

export interface PickOptions {
  handles?: boolean;
  solidsOnly?: boolean;
  exclude?: Set<string>;
}

export interface SolidHit {
  id: string;
  point: THREE.Vector3;
  /** Set when the hit face points up (the top of a block). */
  topY: number | null;
}

/** Raycast blocks under a screen point. */
export function raycastSolids(sx: number, sy: number, v: ViewParams, exclude?: Set<string>): SolidHit | null {
  const { camera, scene } = three;
  if (!camera || !scene) return null;
  ndc.set((sx / v.width) * 2 - 1, -(sy / v.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const meshes: THREE.Object3D[] = [];
  scene.traverse((o) => {
    const id = o.userData?.elementId as string | undefined;
    if (id && (o as THREE.Mesh).isMesh && !exclude?.has(id)) meshes.push(o);
  });
  const hits = raycaster.intersectObjects(meshes, false);
  const hit = hits[0];
  if (!hit) return null;
  let topY: number | null = null;
  if (hit.face) {
    normalMatrix.getNormalMatrix(hit.object.matrixWorld);
    const n = hit.face.normal.clone().applyMatrix3(normalMatrix).normalize();
    if (n.y > 0.9) topY = hit.point.y;
  }
  return { id: hit.object.userData.elementId as string, point: hit.point.clone(), topY };
}

function lineDistancePx(el: El, elements: Record<string, El>, sx: number, sy: number, v: ViewParams): number {
  const pts =
    el.type === 'arrow'
      ? resolveArrow(el, elements, awayForStep(editor().camera.rotationStep))
      : el.type === 'freehand'
        ? el.points.map((p) => ({ x: p.x + el.x, y: el.elevation, z: p.z + el.z }))
        : [];
  let best = Infinity;
  const scr = pts.map((p) => worldToScreen(p, v));
  for (let i = 1; i < scr.length; i++) {
    best = Math.min(
      best,
      distToSegment({ x: sx, z: sy }, { x: scr[i - 1].x, z: scr[i - 1].y }, { x: scr[i].x, z: scr[i].y }),
    );
  }
  return best;
}

export function textRectContains(el: El, sx: number, sy: number, v: ViewParams): boolean {
  if (el.type !== 'text') return false;
  const size = textSizes.get(el.id) ?? { w: Math.max(0.6, el.text.length * el.style.fontSize * 0.62), h: el.style.fontSize * 2 };
  const c = worldToScreen({ x: el.x, y: el.elevation, z: el.z }, v);
  const hw = (size.w / 2) * v.zoom + 3;
  const hh = (size.h / 2) * v.zoom + 3;
  return Math.abs(sx - c.x) <= hw && Math.abs(sy - c.y) <= hh;
}

/** Find what is under a screen point (relative to the canvas). */
export function pickAt(sx: number, sy: number, opts: PickOptions = {}): Pick {
  const s = editor();
  const v = viewParams(s.camera, s.settings.tilt);
  const exclude = opts.exclude;

  if (opts.handles) {
    let bestH: Handle | null = null;
    let bestD = HANDLE_PX;
    for (const h of computeHandles(s)) {
      const p = worldToScreen(h.pos, v);
      const d = Math.hypot(p.x - sx, p.y - sy);
      // Prefer real handles over midpoints when they overlap.
      const bias = h.kind === 'midpoint' ? 2 : 0;
      if (d + bias < bestD) {
        bestD = d + bias;
        bestH = h;
      }
    }
    if (bestH) return { kind: 'handle', handle: bestH };
  }

  if (!opts.solidsOnly) {
    // Labels are drawn on top of everything, so they win.
    for (let i = s.order.length - 1; i >= 0; i--) {
      const el = s.elements[s.order[i]];
      if (!el || exclude?.has(el.id)) continue;
      if (el.type === 'text' && textRectContains(el, sx, sy, v)) return { kind: 'element', id: el.id, point: null, topY: null };
    }
    // Blocks under the cursor beat nearby lines unless the cursor is right on the line.
    const solidHit = raycastSolids(sx, sy, v, exclude);
    let lineId: string | null = null;
    let lineD = Infinity;
    for (const id of s.order) {
      const el = s.elements[id];
      if (!el || exclude?.has(id) || (el.type !== 'arrow' && el.type !== 'freehand')) continue;
      const d = lineDistancePx(el, s.elements, sx, sy, v);
      const limit = solidHit ? 3 + el.style.strokeWidth / 2 : LINE_PX + el.style.strokeWidth / 2;
      if (d < limit && d < lineD) {
        lineD = d;
        lineId = id;
      }
    }
    if (lineId) return { kind: 'element', id: lineId, point: null, topY: null };
    if (solidHit && isSolid(s.elements[solidHit.id])) {
      const { point } = solidHit;
      return { kind: 'element', id: solidHit.id, point: { x: point.x, y: point.y, z: point.z }, topY: solidHit.topY };
    }
    return { kind: 'none' };
  }

  const hit = raycastSolids(sx, sy, v, exclude);
  if (hit && isSolid(s.elements[hit.id])) {
    return { kind: 'element', id: hit.id, point: { x: hit.point.x, y: hit.point.y, z: hit.point.z }, topY: hit.topY };
  }
  return { kind: 'none' };
}
