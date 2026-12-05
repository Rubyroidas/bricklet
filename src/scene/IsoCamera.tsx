import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { azimuthForStep, basis, viewRuntime } from '../geometry/camera';
import { useEditor } from '../store/editorStore';
import { three } from './threeBridge';

const CAMERA_DISTANCE = 500;
const ROTATE_MS = 320;

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/**
 * Drives the orthographic camera from the store: isometric angle, pan target, zoom and
 * animated 90° rotation. Also aims the key light so faces keep consistent shading.
 */
export function IsoCamera() {
  const { camera, size, scene, gl, invalidate } = useThree();
  const light = useRef<THREE.DirectionalLight>(null);
  const tween = useRef<{ from: number; to: number; start: number } | null>(null);
  const lastStep = useRef<number | null>(null);

  useEffect(() => {
    three.camera = camera;
    three.scene = scene;
    three.gl = gl;
    three.invalidate = invalidate;
  }, [camera, scene, gl, invalidate]);

  useEffect(() => {
    viewRuntime.width = size.width;
    viewRuntime.height = size.height;
  }, [size.width, size.height]);

  useFrame(() => {
    const { camera: cam, settings } = useEditor.getState();
    const targetAz = azimuthForStep(cam.rotationStep);

    if (lastStep.current === null) {
      lastStep.current = cam.rotationStep;
      viewRuntime.azimuth = targetAz;
    } else if (lastStep.current !== cam.rotationStep) {
      lastStep.current = cam.rotationStep;
      tween.current = { from: viewRuntime.azimuth, to: targetAz, start: performance.now() };
    }
    if (tween.current) {
      const t = Math.min(1, (performance.now() - tween.current.start) / ROTATE_MS);
      viewRuntime.azimuth = tween.current.from + (tween.current.to - tween.current.from) * easeInOut(t);
      if (t >= 1) tween.current = null;
    }

    const { back, right, up } = basis(viewRuntime.azimuth, settings.tilt);
    const target = new THREE.Vector3(cam.target.x, 0, cam.target.z);
    camera.position.set(
      target.x + back.x * CAMERA_DISTANCE,
      back.y * CAMERA_DISTANCE,
      target.z + back.z * CAMERA_DISTANCE,
    );
    camera.up.set(up.x, up.y, up.z);
    camera.lookAt(target);
    const ortho = camera as THREE.OrthographicCamera;
    if (ortho.zoom !== cam.zoom || ortho.near !== 1) {
      ortho.zoom = cam.zoom;
      ortho.near = 1;
      ortho.far = CAMERA_DISTANCE * 4;
      ortho.updateProjectionMatrix();
    }

    // Key light from screen top-left, above: top face brightest, left face mid, right face darkest.
    if (light.current) {
      light.current.position.set(
        target.x - right.x * 0.55 + back.x * 0.35,
        1,
        target.z - right.z * 0.55 + back.z * 0.35,
      );
      light.current.target.position.copy(target);
      light.current.target.updateMatrixWorld();
    }
  });

  return (
    <>
      <ambientLight intensity={2.3} />
      <directionalLight ref={light} intensity={1.25} />
    </>
  );
}
