import type { CameraState, Vec2 } from '../types';

/**
 * Mutable view information shared between the render loop and pointer handling.
 * `azimuth` is the animated value (it tweens between 90° steps).
 */
export const viewRuntime = {
  azimuth: Math.PI / 4,
  width: 1,
  height: 1,
  left: 0,
  top: 0,
};

export const azimuthForStep = (step: number) => Math.PI / 4 + (step * Math.PI) / 2;

/** Horizontal direction pointing away from the camera for a 90° view step. */
export const awayForStep = (step: number): Vec2 => {
  const a = azimuthForStep(step);
  return { x: -Math.sin(a), z: -Math.cos(a) };
};

type V3 = { x: number; y: number; z: number };

export interface ViewParams {
  target: Vec2;
  zoom: number;
  azimuth: number;
  tiltDeg: number;
  width: number;
  height: number;
}

export function basis(azimuth: number, tiltDeg: number) {
  const t = (tiltDeg * Math.PI) / 180;
  const sa = Math.sin(azimuth);
  const ca = Math.cos(azimuth);
  const st = Math.sin(t);
  const ct = Math.cos(t);
  /** Direction from target towards the camera. */
  const back: V3 = { x: sa * ct, y: st, z: ca * ct };
  const right: V3 = { x: ca, y: 0, z: -sa };
  const up: V3 = { x: -st * sa, y: ct, z: -st * ca };
  /** Horizontal direction pointing away from the camera. */
  const away: Vec2 = { x: -sa, z: -ca };
  return { back, right, up, away, sinTilt: st };
}

export function viewParams(cam: CameraState, tiltDeg: number): ViewParams {
  return {
    target: cam.target,
    zoom: cam.zoom,
    azimuth: viewRuntime.azimuth,
    tiltDeg,
    width: viewRuntime.width,
    height: viewRuntime.height,
  };
}

export function worldToScreen(p: V3, v: ViewParams): { x: number; y: number } {
  const { right, up } = basis(v.azimuth, v.tiltDeg);
  const rx = p.x - v.target.x;
  const ry = p.y;
  const rz = p.z - v.target.z;
  return {
    x: v.width / 2 + (rx * right.x + ry * right.y + rz * right.z) * v.zoom,
    y: v.height / 2 - (rx * up.x + ry * up.y + rz * up.z) * v.zoom,
  };
}

/** Intersect the view ray through a screen pixel with the horizontal plane y = planeY. */
export function screenToPlane(sx: number, sy: number, v: ViewParams, planeY = 0): Vec2 {
  const { right, up, back } = basis(v.azimuth, v.tiltDeg);
  const ox = (sx - v.width / 2) / v.zoom;
  const oy = (v.height / 2 - sy) / v.zoom;
  // Point on the plane through the target that is perpendicular to the view direction.
  const px = v.target.x + right.x * ox + up.x * oy;
  const py = right.y * ox + up.y * oy;
  const pz = v.target.z + right.z * ox + up.z * oy;
  // Ray direction: -back
  const t = (py - planeY) / back.y;
  return { x: px - back.x * t, z: pz - back.z * t };
}

/** New target after dragging the view by (dx, dy) screen pixels. */
export function panTarget(v: ViewParams, dx: number, dy: number): Vec2 {
  const { right, away, sinTilt } = basis(v.azimuth, v.tiltDeg);
  const a = -dx / v.zoom;
  const b = dy / (v.zoom * sinTilt);
  return {
    x: v.target.x + right.x * a + away.x * b,
    z: v.target.z + right.z * a + away.z * b,
  };
}

/** New target that keeps the ground point under (sx, sy) fixed when the zoom changes. */
export function zoomAtTarget(v: ViewParams, sx: number, sy: number, newZoom: number): Vec2 {
  const before = screenToPlane(sx, sy, v);
  const after = screenToPlane(sx, sy, { ...v, zoom: newZoom });
  return { x: v.target.x + before.x - after.x, z: v.target.z + before.z - after.z };
}

/** Screen-space vertical direction (pixels per world unit of height). */
export const pixelsPerHeight = (v: ViewParams) => basis(v.azimuth, v.tiltDeg).up.y * v.zoom;
