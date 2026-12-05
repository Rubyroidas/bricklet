import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  DEFAULT_CAMERA,
  DEFAULT_SETTINGS,
  DEFAULT_STYLE,
  MAX_ZOOM,
  MIN_ZOOM,
  STORAGE_KEY,
  STORAGE_VERSION,
} from '../constants';
import type { CameraState, El, SceneData, Settings, Style, Tool } from '../types';
import { clamp } from '../geometry/math';
import * as hist from './history';
import { cloneElements, deleteFromScene, expandGroups, newId, sanitizeScene } from './ops';
import { createDebouncedStorage, migrate, type PersistedState } from './persistence';
import { sampleScene } from './sample';

export interface EditorState extends SceneData {
  tool: Tool;
  toolLocked: boolean;
  selectedIds: string[];
  /** Element whose text/label is being edited. */
  editingId: string | null;
  hoveredId: string | null;
  currentStyle: Style;
  camera: CameraState;
  settings: Settings;
  helpOpen: boolean;
  history: hist.History;

  setTool: (tool: Tool) => void;
  setToolLocked: (locked: boolean) => void;
  setHovered: (id: string | null) => void;
  setEditing: (id: string | null) => void;
  setHelpOpen: (open: boolean) => void;

  /** Add elements and record a history step. */
  addElements: (els: El[], opts?: { select?: boolean; commit?: boolean }) => void;
  /** Patch elements without recording history (call `commit` when a gesture ends). */
  updateElements: (patches: Record<string, Partial<El>>) => void;
  /** Patch elements and record a history step. */
  patchAndCommit: (patches: Record<string, Partial<El>>) => void;
  deleteElements: (ids: string[]) => void;
  duplicate: (ids: string[], offset?: { x: number; z: number }) => string[];
  replaceScene: (scene: SceneData) => void;
  /** Swap the scene without recording history (used to drop drafts). */
  replaceSceneSilently: (scene: SceneData) => void;
  clearScene: () => void;

  select: (ids: string[], opts?: { additive?: boolean; raw?: boolean }) => void;
  selectAll: () => void;
  group: () => void;
  ungroup: () => void;

  commit: () => void;
  undo: () => void;
  redo: () => void;

  setCamera: (patch: Partial<CameraState>) => void;
  setZoom: (zoom: number) => void;
  rotateView: (dir: 1 | -1) => void;
  setSettings: (patch: Partial<Settings>) => void;
  setCurrentStyle: (patch: Partial<Style>) => void;
}

const initialScene = sampleScene();

const scene = (s: SceneData): SceneData => ({ elements: s.elements, order: s.order });

export const useEditor = create<EditorState>()(
  persist(
    (set, get) => ({
      ...initialScene,
      tool: 'select',
      toolLocked: false,
      selectedIds: [],
      editingId: null,
      hoveredId: null,
      currentStyle: DEFAULT_STYLE,
      camera: DEFAULT_CAMERA,
      settings: DEFAULT_SETTINGS,
      helpOpen: false,
      history: hist.createHistory(initialScene),

      setTool: (tool) => {
        get().setEditing(null);
        set((s) => ({ tool, selectedIds: tool === 'select' ? s.selectedIds : [] }));
      },
      setToolLocked: (toolLocked) => set({ toolLocked }),
      setHovered: (hoveredId) => (get().hoveredId === hoveredId ? undefined : set({ hoveredId })),
      setEditing: (editingId) => {
        const prev = get().editingId;
        if (prev === editingId) return;
        set({ editingId });
        if (!prev) return;
        // Finish the previous edit: drop empty labels, otherwise record the change.
        const s = get();
        const el = s.elements[prev];
        if (!el) return;
        if (el.type === 'text' && !el.text.trim()) {
          if (!s.history.committed.elements[prev]) s.replaceSceneSilently(s.history.committed);
          else s.deleteElements([prev]);
          return;
        }
        s.commit();
      },
      setHelpOpen: (helpOpen) => set({ helpOpen }),

      addElements: (els, opts = {}) => {
        set((s) => {
          const elements = { ...s.elements };
          for (const el of els) elements[el.id] = el;
          return {
            elements,
            order: [...s.order, ...els.map((e) => e.id).filter((id) => !s.elements[id])],
            selectedIds: opts.select === false ? s.selectedIds : els.map((e) => e.id),
          };
        });
        if (opts.commit !== false) get().commit();
      },

      updateElements: (patches) =>
        set((s) => {
          const elements = { ...s.elements };
          let changed = false;
          for (const [id, patch] of Object.entries(patches)) {
            const el = elements[id];
            if (!el) continue;
            elements[id] = { ...el, ...patch } as El;
            changed = true;
          }
          return changed ? { elements } : {};
        }),

      patchAndCommit: (patches) => {
        get().updateElements(patches);
        get().commit();
      },

      deleteElements: (ids) => {
        if (ids.length === 0) return;
        set((s) => ({
          ...deleteFromScene(scene(s), ids),
          selectedIds: s.selectedIds.filter((id) => !ids.includes(id)),
          editingId: s.editingId && ids.includes(s.editingId) ? null : s.editingId,
          hoveredId: null,
        }));
        get().commit();
      },

      duplicate: (ids, offset = { x: 1, z: 1 }) => {
        const s = get();
        const src = s.order.filter((id) => ids.includes(id)).map((id) => s.elements[id]);
        if (src.length === 0) return [];
        const copies = cloneElements(src, s.elements, offset);
        s.addElements(copies);
        return copies.map((c) => c.id);
      },

      replaceScene: (next) => {
        const clean = sanitizeScene(next);
        set({ ...clean, selectedIds: [], editingId: null, hoveredId: null });
        get().commit();
      },

      replaceSceneSilently: (next) =>
        set((s) => ({
          elements: next.elements,
          order: next.order,
          selectedIds: s.selectedIds.filter((id) => next.elements[id]),
          editingId: s.editingId && next.elements[s.editingId] ? s.editingId : null,
          hoveredId: null,
        })),

      clearScene: () => get().replaceScene({ elements: {}, order: [] }),

      select: (ids, opts = {}) =>
        set((s) => {
          const expanded = opts.raw ? ids : expandGroups(ids, s.elements);
          if (!opts.additive) return { selectedIds: expanded };
          const cur = new Set(s.selectedIds);
          const allIn = expanded.every((id) => cur.has(id));
          for (const id of expanded) {
            if (allIn) cur.delete(id);
            else cur.add(id);
          }
          return { selectedIds: [...cur] };
        }),

      selectAll: () => set((s) => ({ selectedIds: [...s.order], tool: 'select' })),

      group: () => {
        const s = get();
        if (s.selectedIds.length < 2) return;
        const g = newId();
        const patches: Record<string, Partial<El>> = {};
        for (const id of s.selectedIds) patches[id] = { groupIds: [...s.elements[id].groupIds, g] };
        s.patchAndCommit(patches);
      },

      ungroup: () => {
        const s = get();
        const patches: Record<string, Partial<El>> = {};
        for (const id of s.selectedIds) {
          const g = s.elements[id].groupIds;
          if (g.length) patches[id] = { groupIds: g.slice(0, -1) };
        }
        if (Object.keys(patches).length) s.patchAndCommit(patches);
      },

      commit: () => set((s) => ({ history: hist.commit(s.history, scene(s)) })),

      undo: () => {
        const s = get();
        const r = hist.undo(s.history, scene(s));
        if (!r) return;
        set({ ...r.scene, history: r.history, selectedIds: s.selectedIds.filter((id) => r.scene.elements[id]), editingId: null });
      },

      redo: () => {
        const s = get();
        const r = hist.redo(s.history, scene(s));
        if (!r) return;
        set({ ...r.scene, history: r.history, selectedIds: s.selectedIds.filter((id) => r.scene.elements[id]), editingId: null });
      },

      setCamera: (patch) => set((s) => ({ camera: { ...s.camera, ...patch } })),
      setZoom: (zoom) => set((s) => ({ camera: { ...s.camera, zoom: clamp(zoom, MIN_ZOOM, MAX_ZOOM) } })),
      rotateView: (dir) => set((s) => ({ camera: { ...s.camera, rotationStep: s.camera.rotationStep + dir } })),
      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      setCurrentStyle: (patch) => set((s) => ({ currentStyle: { ...s.currentStyle, ...patch } })),
    }),
    {
      name: STORAGE_KEY,
      version: STORAGE_VERSION,
      storage: createDebouncedStorage(300),
      partialize: (s): PersistedState => ({
        elements: s.elements,
        order: s.order,
        camera: s.camera,
        currentStyle: s.currentStyle,
        settings: s.settings,
        toolLocked: s.toolLocked,
      }),
      migrate: (persisted, version) => migrate(persisted, version) as unknown as EditorState,
      merge: (persisted, current) => {
        const p = persisted as PersistedState | undefined;
        if (!p) return current;
        const loaded = { elements: p.elements, order: p.order };
        return { ...current, ...p, history: hist.createHistory(loaded) };
      },
    },
  ),
);

/** Non-reactive access for event handlers. */
export const editor = () => useEditor.getState();
