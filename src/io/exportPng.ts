import { three } from '../scene/threeBridge';
import { useTransient } from '../store/transientStore';
import { downloadBlob, pngFilename } from './fileIO';

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/** Save the current view as a PNG, with selection outlines and handles hidden. */
export async function exportPng() {
  const gl = three.gl;
  if (!gl) return;
  useTransient.getState().set({ exporting: true });
  await nextFrame();
  await nextFrame();
  const blob = await new Promise<Blob | null>((r) => gl.domElement.toBlob(r, 'image/png'));
  useTransient.getState().set({ exporting: false });
  if (blob) downloadBlob(blob, pngFilename());
}
