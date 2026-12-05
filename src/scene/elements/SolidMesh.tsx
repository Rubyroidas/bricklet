import { Line, Outlines } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { memo, useMemo } from 'react';
import * as THREE from 'three';
import { THEMES } from '../../constants';
import { useEditor } from '../../store/editorStore';
import type { SolidElement } from '../../types';
import { BlockLabel } from './BlockLabel';
import {
  bevelFor,
  cylinderGeometry,
  ellipsePoints,
  getShadowTexture,
  pyramidGeometry,
  roundedRectPoints,
  roundedSlabGeometry,
  sphereGeometry,
  useGeometry,
} from './geometries';

function buildGeometry(el: SolidElement) {
  const w = Math.max(0.05, el.w);
  const d = Math.max(0.05, el.d);
  const h = Math.max(0.02, el.h);
  switch (el.type) {
    case 'box':
    case 'platform':
      return roundedSlabGeometry(w, d, h, el.cornerRadius);
    case 'cylinder':
      return cylinderGeometry(w, d, h);
    case 'pyramid':
      return pyramidGeometry(w, d, h);
    case 'sphere':
      return sphereGeometry(w, d, h);
  }
}

export const SolidMesh = memo(function SolidMesh({ id }: { id: string }) {
  const el = useEditor((s) => s.elements[id]) as SolidElement | undefined;
  const theme = useEditor((s) => THEMES[s.settings.theme]);
  const pixelRatio = useThree((s) => s.viewport.dpr);

  const geo = useGeometry(() => buildGeometry(el!), [el?.type, el?.w, el?.d, el?.h, el?.cornerRadius]);

  const rim = useMemo(() => {
    if (!el) return null;
    if (el.type === 'box' || el.type === 'platform') {
      const b = bevelFor(el.w, el.d, el.h);
      return roundedRectPoints(el.w - 2 * b, el.d - 2 * b, Math.max(0, el.cornerRadius - b), el.h + 0.002);
    }
    if (el.type === 'cylinder') {
      const b = Math.min(0.07, el.h / 3, el.w / 6);
      return ellipsePoints(el.w - 2 * b, el.d - 2 * b, el.h + 0.002);
    }
    return null;
  }, [el]);

  if (!el) return null;
  const { fill, stroke, strokeWidth, opacity } = el.style;
  const transparent = opacity < 1;
  const shadowScale = el.type === 'sphere' || el.type === 'cylinder' ? 1.15 : 1.3;

  return (
    <group position={[el.x, el.elevation, el.z]}>
      <group rotation-y={el.rotation}>
        <mesh geometry={geo} userData={{ elementId: el.id }}>
          <meshLambertMaterial color={fill} transparent={transparent} opacity={opacity} />
          {strokeWidth > 0 && (
            <Outlines
              thickness={strokeWidth * pixelRatio}
              color={stroke}
              transparent={transparent}
              opacity={opacity}
            />
          )}
        </mesh>
        {rim && strokeWidth > 0 && (
          <Line points={rim} color={stroke} lineWidth={Math.max(1, strokeWidth * 0.55)} transparent opacity={0.45 * opacity} />
        )}
        <mesh rotation-x={-Math.PI / 2} position-y={0.006} scale={[el.w * shadowScale, el.d * shadowScale, 1]} renderOrder={-5}>
          <planeGeometry />
          <meshBasicMaterial
            color={theme.shadow}
            alphaMap={getShadowTexture()}
            transparent
            opacity={0.16 * opacity}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
      {el.label && <BlockLabel el={el} />}
    </group>
  );
});
