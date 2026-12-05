import type { Camera, Scene, WebGLRenderer } from 'three';

/** Lets DOM event handlers reach the R3F camera, scene and renderer. */
export const three: { camera: Camera | null; scene: Scene | null; gl: WebGLRenderer | null; invalidate: () => void } = {
  camera: null,
  scene: null,
  gl: null,
  invalidate: () => {},
};
