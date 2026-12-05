import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

const roundedRectShape = (w: number, d: number, r: number) => {
  const hw = w / 2;
  const hd = d / 2;
  const rr = Math.max(0.0001, Math.min(r, hw - 0.0001, hd - 0.0001));
  const s = new THREE.Shape();
  s.moveTo(-hw + rr, -hd);
  s.lineTo(hw - rr, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + rr);
  s.lineTo(hw, hd - rr);
  s.quadraticCurveTo(hw, hd, hw - rr, hd);
  s.lineTo(-hw + rr, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - rr);
  s.lineTo(-hw, -hd + rr);
  s.quadraticCurveTo(-hw, -hd, -hw + rr, -hd);
  return s;
};

/** Bevel used on block edges, in world units. */
export const bevelFor = (w: number, d: number, h: number) => Math.min(0.07, w / 6, d / 6, h / 3);

/** Box with rounded vertical corners and softly bevelled top and bottom edges. Base at y = 0. */
export function roundedSlabGeometry(w: number, d: number, h: number, r: number): THREE.BufferGeometry {
  const b = bevelFor(w, d, h);
  const shape = roundedRectShape(Math.max(0.01, w - 2 * b), Math.max(0.01, d - 2 * b), Math.max(0, r - b));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, h - 2 * b),
    bevelEnabled: b > 0.001,
    bevelThickness: b,
    bevelSize: b,
    bevelOffset: 0,
    bevelSegments: 3,
    curveSegments: 10,
  });
  // Extrusion runs along +Z; turn it so it runs along +Y, then sit the base on y = 0.
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, b, 0);
  geo.computeVertexNormals();
  return geo;
}

/** Cylinder (elliptical when w ≠ d) with rounded rims. Base at y = 0. */
export function cylinderGeometry(w: number, d: number, h: number): THREE.BufferGeometry {
  const b = Math.min(0.07, h / 3, w / 6);
  const r = 1;
  const bn = b / Math.max(0.01, w / 2); // bevel in normalized radius units
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
  const arc = (cx: number, cy: number, from: number, to: number) => {
    for (let i = 0; i <= 5; i++) {
      const a = from + ((to - from) * i) / 5;
      pts.push(new THREE.Vector2(cx + Math.cos(a) * bn, cy + Math.sin(a) * b));
    }
  };
  arc(r - bn, b, -Math.PI / 2, 0);
  arc(r - bn, h - b, 0, Math.PI / 2);
  pts.push(new THREE.Vector2(0, h));
  const geo = new THREE.LatheGeometry(pts, 64);
  geo.scale(w / 2, 1, d / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Four-sided pyramid with faces aligned to the axes. Base at y = 0. */
export function pyramidGeometry(w: number, d: number, h: number): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
  geo.rotateY(Math.PI / 4);
  geo.translate(0, 0.5, 0);
  geo.scale(w, h, d);
  geo.computeVertexNormals();
  return geo;
}

export function sphereGeometry(w: number, d: number, h: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.5, 48, 32);
  geo.scale(w, h, d);
  geo.translate(0, h / 2, 0);
  return geo;
}

/** Outline of a rounded rectangle on the XZ plane. */
export function roundedRectPoints(w: number, d: number, r: number, y: number, seg = 8): [number, number, number][] {
  const hw = w / 2;
  const hd = d / 2;
  const rr = Math.max(0, Math.min(r, hw, hd));
  const out: [number, number, number][] = [];
  const corners: [number, number, number][] = [
    [hw - rr, -hd + rr, -Math.PI / 2],
    [hw - rr, hd - rr, 0],
    [-hw + rr, hd - rr, Math.PI / 2],
    [-hw + rr, -hd + rr, Math.PI],
  ];
  for (const [cx, cz, start] of corners) {
    const steps = rr > 0 ? seg : 0;
    for (let i = 0; i <= steps; i++) {
      const a = start + (Math.PI / 2) * (steps ? i / steps : 0);
      out.push([cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr]);
    }
  }
  out.push(out[0]);
  return out;
}

export function ellipsePoints(w: number, d: number, y: number, seg = 64): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    out.push([(Math.cos(a) * w) / 2, y, (Math.sin(a) * d) / 2]);
  }
  return out;
}

let shadowTexture: THREE.Texture | null = null;

/** Soft round blob used as a contact shadow under blocks. */
export function getShadowTexture(): THREE.Texture {
  if (shadowTexture) return shadowTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.6)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  shadowTexture = new THREE.CanvasTexture(canvas);
  return shadowTexture;
}

/** Build a geometry from props and dispose the previous one when the props change. */
export function useGeometry(factory: () => THREE.BufferGeometry, deps: unknown[]): THREE.BufferGeometry {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(factory, deps);
  useEffect(() => () => geo.dispose(), [geo]);
  return geo;
}
