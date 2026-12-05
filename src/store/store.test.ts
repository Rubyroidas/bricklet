import { describe, expect, it } from 'vitest';
import type { El, SceneData } from '../types';
import { createArrow, createSolid, createText } from './factory';
import { commit, createHistory, HISTORY_LIMIT, redo, undo } from './history';
import { cloneElements, deleteFromScene, expandGroups, sanitizeScene } from './ops';
import { normalizePersisted } from './persistence';
import { sampleScene } from './sample';

const sceneOf = (...els: El[]): SceneData => ({
  elements: Object.fromEntries(els.map((e) => [e.id, e])),
  order: els.map((e) => e.id),
});

describe('history', () => {
  it('undoes and redoes committed steps', () => {
    const s0 = sceneOf();
    const s1 = sceneOf(createSolid('box', { x: 0, z: 0 }));
    let h = createHistory(s0);
    h = commit(h, s1);
    const u = undo(h, s1)!;
    expect(u.scene).toBe(s0);
    const r = redo(u.history, u.scene)!;
    expect(r.scene).toBe(s1);
    expect(undo(createHistory(s0), s0)).toBeNull();
  });

  it('ignores commits without changes', () => {
    const s0 = sceneOf();
    const h = createHistory(s0);
    expect(commit(h, s0)).toBe(h);
  });

  it('treats uncommitted changes as a step when undoing', () => {
    const s0 = sceneOf();
    const draft = sceneOf(createSolid('box', { x: 0, z: 0 }));
    const u = undo(createHistory(s0), draft)!;
    expect(u.scene).toBe(s0);
    expect(u.history.future[0]).toBe(draft);
  });

  it('drops the oldest steps past the limit', () => {
    let h = createHistory(sceneOf());
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) h = commit(h, sceneOf(createSolid('box', { x: i, z: 0 })));
    expect(h.past.length).toBe(HISTORY_LIMIT);
  });
});

describe('scene operations', () => {
  it('frees arrows when the block they attach to is deleted', () => {
    const a = createSolid('box', { x: 0, z: 0, w: 2, d: 2 });
    const b = createSolid('box', { x: 10, z: 0, w: 2, d: 2 });
    const arrow = createArrow({
      x: 0,
      z: 0,
      points: [{ x: 0, z: 0 }, { x: 10, z: 0 }],
      startBinding: { elementId: a.id },
      endBinding: { elementId: b.id },
    });
    const next = deleteFromScene(sceneOf(a, b, arrow), [b.id]);
    const freed = next.elements[arrow.id] as typeof arrow;
    expect(freed.endBinding).toBeNull();
    expect(freed.startBinding).toEqual({ elementId: a.id });
    expect(freed.points[1].x).toBeCloseTo(8.85);
    expect(next.order).not.toContain(b.id);
  });

  it('remaps bindings and groups when cloning', () => {
    const a = createSolid('box', { x: 0, z: 0 });
    const b = createSolid('box', { x: 5, z: 0 });
    const arrow = createArrow({
      x: 0,
      z: 0,
      points: [{ x: 0, z: 0 }, { x: 5, z: 0 }],
      startBinding: { elementId: a.id },
      endBinding: { elementId: b.id },
      groupIds: ['g1'],
    });
    const all = sceneOf(a, b, arrow).elements;
    const [ca, carrow] = cloneElements([a, arrow], all, { x: 1, z: 1 }) as [typeof a, typeof arrow];
    expect(ca.id).not.toBe(a.id);
    expect(ca.x).toBe(1);
    expect(carrow.startBinding).toEqual({ elementId: ca.id });
    expect(carrow.endBinding).toBeNull(); // b was not copied
    expect(carrow.groupIds[0]).not.toBe('g1');
  });

  it('expands selections to whole groups', () => {
    const a = createSolid('box', { x: 0, z: 0, groupIds: ['g'] });
    const b = createSolid('box', { x: 1, z: 0, groupIds: ['g'] });
    const c = createSolid('box', { x: 2, z: 0 });
    expect(expandGroups([a.id], sceneOf(a, b, c).elements).sort()).toEqual([a.id, b.id].sort());
  });

  it('removes invalid elements and dangling bindings', () => {
    const a = createSolid('box', { x: 0, z: 0 });
    const arrow = createArrow({ x: 0, z: 0, points: [{ x: 0, z: 0 }, { x: 1, z: 0 }], endBinding: { elementId: 'gone' } });
    const broken = { id: 'bad', type: 'box' } as unknown as El;
    const s = sanitizeScene({ elements: { ...sceneOf(a, arrow).elements, bad: broken }, order: [a.id, arrow.id, 'bad', 'missing'] });
    expect(s.order).toEqual([a.id, arrow.id]);
    expect((s.elements[arrow.id] as typeof arrow).endBinding).toBeNull();
  });
});

describe('persistence', () => {
  it('falls back to defaults for garbage', () => {
    for (const raw of [null, 42, 'x', { elements: 'nope', camera: { zoom: 'big' } }]) {
      const p = normalizePersisted(raw);
      expect(p.order).toEqual([]);
      expect(p.camera.zoom).toBeGreaterThan(0);
      expect(p.settings.snap).toBe(true);
    }
  });

  it('keeps valid saved data and clamps the zoom', () => {
    const scene = sampleScene();
    const p = normalizePersisted({ ...scene, camera: { target: { x: 3, z: 4 }, zoom: 99999, rotationStep: 2 } });
    expect(p.order).toEqual(scene.order);
    expect(p.camera.target).toEqual({ x: 3, z: 4 });
    expect(p.camera.zoom).toBeLessThanOrEqual(400);
    expect(p.camera.rotationStep).toBe(2);
  });

  it('drops labels that were left empty', () => {
    const t = createText({ x: 0, z: 0, text: '  ' });
    const p = normalizePersisted(sceneOf(t));
    expect(p.order).toEqual([]);
  });
});
