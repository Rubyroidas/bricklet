import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { THEMES } from '../constants';
import { useEditor } from '../store/editorStore';

const SIZE = 4000;

const vertex = /* glsl */ `
  varying vec2 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragment = /* glsl */ `
  uniform vec3 cellColor;
  uniform vec3 sectionColor;
  uniform float opacity;
  varying vec2 vWorld;
  float gridLine(vec2 p, float size, float width) {
    vec2 r = p / size;
    vec2 g = abs(fract(r - 0.5) - 0.5) / fwidth(r);
    return 1.0 - min(min(g.x, g.y) / width, 1.0);
  }
  void main() {
    float cell = gridLine(vWorld, 1.0, 1.0);
    float section = gridLine(vWorld, 5.0, 1.3);
    float a = max(cell * 0.75, section);
    if (a <= 0.01) discard;
    vec3 color = mix(cellColor, sectionColor, section);
    gl_FragColor = vec4(color, a * opacity);
    #include <colorspace_fragment>
  }
`;

/** Infinite-looking isometric grid on the ground plane. Follows the camera target. */
export function Ground() {
  const theme = useEditor((s) => THEMES[s.settings.theme]);
  const showGrid = useEditor((s) => s.settings.showGrid);
  const mesh = useRef<THREE.Mesh>(null);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
        uniforms: {
          cellColor: { value: new THREE.Color() },
          sectionColor: { value: new THREE.Color() },
          opacity: { value: 1 },
        },
      }),
    [],
  );
  material.uniforms.cellColor.value.set(theme.grid);
  material.uniforms.sectionColor.value.set(theme.gridSection);

  useFrame(() => {
    const { target } = useEditor.getState().camera;
    if (mesh.current) mesh.current.position.set(Math.round(target.x / 5) * 5, 0, Math.round(target.z / 5) * 5);
  });

  if (!showGrid) return null;
  return (
    <mesh ref={mesh} rotation-x={-Math.PI / 2} material={material} renderOrder={-10}>
      <planeGeometry args={[SIZE, SIZE]} />
    </mesh>
  );
}
