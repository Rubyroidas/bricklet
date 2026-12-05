import { Billboard, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { memo, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { THEMES, resolveInk } from '../../constants';
import { basis, viewRuntime } from '../../geometry/camera';
import { SCENE_FONT } from '../../fonts';
import { useEditor } from '../../store/editorStore';
import type { TextElement } from '../../types';

/** How far towards the camera labels are pulled so blocks never cover them. */
const LIFT = 40;

const pillShape = (w: number, h: number) => {
  const r = h / 2;
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(-w / 2 + r, h / 2);
  s.absarc(-w / 2 + r, 0, r, Math.PI / 2, (Math.PI * 3) / 2, false);
  return s;
};

/** Text sizes reported by troika after layout, keyed by element id (used for hit-testing). */
export const textSizes = new Map<string, { w: number; h: number }>();

export const TextLabel = memo(function TextLabel({ id }: { id: string }) {
  const el = useEditor((s) => s.elements[id]) as TextElement | undefined;
  const selected = useEditor((s) => s.selectedIds.includes(id));
  const editing = useEditor((s) => s.editingId === id);
  const zoom = useEditor((s) => s.camera.zoom);
  const themeName = useEditor((s) => s.settings.theme);
  const theme = THEMES[themeName];
  const group = useRef<THREE.Group>(null);
  const [size, setSize] = useState({ w: 1, h: 0.3 });

  useFrame(() => {
    const g = group.current;
    const cur = useEditor.getState().elements[id];
    if (!g || !cur) return;
    const { back } = basis(viewRuntime.azimuth, useEditor.getState().settings.tilt);
    g.position.set(cur.x + back.x * LIFT, cur.elevation + back.y * LIFT, cur.z + back.z * LIFT);
  });

  const fs = el?.style.fontSize ?? 0.32;
  const padX = fs * 0.9;
  const padY = fs * 0.55;
  const pw = size.w + padX * 2;
  const ph = size.h + padY * 2;
  const border = Math.max(1, (el?.style.strokeWidth ?? 2) * (selected ? 1.4 : 1)) / zoom;

  const inner = useMemo(() => new THREE.ShapeGeometry(pillShape(pw, ph), 12), [pw, ph]);
  const outer = useMemo(() => new THREE.ShapeGeometry(pillShape(pw + border * 2, ph + border * 2), 12), [pw, ph, border]);

  if (!el) return null;
  const pill = el.pill;
  return (
    <group ref={group}>
      <Billboard>
        {pill && (
          <>
            <mesh geometry={outer} renderOrder={20}>
              <meshBasicMaterial
                color={selected ? theme.selection : el.style.stroke}
                transparent
                opacity={el.style.opacity}
                depthWrite={false}
              />
            </mesh>
            <mesh geometry={inner} position-z={0.001} renderOrder={21}>
              <meshBasicMaterial color={el.style.fill} transparent opacity={el.style.opacity} depthWrite={false} />
            </mesh>
          </>
        )}
        {!pill && selected && (
          <mesh geometry={outer} renderOrder={20}>
            <meshBasicMaterial color={theme.selection} transparent opacity={0.25} depthWrite={false} />
          </mesh>
        )}
        {!editing && (
          <Text
            font={SCENE_FONT}
            fontSize={fs}
            color={pill ? el.style.stroke : resolveInk(el.style.stroke, themeName)}
            anchorX="center"
            anchorY="middle"
            textAlign="center"
            lineHeight={1.2}
            position-z={0.002}
            renderOrder={22}
            fillOpacity={el.style.opacity}
            onSync={(mesh: { textRenderInfo?: { blockBounds: number[] } }) => {
              const b = mesh.textRenderInfo?.blockBounds;
              if (!b) return;
              const next = { w: Math.max(fs * 0.6, b[2] - b[0]), h: Math.max(fs, b[3] - b[1]) };
              textSizes.set(id, { w: next.w + padX * 2, h: next.h + padY * 2 });
              setSize((prev) => (Math.abs(prev.w - next.w) < 1e-4 && Math.abs(prev.h - next.h) < 1e-4 ? prev : next));
            }}
          >
            {el.text || ' '}
          </Text>
        )}
      </Billboard>
    </group>
  );
});
