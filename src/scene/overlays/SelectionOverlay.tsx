import { Billboard, Line } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';
import { THEMES } from '../../constants';
import { computeHandles, type Handle } from '../../interaction/handles';
import { useEditor } from '../../store/editorStore';
import { useTransient } from '../../store/transientStore';
import { isSolid, type SolidElement } from '../../types';
import { ellipsePoints, roundedRectPoints } from '../elements/geometries';

const PLATE_PAD = 0.22;

function Plate({ el, strength, color, fill }: { el: SolidElement; strength: number; color: string; fill: string }) {
  const round = el.type === 'cylinder' || el.type === 'sphere';
  const w = el.w + PLATE_PAD * 2;
  const d = el.d + PLATE_PAD * 2;
  const r = round ? 0 : Math.max(el.cornerRadius, 0.12) + PLATE_PAD;
  const outline = useMemo(() => (round ? ellipsePoints(w, d, 0) : roundedRectPoints(w, d, r, 0)), [round, w, d, r]);
  const shape = useMemo(() => {
    const s = new THREE.Shape();
    outline.forEach(([x, , z], i) => (i === 0 ? s.moveTo(x, -z) : s.lineTo(x, -z)));
    return new THREE.ShapeGeometry(s);
  }, [outline]);
  return (
    <group position={[el.x, el.elevation + 0.012, el.z]} rotation-y={el.rotation}>
      <mesh geometry={shape} rotation-x={-Math.PI / 2} renderOrder={-4}>
        <meshBasicMaterial color={fill} transparent opacity={0.55 * strength} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <Line points={outline} color={color} lineWidth={2} transparent opacity={strength} depthWrite={false} />
    </group>
  );
}

function HandleMesh({ h, zoom, hovered }: { h: Handle; zoom: number; hovered: boolean }) {
  const theme = useEditor((s) => THEMES[s.settings.theme]);
  const px = (h.kind === 'midpoint' ? 8 : 11) * (hovered ? 1.25 : 1);
  const s = px / zoom;
  const round = h.kind !== 'resize';
  const fill = h.kind === 'height' || h.kind === 'rotate' ? theme.selectionFill : theme.handleFill;
  const geoOuter = round ? <circleGeometry args={[0.5, 24]} /> : <planeGeometry args={[1, 1]} />;
  const geoInner = round ? <circleGeometry args={[0.36, 24]} /> : <planeGeometry args={[0.72, 0.72]} />;
  return (
    <Billboard position={[h.pos.x, h.pos.y, h.pos.z]}>
      <group scale={[s, s, s]}>
        <mesh renderOrder={1000}>
          {geoOuter}
          <meshBasicMaterial color={theme.handleStroke} depthTest={false} transparent opacity={h.kind === 'midpoint' ? 0.6 : 1} />
        </mesh>
        <mesh renderOrder={1001}>
          {geoInner}
          <meshBasicMaterial color={fill} depthTest={false} transparent />
        </mesh>
      </group>
    </Billboard>
  );
}

export function SelectionOverlay() {
  const selectedIds = useEditor((s) => s.selectedIds);
  const elements = useEditor((s) => s.elements);
  const tool = useEditor((s) => s.tool);
  const editingId = useEditor((s) => s.editingId);
  const hoveredId = useEditor((s) => s.hoveredId);
  const zoom = useEditor((s) => s.camera.zoom);
  const rotationStep = useEditor((s) => s.camera.rotationStep);
  const theme = useEditor((s) => THEMES[s.settings.theme]);
  const bindTarget = useTransient((s) => s.bindTarget);
  const hoverHandle = useTransient((s) => s.hoverHandle);
  const exporting = useTransient((s) => s.exporting);

  const handles = useMemo(
    () => computeHandles({ tool, selectedIds, elements, editingId, camera: { rotationStep } }),
    [tool, selectedIds, elements, editingId, rotationStep],
  );

  if (exporting) return null;

  const plates: { el: SolidElement; strength: number }[] = [];
  const seen = new Set<string>();
  for (const id of selectedIds) {
    const el = elements[id];
    if (isSolid(el)) {
      plates.push({ el, strength: 1 });
      seen.add(id);
    }
  }
  for (const id of [bindTarget, hoveredId]) {
    if (!id || seen.has(id)) continue;
    const el = elements[id];
    if (isSolid(el)) {
      plates.push({ el, strength: id === bindTarget ? 0.9 : 0.4 });
      seen.add(id);
    }
  }

  return (
    <group>
      {plates.map(({ el, strength }) => (
        <Plate key={el.id} el={el} strength={strength} color={theme.selection} fill={theme.selectionFill} />
      ))}
      {handles.map((h) => (
        <HandleMesh key={h.key} h={h} zoom={zoom} hovered={hoverHandle === h.key} />
      ))}
      {handles
        .filter((h) => h.kind === 'height' || h.kind === 'rotate')
        .map((h) => {
          const el = elements[h.elementId];
          if (!isSolid(el)) return null;
          const from: [number, number, number] = [el.x, el.elevation + el.h, el.z];
          return (
            <Line
              key={`l${h.key}`}
              points={[from, [h.pos.x, h.pos.y, h.pos.z]]}
              color={theme.selection}
              lineWidth={1.5}
              dashed
              dashSize={0.08}
              gapSize={0.06}
              depthTest={false}
              renderOrder={999}
            />
          );
        })}
    </group>
  );
}
