import { useEffect, type RefObject } from 'react';
import { DEFAULT_SIZES, GRID_STEP, MAX_ZOOM, MIN_ZOOM } from '../constants';
import { footprintProbes, stackHeightAt } from '../geometry/bindings';
import { elementSamplePoints } from '../geometry/bounds';
import {
  panTarget,
  pixelsPerHeight,
  screenToPlane,
  viewParams,
  worldToScreen,
  zoomAtTarget,
  type ViewParams,
} from '../geometry/camera';
import { clamp, dist, rotate, snap, snapVec, sub } from '../geometry/math';
import { editor } from '../store/editorStore';
import { createArrow, createFreehand, createSolid, createText } from '../store/factory';
import { freezeEnd } from '../store/ops';
import { useTransient } from '../store/transientStore';
import { isSolid, isSolidType, type ArrowElement, type El, type SolidElement, type SolidType, type Vec2 } from '../types';
import type { Handle } from './handles';
import { pickAt, raycastSolids } from './picking';

type Gesture =
  | { type: 'pan'; lastX: number; lastY: number }
  | { type: 'marquee'; x0: number; y0: number; additive: boolean; base: string[] }
  | {
      type: 'move';
      startGround: Vec2;
      planeY: number;
      primaryId: string;
      ids: string[];
      origins: Map<string, { x: number; z: number; elevation: number }>;
      started: boolean;
      duplicate: boolean;
      sx: number;
      sy: number;
    }
  | { type: 'resize'; handle: Handle; el0: SolidElement }
  | { type: 'height'; el0: SolidElement; sy: number }
  | { type: 'rotate'; el0: SolidElement }
  | { type: 'point'; arrowId: string; index: number }
  | { type: 'midpoint'; arrowId: string; index: number; sx: number; sy: number }
  | { type: 'drawSolid'; id: string; kind: SolidType; start: Vec2; planeY: number; dragged: boolean }
  | { type: 'drawArrow'; id: string; planeY: number; startBound: string | null; sx: number; sy: number }
  | { type: 'drawFreehand'; id: string; planeY: number };

/** Last pointer position on the ground, used to paste at the cursor. */
export const pointerGround: { value: Vec2 | null } = { value: null };

const ctrlOf = (e: { ctrlKey: boolean; metaKey: boolean }) => e.ctrlKey || e.metaKey;

function view(): ViewParams {
  const s = editor();
  return viewParams(s.camera, s.settings.tilt);
}

function local(e: { clientX: number; clientY: number }, el: HTMLElement) {
  const r = el.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

const shouldSnap = (e: { ctrlKey: boolean; metaKey: boolean }) => editor().settings.snap && !ctrlOf(e);

function finishDrawing(id: string) {
  const s = editor();
  s.commit();
  if (!s.toolLocked) s.setTool('select');
  s.select([id], { raw: true });
}

/** New elevations for moved solids so they rest on whatever is under them. */
function stackMoved(
  elements: Record<string, El>,
  order: string[],
  ids: string[],
  next: Record<string, Partial<El>>,
  origins: Map<string, { elevation: number }>,
) {
  const moving = ids.filter((id) => isSolid(elements[id]));
  moving.sort((a, b) => origins.get(a)!.elevation - origins.get(b)!.elevation);
  const temp: Record<string, El> = { ...elements };
  const unplaced = new Set(moving);
  for (const id of ids) if (next[id]) temp[id] = { ...temp[id], ...next[id] } as El;
  for (const id of moving) {
    unplaced.delete(id);
    const el = temp[id] as SolidElement;
    const exclude = new Set([...unplaced, id]);
    const elevation = stackHeightAt(temp, order, footprintProbes(el), exclude);
    next[id] = { ...next[id], elevation };
    temp[id] = { ...el, elevation };
  }
}

export function useCanvasPointer(ref: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    let gesture: Gesture | null = null;
    const transient = useTransient.getState;

    // ---------- hover ----------
    const updateHover = (sx: number, sy: number) => {
      const s = editor();
      const t = transient();
      if (s.tool === 'hand' || t.spaceDown) {
        t.set({ cursor: 'grab', hoverHandle: null });
        s.setHovered(null);
        return;
      }
      if (s.tool === 'select') {
        const p = pickAt(sx, sy, { handles: true });
        if (p.kind === 'handle') {
          const h = p.handle;
          const cursor =
            h.kind === 'height' ? 'ns-resize' : h.kind === 'rotate' ? 'grab' : h.kind === 'resize' ? 'crosshair' : 'pointer';
          t.set({ cursor, hoverHandle: h.key });
          s.setHovered(null);
          return;
        }
        t.set({ cursor: p.kind === 'element' ? 'move' : 'default', hoverHandle: null });
        s.setHovered(p.kind === 'element' ? p.id : null);
        return;
      }
      if (s.tool === 'arrow') {
        const hit = raycastSolids(sx, sy, view());
        s.setHovered(hit ? hit.id : null);
      } else {
        s.setHovered(null);
      }
      t.set({ cursor: 'crosshair', hoverHandle: null });
    };

    // ---------- pointer down ----------
    const fromOverlay = (e: Event) => (e.target as HTMLElement | null)?.closest?.('.text-editor') != null;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 2 || fromOverlay(e)) return;
      // Stop the browser from moving focus to <body>, which would steal it from the label editor.
      e.preventDefault();
      const { x: sx, y: sy } = local(e, host);
      const s = editor();
      const v = view();
      if (s.editingId) s.setEditing(null);
      host.setPointerCapture(e.pointerId);
      (document.activeElement as HTMLElement | null)?.blur?.();

      if (e.button === 1 || s.tool === 'hand' || transient().spaceDown) {
        gesture = { type: 'pan', lastX: e.clientX, lastY: e.clientY };
        transient().set({ cursor: 'grabbing' });
        return;
      }

      if (s.tool === 'select') {
        const p = pickAt(sx, sy, { handles: true });
        if (p.kind === 'handle') {
          const h = p.handle;
          const el = s.elements[h.elementId];
          if (h.kind === 'resize' && isSolid(el)) gesture = { type: 'resize', handle: h, el0: el };
          else if (h.kind === 'height' && isSolid(el)) gesture = { type: 'height', el0: el, sy };
          else if (h.kind === 'rotate' && isSolid(el)) gesture = { type: 'rotate', el0: el };
          else if (h.kind === 'point') gesture = { type: 'point', arrowId: h.elementId, index: h.index! };
          else if (h.kind === 'midpoint') gesture = { type: 'midpoint', arrowId: h.elementId, index: h.index!, sx, sy };
          return;
        }
        if (p.kind === 'element') {
          if (e.shiftKey) s.select([p.id], { additive: true });
          else if (!s.selectedIds.includes(p.id)) s.select([p.id]);
          const ids = editor().selectedIds.filter((id) => !editor().elements[id]?.locked);
          if (!ids.includes(p.id)) return;
          const el = s.elements[p.id];
          const planeY = p.point ? p.point.y : el.elevation;
          const origins = new Map(ids.map((id) => {
            const x = editor().elements[id];
            return [id, { x: x.x, z: x.z, elevation: x.elevation }];
          }));
          gesture = {
            type: 'move',
            startGround: screenToPlane(sx, sy, v, planeY),
            planeY,
            primaryId: p.id,
            ids,
            origins,
            started: false,
            duplicate: e.altKey,
            sx,
            sy,
          };
          return;
        }
        if (!e.shiftKey) s.select([]);
        gesture = { type: 'marquee', x0: sx, y0: sy, additive: e.shiftKey, base: editor().selectedIds };
        return;
      }

      // Drawing tools: draw on top of the block under the pointer if there is one.
      const hit = raycastSolids(sx, sy, v);
      const planeY = hit?.topY ?? 0;
      const ground = screenToPlane(sx, sy, v, planeY);
      const g = shouldSnap(e) ? snapVec(ground, GRID_STEP) : ground;

      if (isSolidType(s.tool)) {
        const kind = s.tool;
        const [w, d, h] = DEFAULT_SIZES[kind];
        const el = createSolid(
          kind,
          { x: g.x, z: g.z, w, d, h: kind === 'platform' || kind === 'sphere' ? h : Math.max(0.25, h), elevation: planeY },
          s.currentStyle,
        );
        s.addElements([el], { commit: false });
        gesture = { type: 'drawSolid', id: el.id, kind, start: g, planeY, dragged: false };
        return;
      }

      if (s.tool === 'arrow') {
        const startEl = hit ? (s.elements[hit.id] as SolidElement) : null;
        const p0 = startEl ? { x: startEl.x, z: startEl.z } : screenToPlane(sx, sy, v, 0);
        const arrowStart = startEl || !shouldSnap(e) ? p0 : snapVec(p0, GRID_STEP);
        const el = createArrow(
          {
            x: arrowStart.x,
            z: arrowStart.z,
            points: [{ x: 0, z: 0 }, { x: 0, z: 0 }],
            startBinding: startEl ? { elementId: startEl.id } : null,
            elevation: 0,
          },
          { ...s.currentStyle, stroke: s.currentStyle.stroke },
        );
        s.addElements([el], { commit: false, select: false });
        gesture = { type: 'drawArrow', id: el.id, planeY: 0, startBound: startEl?.id ?? null, sx, sy };
        return;
      }

      if (s.tool === 'freehand') {
        const el = createFreehand({ x: ground.x, z: ground.z, points: [{ x: 0, z: 0 }], elevation: planeY }, s.currentStyle);
        s.addElements([el], { commit: false, select: false });
        gesture = { type: 'drawFreehand', id: el.id, planeY };
        return;
      }

      if (s.tool === 'text') {
        const el = createText(
          { x: g.x, z: g.z, elevation: planeY, text: '' },
          { ...s.currentStyle, fill: '#fdf6ec', stroke: s.currentStyle.stroke },
        );
        s.addElements([el], { commit: false });
        if (!s.toolLocked) s.setTool('select');
        s.select([el.id], { raw: true });
        s.setEditing(el.id);
        gesture = null;
      }
    };

    // ---------- pointer move ----------
    const onPointerMove = (e: PointerEvent) => {
      const { x: sx, y: sy } = local(e, host);
      const v = view();
      pointerGround.value = screenToPlane(sx, sy, v, 0);
      if (!gesture) {
        if (e.buttons === 0) updateHover(sx, sy);
        return;
      }
      const s = editor();
      const g = gesture;

      switch (g.type) {
        case 'pan': {
          s.setCamera({ target: panTarget(v, e.clientX - g.lastX, e.clientY - g.lastY) });
          g.lastX = e.clientX;
          g.lastY = e.clientY;
          return;
        }
        case 'marquee': {
          const rect = { x0: g.x0, y0: g.y0, x1: sx, y1: sy };
          transient().set({ marquee: rect });
          const lx = Math.min(rect.x0, rect.x1);
          const hx = Math.max(rect.x0, rect.x1);
          const ly = Math.min(rect.y0, rect.y1);
          const hy = Math.max(rect.y0, rect.y1);
          const inside = s.order.filter((id) => {
            const pts = elementSamplePoints(s.elements[id], s.elements).map((p) => worldToScreen(p, v));
            return pts.length > 0 && pts.every((p) => p.x >= lx && p.x <= hx && p.y >= ly && p.y <= hy);
          });
          s.select(g.additive ? [...new Set([...g.base, ...inside])] : inside);
          return;
        }
        case 'move': {
          if (!g.started) {
            if (Math.hypot(sx - g.sx, sy - g.sy) < 3) return;
            g.started = true;
            if (g.duplicate) {
              // Alt+drag: leave the originals in place and drag fresh copies.
              const copies = s.duplicate(g.ids, { x: 0, z: 0 });
              const primaryIdx = g.ids.indexOf(g.primaryId);
              g.ids = copies;
              g.primaryId = copies[primaryIdx];
              g.origins = new Map(copies.map((id) => {
                const c = editor().elements[id];
                return [id, { x: c.x, z: c.z, elevation: c.elevation }];
              }));
            }
            // Arrows moved without the blocks they attach to come loose.
            const moving = new Set(g.ids);
            const patches: Record<string, Partial<El>> = {};
            for (const id of g.ids) {
              let el = editor().elements[id];
              if (el.type !== 'arrow') continue;
              if (el.startBinding && !moving.has(el.startBinding.elementId)) el = freezeEnd(el, editor().elements, 'start');
              if (el.type === 'arrow' && el.endBinding && !moving.has(el.endBinding.elementId))
                el = freezeEnd(el, editor().elements, 'end');
              patches[id] = el;
            }
            if (Object.keys(patches).length) s.updateElements(patches);
          }
          const cur = screenToPlane(sx, sy, v, g.planeY);
          let delta = sub(cur, g.startGround);
          const o = g.origins.get(g.primaryId)!;
          if (shouldSnap(e)) {
            const target = snapVec({ x: o.x + delta.x, z: o.z + delta.z }, GRID_STEP);
            delta = sub(target, o);
          }
          const next: Record<string, Partial<El>> = {};
          for (const id of g.ids) {
            const oo = g.origins.get(id)!;
            next[id] = { x: oo.x + delta.x, z: oo.z + delta.z };
          }
          const st = editor();
          if (st.settings.autoStack) stackMoved(st.elements, st.order, g.ids, next, g.origins);
          s.updateElements(next);
          return;
        }
        case 'resize': {
          const el0 = g.el0;
          const { sx: hx = 0, sz: hz = 0 } = g.handle;
          const cur = screenToPlane(sx, sy, v, el0.elevation + el0.h);
          const p = rotate(sub(cur, el0), -el0.rotation);
          const ax = (-hx * el0.w) / 2;
          const az = (-hz * el0.d) / 2;
          const doSnap = shouldSnap(e);
          const minSize = 0.2;
          const fit = (val: number) => (doSnap ? Math.max(GRID_STEP, snap(val, GRID_STEP)) : Math.max(minSize, val));
          let w = hx !== 0 ? fit((p.x - ax) * hx) : el0.w;
          let d = hz !== 0 ? fit((p.z - az) * hz) : el0.d;
          if (e.shiftKey && hx !== 0 && hz !== 0) {
            const k = Math.max(w / el0.w, d / el0.d);
            w = el0.w * k;
            d = el0.d * k;
          }
          const centerLocal = { x: hx !== 0 ? ax + (hx * w) / 2 : 0, z: hz !== 0 ? az + (hz * d) / 2 : 0 };
          const c = rotate(centerLocal, el0.rotation);
          s.updateElements({ [el0.id]: { w, d, x: el0.x + c.x, z: el0.z + c.z } });
          return;
        }
        case 'height': {
          const dh = -(sy - g.sy) / pixelsPerHeight(v);
          let h = Math.max(0.05, g.el0.h + dh);
          if (shouldSnap(e)) h = Math.max(0.25, snap(h, 0.25));
          s.updateElements({ [g.el0.id]: { h } });
          return;
        }
        case 'rotate': {
          const cur = screenToPlane(sx, sy, v, g.el0.elevation + g.el0.h);
          const d = sub(cur, g.el0);
          let a = Math.atan2(-d.x, -d.z);
          if (shouldSnap(e)) a = snap(a, Math.PI / 12);
          s.updateElements({ [g.el0.id]: { rotation: a } });
          return;
        }
        case 'midpoint': {
          if (Math.hypot(sx - g.sx, sy - g.sy) < 3) return;
          const arrow = s.elements[g.arrowId] as ArrowElement;
          const cur = screenToPlane(sx, sy, v, arrow.elevation);
          const points = arrow.points.slice();
          points.splice(g.index + 1, 0, { x: cur.x - arrow.x, z: cur.z - arrow.z });
          s.updateElements({ [arrow.id]: { points } });
          gesture = { type: 'point', arrowId: arrow.id, index: g.index + 1 };
          return;
        }
        case 'point': {
          const arrow = s.elements[g.arrowId] as ArrowElement | undefined;
          if (!arrow) return;
          const isEnd = g.index === 0 || g.index === arrow.points.length - 1;
          const points = arrow.points.slice();
          if (isEnd) {
            const hit = raycastSolids(sx, sy, v);
            const which = g.index === 0 ? 'startBinding' : 'endBinding';
            const other = g.index === 0 ? arrow.endBinding : arrow.startBinding;
            if (hit && hit.id !== other?.elementId) {
              const target = s.elements[hit.id] as SolidElement;
              points[g.index] = { x: target.x - arrow.x, z: target.z - arrow.z };
              transient().set({ bindTarget: hit.id });
              s.updateElements({ [arrow.id]: { points, [which]: { elementId: hit.id } } as Partial<ArrowElement> });
              return;
            }
            transient().set({ bindTarget: null });
            let cur = screenToPlane(sx, sy, v, arrow.elevation);
            if (shouldSnap(e)) cur = snapVec(cur, GRID_STEP);
            points[g.index] = { x: cur.x - arrow.x, z: cur.z - arrow.z };
            s.updateElements({ [arrow.id]: { points, [which]: null } as Partial<ArrowElement> });
            return;
          }
          let cur = screenToPlane(sx, sy, v, arrow.elevation);
          if (shouldSnap(e)) cur = snapVec(cur, GRID_STEP);
          points[g.index] = { x: cur.x - arrow.x, z: cur.z - arrow.z };
          s.updateElements({ [arrow.id]: { points } });
          return;
        }
        case 'drawSolid': {
          let cur = screenToPlane(sx, sy, v, g.planeY);
          if (shouldSnap(e)) cur = snapVec(cur, GRID_STEP);
          if (!g.dragged && dist(cur, g.start) < 0.25) return;
          g.dragged = true;
          let w = Math.max(GRID_STEP / 2, Math.abs(cur.x - g.start.x));
          let d = Math.max(GRID_STEP / 2, Math.abs(cur.z - g.start.z));
          if (e.shiftKey || g.kind === 'sphere') w = d = Math.max(w, d);
          const cx = g.start.x + (Math.sign(cur.x - g.start.x) || 1) * (w / 2);
          const cz = g.start.z + (Math.sign(cur.z - g.start.z) || 1) * (d / 2);
          const patch: Partial<SolidElement> = { x: cx, z: cz, w, d };
          if (g.kind === 'sphere') patch.h = w;
          s.updateElements({ [g.id]: patch });
          return;
        }
        case 'drawArrow': {
          const arrow = s.elements[g.id] as ArrowElement;
          const hit = raycastSolids(sx, sy, v);
          const points = arrow.points.slice();
          if (hit && hit.id !== g.startBound) {
            const target = s.elements[hit.id] as SolidElement;
            points[points.length - 1] = { x: target.x - arrow.x, z: target.z - arrow.z };
            transient().set({ bindTarget: hit.id });
            s.updateElements({ [g.id]: { points, endBinding: { elementId: hit.id } } as Partial<ArrowElement> });
          } else {
            let cur = screenToPlane(sx, sy, v, g.planeY);
            if (shouldSnap(e)) cur = snapVec(cur, GRID_STEP);
            points[points.length - 1] = { x: cur.x - arrow.x, z: cur.z - arrow.z };
            transient().set({ bindTarget: null });
            s.updateElements({ [g.id]: { points, endBinding: null } as Partial<ArrowElement> });
          }
          return;
        }
        case 'drawFreehand': {
          const el = s.elements[g.id];
          if (el.type !== 'freehand') return;
          const cur = screenToPlane(sx, sy, v, g.planeY);
          const rel = { x: cur.x - el.x, z: cur.z - el.z };
          const last = el.points[el.points.length - 1];
          if (dist(rel, last) < 3 / v.zoom) return;
          s.updateElements({ [g.id]: { points: [...el.points, rel] } });
          return;
        }
      }
    };

    // ---------- pointer up ----------
    const onPointerUp = (e: PointerEvent) => {
      if (host.hasPointerCapture(e.pointerId)) host.releasePointerCapture(e.pointerId);
      const g = gesture;
      gesture = null;
      transient().set({ marquee: null, bindTarget: null });
      if (!g) return;
      const s = editor();
      switch (g.type) {
        case 'pan':
          transient().set({ cursor: s.tool === 'hand' || transient().spaceDown ? 'grab' : 'default' });
          return;
        case 'marquee':
          return;
        case 'move':
          if (!g.started && !e.shiftKey) {
            // Plain click on an element inside a multi-selection selects just that one.
            if (s.selectedIds.length > 1) s.select([g.primaryId]);
          }
          s.commit();
          return;
        case 'drawSolid':
          finishDrawing(g.id);
          return;
        case 'drawArrow': {
          const arrow = s.elements[g.id] as ArrowElement;
          const { x: sx, y: sy } = local(e, host);
          const tiny = Math.hypot(sx - g.sx, sy - g.sy) < 6;
          if (tiny && !arrow.endBinding) {
            revertDraft();
            return;
          }
          finishDrawing(g.id);
          return;
        }
        case 'drawFreehand': {
          const el = s.elements[g.id];
          if (el?.type === 'freehand' && el.points.length < 2) {
            revertDraft();
            return;
          }
          s.commit();
          if (!s.toolLocked) s.setTool('select');
          s.select([g.id], { raw: true });
          return;
        }
        default:
          s.commit();
      }
    };

    // Drop an uncommitted draft by going back to the last committed scene.
    const revertDraft = () => {
      const s = editor();
      s.replaceSceneSilently(s.history.committed);
    };

    // ---------- double click ----------
    const onDoubleClick = (e: MouseEvent) => {
      if (fromOverlay(e)) return;
      const s = editor();
      if (s.tool !== 'select') return;
      const { x: sx, y: sy } = local(e, host);
      const p = pickAt(sx, sy);
      if (p.kind === 'element') {
        const el = s.elements[p.id];
        if (isSolid(el) || el.type === 'text') {
          s.select([p.id], { raw: true });
          s.setEditing(p.id);
        }
        return;
      }
      if (p.kind === 'none') {
        const v = view();
        const ground = screenToPlane(sx, sy, v, 0);
        const g = shouldSnap(e) ? snapVec(ground, GRID_STEP) : ground;
        const el = createText({ x: g.x, z: g.z, text: '' }, { ...s.currentStyle, fill: '#fdf6ec' });
        s.addElements([el], { commit: false });
        s.setEditing(el.id);
      }
    };

    // ---------- wheel: pan, ctrl/pinch: zoom ----------
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = editor();
      const v = view();
      if (ctrlOf(e)) {
        const { x: sx, y: sy } = local(e, host);
        const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0025));
        const zoom = clamp(v.zoom * factor, MIN_ZOOM, MAX_ZOOM);
        s.setCamera({ zoom, target: zoomAtTarget(v, sx, sy, zoom) });
        return;
      }
      const scaleBy = e.deltaMode === 1 ? 16 : 1;
      const dx = (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * scaleBy;
      const dy = (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * scaleBy;
      s.setCamera({ target: panTarget(v, -dx, -dy) });
    };

    const onLeave = () => {
      if (!gesture) editor().setHovered(null);
    };

    host.addEventListener('pointerdown', onPointerDown);
    host.addEventListener('pointermove', onPointerMove);
    host.addEventListener('pointerup', onPointerUp);
    host.addEventListener('pointercancel', onPointerUp);
    host.addEventListener('pointerleave', onLeave);
    host.addEventListener('dblclick', onDoubleClick);
    host.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerup', onPointerUp);
      host.removeEventListener('pointercancel', onPointerUp);
      host.removeEventListener('pointerleave', onLeave);
      host.removeEventListener('dblclick', onDoubleClick);
      host.removeEventListener('wheel', onWheel);
    };
  }, [ref]);
}
