import { nanoid } from 'nanoid';
import { isSolid, type ArrowElement, type El, type SceneData, type Vec2 } from '../types';
import { resolveArrow } from '../geometry/bindings';

export const newId = () => nanoid(10);

/** Replace a bound arrow end with its current resolved position, removing the binding. */
export function freezeEnd(arrow: ArrowElement, elements: Record<string, El>, which: 'start' | 'end'): ArrowElement {
  const resolved = resolveArrow(arrow, elements);
  const idx = which === 'start' ? 0 : resolved.length - 1;
  const p = resolved[idx];
  const points = arrow.points.slice();
  points[which === 'start' ? 0 : points.length - 1] = { x: p.x - arrow.x, z: p.z - arrow.z };
  return {
    ...arrow,
    points,
    [which === 'start' ? 'startBinding' : 'endBinding']: null,
  };
}

/** Delete elements. Arrows bound to deleted solids keep their ends where they were. */
export function deleteFromScene(scene: SceneData, ids: Iterable<string>): SceneData {
  const del = new Set(ids);
  const elements: Record<string, El> = {};
  for (const id of scene.order) {
    if (del.has(id)) continue;
    let el = scene.elements[id];
    if (!el) continue;
    if (el.type === 'arrow') {
      if (el.startBinding && del.has(el.startBinding.elementId)) el = freezeEnd(el, scene.elements, 'start');
      if (el.type === 'arrow' && el.endBinding && del.has(el.endBinding.elementId))
        el = freezeEnd(el, scene.elements, 'end');
    }
    elements[id] = el;
  }
  return { elements, order: scene.order.filter((id) => !del.has(id)) };
}

/**
 * Copy elements with fresh ids, moved by `offset`. Bindings to elements inside the copied set are
 * remapped; bindings to elements outside it are frozen at their current position.
 */
export function cloneElements(els: El[], all: Record<string, El>, offset: Vec2): El[] {
  const idMap = new Map<string, string>();
  for (const el of els) idMap.set(el.id, newId());
  const groupMap = new Map<string, string>();
  const mapGroup = (g: string) => {
    if (!groupMap.has(g)) groupMap.set(g, newId());
    return groupMap.get(g)!;
  };
  return els.map((src) => {
    let el: El = structuredClone(src);
    if (el.type === 'arrow') {
      for (const which of ['start', 'end'] as const) {
        const b = which === 'start' ? el.startBinding : el.endBinding;
        if (!b) continue;
        if (idMap.has(b.elementId)) {
          el = { ...el, [which + 'Binding']: { elementId: idMap.get(b.elementId)! } } as ArrowElement;
        } else if (el.type === 'arrow') {
          el = freezeEnd(el, all, which);
        }
      }
    }
    return {
      ...el,
      id: idMap.get(src.id)!,
      x: el.x + offset.x,
      z: el.z + offset.z,
      groupIds: el.groupIds.map(mapGroup),
    } as El;
  });
}

/** Expand a selection so that picking one member of a group selects the whole (outermost) group. */
export function expandGroups(ids: string[], elements: Record<string, El>): string[] {
  const groups = new Set<string>();
  for (const id of ids) {
    const g = elements[id]?.groupIds;
    if (g && g.length) groups.add(g[g.length - 1]);
  }
  if (groups.size === 0) return ids;
  const out = new Set(ids);
  for (const el of Object.values(elements)) {
    const g = el.groupIds;
    if (g.length && groups.has(g[g.length - 1])) out.add(el.id);
  }
  return [...out];
}

/** Arrows that reference any of the given element ids. */
export function arrowsBoundTo(elements: Record<string, El>, ids: Set<string>): ArrowElement[] {
  const out: ArrowElement[] = [];
  for (const el of Object.values(elements)) {
    if (el.type !== 'arrow') continue;
    if ((el.startBinding && ids.has(el.startBinding.elementId)) || (el.endBinding && ids.has(el.endBinding.elementId)))
      out.push(el);
  }
  return out;
}

/** Drop bindings that point at missing or non-solid elements; keep order and elements consistent. */
export function sanitizeScene(scene: SceneData): SceneData {
  const elements: Record<string, El> = {};
  const order: string[] = [];
  const seen = new Set<string>();
  for (const id of scene.order) {
    const el = scene.elements[id];
    if (!el || seen.has(id) || !isValidElement(el)) continue;
    seen.add(id);
    order.push(id);
    elements[id] = el;
  }
  for (const id of order) {
    const el = elements[id];
    if (el.type !== 'arrow') continue;
    const ok = (b: { elementId: string } | null) => (b && isSolid(elements[b.elementId]) ? b : null);
    elements[id] = { ...el, startBinding: ok(el.startBinding), endBinding: ok(el.endBinding) };
  }
  return { elements, order };
}

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

export function isValidElement(el: unknown): el is El {
  if (!el || typeof el !== 'object') return false;
  const e = el as Record<string, unknown>;
  if (typeof e.id !== 'string' || typeof e.type !== 'string') return false;
  if (!num(e.x) || !num(e.z) || !num(e.elevation) || !num(e.rotation)) return false;
  if (!Array.isArray(e.groupIds) || !e.style || typeof e.style !== 'object') return false;
  switch (e.type) {
    case 'box':
    case 'cylinder':
    case 'pyramid':
    case 'sphere':
    case 'platform':
      return num(e.w) && num(e.d) && num(e.h) && typeof e.label === 'string';
    case 'arrow':
    case 'freehand':
      return Array.isArray(e.points) && e.points.every((p) => p && num(p.x) && num(p.z));
    case 'text':
      return typeof e.text === 'string';
    default:
      return false;
  }
}
