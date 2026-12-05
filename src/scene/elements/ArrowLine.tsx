import { Line, Outlines } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PACKET_COLORS, THEMES, resolveInk } from '../../constants';
import { resolveArrow, type ResolvedPoint } from '../../geometry/bindings';
import { awayForStep, azimuthForStep, basis, viewRuntime } from '../../geometry/camera';
import { useEditor } from '../../store/editorStore';
import type { ArrowElement, ArrowHead, El } from '../../types';

/** Unit vector from the scene towards the camera. */
function viewBack(azimuth: number, tiltDeg: number) {
  const b = basis(azimuth, tiltDeg).back;
  return new THREE.Vector3(b.x, b.y, b.z);
}

/** Direction of a 3D segment as seen on screen, plus how much of its length survives projection. */
function screenDir(from: ResolvedPoint, tip: ResolvedPoint, back: THREE.Vector3) {
  const d = new THREE.Vector3(tip.x - from.x, tip.y - from.y, tip.z - from.z).normalize();
  const flat = d.clone().addScaledVector(back, -d.dot(back));
  const m = flat.length();
  return { dir: m > 1e-4 ? flat.divideScalar(m) : d, ratio: Math.max(0.05, m) };
}

/**
 * Flat arrowhead that always faces the camera, like a 2D diagram arrow. Rebuilt every frame so it
 * stays correct while the view rotates.
 */
function Head({ kind, tip, from, color, size }: { kind: ArrowHead; tip: ResolvedPoint; from: ResolvedPoint; color: string; size: number }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);

  useFrame(() => {
    if (kind !== 'arrow') return;
    const back = viewBack(viewRuntime.azimuth, useEditor.getState().settings.tilt);
    const { dir } = screenDir(from, tip, back);
    const side = new THREE.Vector3().crossVectors(dir, back).normalize();
    const t = new THREE.Vector3(tip.x, tip.y, tip.z).addScaledVector(back, 0.02);
    const baseC = t.clone().addScaledVector(dir, -size);
    const a = baseC.clone().addScaledVector(side, size * 0.42);
    const b = baseC.clone().addScaledVector(side, -size * 0.42);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    pos.setXYZ(0, t.x, t.y, t.z);
    pos.setXYZ(1, a.x, a.y, a.z);
    pos.setXYZ(2, b.x, b.y, b.z);
    pos.needsUpdate = true;
    geo.computeBoundingSphere();
  });

  if (kind === 'none') return null;
  if (kind === 'dot') {
    return (
      <mesh position={[tip.x, tip.y, tip.z]}>
        <sphereGeometry args={[size * 0.3, 16, 12]} />
        <meshBasicMaterial color={color} />
      </mesh>
    );
  }
  return (
    <mesh geometry={geo} frustumCulled={false}>
      <meshBasicMaterial color={color} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Small coloured dots that travel along an arrow, like requests flowing between services. */
function Packets({ points, stroke }: { points: ResolvedPoint[]; stroke: string }) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const { cum, total } = useMemo(() => {
    const cum = [0];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
    }
    return { cum, total: cum[cum.length - 1] };
  }, [points]);
  const count = Math.max(1, Math.min(4, Math.round(total / 2.5)));

  useFrame(({ clock }) => {
    if (total < 1e-3) return;
    for (let k = 0; k < count; k++) {
      const m = refs.current[k];
      if (!m) continue;
      const d = ((clock.elapsedTime * 1.4 + (k * total) / count) % total + total) % total;
      let i = 1;
      while (i < cum.length - 1 && cum[i] < d) i++;
      const a = points[i - 1];
      const b = points[i];
      const t = (d - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
      m.position.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
    }
  });

  return (
    <>
      {Array.from({ length: count }, (_, k) => (
        <mesh key={k} ref={(m) => void (refs.current[k] = m)}>
          <sphereGeometry args={[0.09, 16, 12]} />
          <meshBasicMaterial color={PACKET_COLORS[k % PACKET_COLORS.length]} />
          <Outlines thickness={1.5} color={stroke} />
        </mesh>
      ))}
    </>
  );
}

export const ArrowLine = memo(function ArrowLine({ id }: { id: string }) {
  const el = useEditor((s) => s.elements[id]) as ArrowElement | undefined;
  const startEl = useEditor((s) => (el?.startBinding ? s.elements[el.startBinding.elementId] : undefined));
  const endEl = useEditor((s) => (el?.endBinding ? s.elements[el.endBinding.elementId] : undefined));
  const selected = useEditor((s) => s.selectedIds.includes(id));
  const animateAll = useEditor((s) => s.settings.animateArrows);
  const step = useEditor((s) => s.camera.rotationStep);
  const tilt = useEditor((s) => s.settings.tilt);
  const themeName = useEditor((s) => s.settings.theme);
  const theme = THEMES[themeName];

  const points = useMemo(() => {
    if (!el) return [];
    const els: Record<string, El> = {};
    if (startEl) els[startEl.id] = startEl;
    if (endEl) els[endEl.id] = endEl;
    return resolveArrow(el, els, awayForStep(step));
  }, [el, startEl, endEl, step]);

  if (!el || points.length < 2) return null;
  const { strokeWidth, opacity } = el.style;
  const stroke = resolveInk(el.style.stroke, themeName);
  const headSize = 0.26 + strokeWidth * 0.05;

  // Trim the line under arrowheads so it does not poke through the tips.
  const back = viewBack(azimuthForStep(step), tilt);
  const linePts = points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const trim = (idx: number, toward: number) => {
    const a = linePts[idx];
    const b = linePts[toward];
    const l = a.distanceTo(b);
    const { ratio } = screenDir(points[toward], points[idx], back);
    const cut = (headSize * 0.8) / ratio;
    if (l > cut) a.lerp(b, cut / l);
  };
  if (el.endHead === 'arrow') trim(linePts.length - 1, linePts.length - 2);
  if (el.startHead === 'arrow') trim(0, 1);

  const n = points.length;
  return (
    <group>
      {selected && (
        <Line points={linePts} color={theme.selection} lineWidth={strokeWidth + 6} transparent opacity={0.35} depthWrite={false} />
      )}
      <Line
        points={linePts}
        color={stroke}
        lineWidth={strokeWidth}
        dashed={el.dashed}
        dashSize={0.25}
        gapSize={0.18}
        transparent={opacity < 1}
        opacity={opacity}
      />
      <Head kind={el.endHead} tip={points[n - 1]} from={points[n - 2]} color={stroke} size={headSize} />
      <Head kind={el.startHead} tip={points[0]} from={points[1]} color={stroke} size={headSize} />
      {el.animated && animateAll && <Packets points={points} stroke={stroke} />}
    </group>
  );
});
