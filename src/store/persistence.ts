import type { PersistStorage, StorageValue } from 'zustand/middleware';
import { DEFAULT_CAMERA, DEFAULT_SETTINGS, DEFAULT_STYLE, MAX_ZOOM, MIN_ZOOM } from '../constants';
import type { CameraState, El, Settings, Style } from '../types';
import { clamp } from '../geometry/math';
import { sanitizeScene } from './ops';

export interface PersistedState {
  elements: Record<string, El>;
  order: string[];
  camera: CameraState;
  currentStyle: Style;
  settings: Settings;
  toolLocked: boolean;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Turn anything read from storage into a valid persisted state, falling back to defaults. */
export function normalizePersisted(raw: unknown): PersistedState {
  const s = isObj(raw) ? raw : {};
  const rawElements = isObj(s.elements) ? (s.elements as Record<string, El>) : {};
  const scene = sanitizeScene({
    elements: rawElements,
    order: Array.isArray(s.order)
      ? (s.order.filter((x) => typeof x === 'string') as string[]).filter((id) => {
          // Labels left empty (e.g. the tab closed mid-edit) are dropped.
          const el = rawElements[id];
          return !(el && el.type === 'text' && typeof el.text === 'string' && !el.text.trim());
        })
      : [],
  });
  const cam = isObj(s.camera) ? s.camera : {};
  const target = isObj(cam.target) ? cam.target : {};
  const camera: CameraState = {
    target: {
      x: typeof target.x === 'number' && Number.isFinite(target.x) ? target.x : DEFAULT_CAMERA.target.x,
      z: typeof target.z === 'number' && Number.isFinite(target.z) ? target.z : DEFAULT_CAMERA.target.z,
    },
    zoom: typeof cam.zoom === 'number' && Number.isFinite(cam.zoom) ? clamp(cam.zoom, MIN_ZOOM, MAX_ZOOM) : DEFAULT_CAMERA.zoom,
    rotationStep: typeof cam.rotationStep === 'number' && Number.isInteger(cam.rotationStep) ? cam.rotationStep : 0,
  };
  return {
    ...scene,
    camera,
    currentStyle: { ...DEFAULT_STYLE, ...(isObj(s.currentStyle) ? (s.currentStyle as Partial<Style>) : {}) },
    settings: { ...DEFAULT_SETTINGS, ...(isObj(s.settings) ? (s.settings as Partial<Settings>) : {}) },
    toolLocked: s.toolLocked === true,
  };
}

/** Upgrade data saved by older versions. Version 1 is the first, so there is nothing to do yet. */
export function migrate(persisted: unknown, _version: number): PersistedState {
  return normalizePersisted(persisted);
}

/**
 * localStorage-backed storage that tolerates corrupt data and debounces writes, so dragging
 * a block does not serialize the whole scene on every frame.
 */
export function createDebouncedStorage(delay = 300): PersistStorage<PersistedState> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: { name: string; value: StorageValue<PersistedState> } | null = null;

  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!pending) return;
    try {
      localStorage.setItem(pending.name, JSON.stringify(pending.value));
    } catch (err) {
      console.warn('[blockie] could not save to localStorage', err);
    }
    pending = null;
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
  }

  return {
    getItem: (name) => {
      try {
        const raw = localStorage.getItem(name);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as StorageValue<unknown>;
        if (!isObj(parsed)) return null;
        return { state: normalizePersisted(parsed.state), version: typeof parsed.version === 'number' ? parsed.version : 0 };
      } catch (err) {
        console.warn('[blockie] saved data is unreadable, starting with an empty scene', err);
        return null;
      }
    },
    setItem: (name, value) => {
      pending = { name, value };
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, delay);
    },
    removeItem: (name) => {
      pending = null;
      localStorage.removeItem(name);
    },
  };
}
