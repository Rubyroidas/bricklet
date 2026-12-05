import { DEFAULT_CAMERA, MAX_ZOOM, MIN_ZOOM } from '../constants';
import { elementSamplePoints } from '../geometry/bounds';
import { screenToPlane, viewParams, worldToScreen, zoomAtTarget } from '../geometry/camera';
import { clamp } from '../geometry/math';
import { editor } from '../store/editorStore';

/** Zoom and pan so the given elements (default: everything) fill the view. */
export function fitToContent(ids?: string[]) {
  const s = editor();
  const list = (ids && ids.length ? ids : s.order).map((id) => s.elements[id]).filter(Boolean);
  if (list.length === 0) {
    s.setCamera({ target: DEFAULT_CAMERA.target, zoom: DEFAULT_CAMERA.zoom });
    return;
  }
  const v = viewParams(s.camera, s.settings.tilt);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const el of list) {
    for (const p of elementSamplePoints(el, s.elements)) {
      const q = worldToScreen(p, v);
      x0 = Math.min(x0, q.x);
      y0 = Math.min(y0, q.y);
      x1 = Math.max(x1, q.x);
      y1 = Math.max(y1, q.y);
    }
  }
  const target = screenToPlane((x0 + x1) / 2, (y0 + y1) / 2, v, 0);
  const wPx = Math.max(1, x1 - x0) / v.zoom;
  const hPx = Math.max(1, y1 - y0) / v.zoom;
  const zoom = clamp(Math.min((v.width * 0.75) / wPx, (v.height * 0.7) / hPx), MIN_ZOOM, Math.min(MAX_ZOOM, 140));
  s.setCamera({ target, zoom });
}

/** Zoom around the centre of the view. */
export function zoomBy(factor: number) {
  const s = editor();
  const v = viewParams(s.camera, s.settings.tilt);
  const zoom = clamp(v.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  s.setCamera({ zoom, target: zoomAtTarget(v, v.width / 2, v.height / 2, zoom) });
}

export function resetZoom() {
  const s = editor();
  const v = viewParams(s.camera, s.settings.tilt);
  s.setCamera({ zoom: DEFAULT_CAMERA.zoom, target: zoomAtTarget(v, v.width / 2, v.height / 2, DEFAULT_CAMERA.zoom) });
}
