import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { viewRuntime } from '../../geometry/camera';
import { SCENE_FONT_BOLD } from '../../fonts';
import { useEditor } from '../../store/editorStore';
import type { SolidElement } from '../../types';

/**
 * A block's label, printed on its top face. It turns with the view so it always reads upright
 * and is stretched along the view direction so it does not look squashed by the tilt.
 */
export function BlockLabel({ el }: { el: SolidElement }) {
  const group = useRef<THREE.Group>(null);
  const editing = useEditor((s) => s.editingId === el.id);
  const flat = el.type === 'box' || el.type === 'platform' || el.type === 'cylinder';
  const topY = flat ? el.h + 0.01 : el.h + 0.35;

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const tilt = (useEditor.getState().settings.tilt * Math.PI) / 180;
    g.rotation.set(0, viewRuntime.azimuth, 0);
    const inner = g.children[0];
    if (inner) {
      if (flat) {
        inner.rotation.set(-Math.PI / 2, 0, 0);
        inner.scale.set(1, 1 / Math.max(0.2, Math.sin(tilt)), 1);
      } else {
        // Face the camera.
        inner.rotation.set(-tilt, 0, 0);
        inner.scale.set(1, 1, 1);
      }
    }
  });

  if (editing) return null;
  const maxWidth = flat ? Math.max(0.5, Math.min(el.w, el.d) * 0.92) : Math.max(1, el.w * 1.5);
  return (
    <group ref={group} position={[0, topY, 0]}>
      <group>
        <Text
          font={SCENE_FONT_BOLD}
          fontSize={el.style.fontSize}
          color={el.style.stroke}
          anchorX="center"
          anchorY="middle"
          textAlign="center"
          maxWidth={maxWidth}
          lineHeight={1.15}
          renderOrder={2}
          fillOpacity={el.style.opacity}
        >
          {el.label}
        </Text>
      </group>
    </group>
  );
}
