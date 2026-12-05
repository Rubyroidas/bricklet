import type { SceneData } from '../types';

export const HISTORY_LIMIT = 100;

export interface History {
  past: SceneData[];
  future: SceneData[];
  /** The scene as of the last commit; the baseline the next commit is compared with. */
  committed: SceneData;
}

export const createHistory = (scene: SceneData): History => ({ past: [], future: [], committed: scene });

const same = (a: SceneData, b: SceneData) => a.elements === b.elements && a.order === b.order;

/** Record `current` as a new history step if it differs from the last committed scene. */
export function commit(h: History, current: SceneData): History {
  if (same(h.committed, current)) return h;
  const past = [...h.past, h.committed];
  if (past.length > HISTORY_LIMIT) past.splice(0, past.length - HISTORY_LIMIT);
  return { past, future: [], committed: current };
}

export function undo(h: History, current: SceneData): { history: History; scene: SceneData } | null {
  // Uncommitted changes are treated as a step of their own.
  const base = commit(h, current);
  if (base.past.length === 0) return null;
  const scene = base.past[base.past.length - 1];
  return {
    scene,
    history: { past: base.past.slice(0, -1), future: [base.committed, ...base.future], committed: scene },
  };
}

export function redo(h: History, current: SceneData): { history: History; scene: SceneData } | null {
  if (h.future.length === 0 || !same(h.committed, current)) return null;
  const scene = h.future[0];
  return { scene, history: { past: [...h.past, h.committed], future: h.future.slice(1), committed: scene } };
}
