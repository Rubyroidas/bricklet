import { useEffect } from 'react';
import { TOOLS } from '../constants';
import { editor } from '../store/editorStore';
import { useTransient } from '../store/transientStore';
import { isSolid, type El } from '../types';
import { copyFromKeyboard, installClipboard, pasteFromKeyboard } from './clipboard';
import { fitToContent, resetZoom, zoomBy } from './viewActions';

const isEditable = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');

/** Move the selection along the screen axes, so arrow keys match what you see in any rotation. */
function nudge(key: string, step: number) {
  const s = editor();
  const ids = s.selectedIds.filter((id) => !s.elements[id]?.locked);
  if (ids.length === 0) return;
  // Screen directions in world space for the current 90° step.
  const az = Math.PI / 4 + (s.camera.rotationStep * Math.PI) / 2;
  const right = { x: Math.cos(az), z: -Math.sin(az) };
  const away = { x: -Math.sin(az), z: -Math.cos(az) };
  // In an isometric view the grid axes run diagonally on screen: Up/Down follow the "/" diagonal
  // and Left/Right the "\\" diagonal, so nudges stay on the grid.
  const axes = [
    { x: 1, z: 0 },
    { x: -1, z: 0 },
    { x: 0, z: 1 },
    { x: 0, z: -1 },
  ];
  const dot = (p: { x: number; z: number }, q: { x: number; z: number }) => p.x * q.x + p.z * q.z;
  const best = (score: (v: { x: number; z: number }) => number) =>
    axes.reduce((b, v) => (score(v) > score(b) ? v : b), axes[0]);
  const up = best((v) => dot(v, away) + 0.01 * dot(v, right));
  const r = best((v) => dot(v, right) - 0.01 * dot(v, away));
  const dir =
    key === 'ArrowRight' ? r : key === 'ArrowLeft' ? { x: -r.x, z: -r.z } : key === 'ArrowUp' ? up : { x: -up.x, z: -up.z };
  const patches: Record<string, Partial<El>> = {};
  for (const id of ids) {
    const el = s.elements[id];
    patches[id] = { x: el.x + dir.x * step, z: el.z + dir.z * step };
  }
  s.patchAndCommit(patches);
}

export function useKeyboard() {
  useEffect(() => {
    const uninstallClipboard = installClipboard();

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditable(e.target)) return;
      const s = editor();
      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key;
      const lower = key.toLowerCase();

      if (key === ' ') {
        e.preventDefault();
        if (!useTransient.getState().spaceDown) useTransient.getState().set({ spaceDown: true, cursor: 'grab' });
        return;
      }

      if (ctrl) {
        if (lower === 'c' || lower === 'x') {
          // Not prevented, so the native copy/cut event still fills the system clipboard.
          copyFromKeyboard(lower === 'x');
        } else if (lower === 'v') {
          pasteFromKeyboard();
        } else if (lower === 'z') {
          e.preventDefault();
          if (e.shiftKey) s.redo();
          else s.undo();
        } else if (lower === 'y') {
          e.preventDefault();
          s.redo();
        } else if (lower === 'a') {
          e.preventDefault();
          s.selectAll();
        } else if (lower === 'd') {
          e.preventDefault();
          if (s.selectedIds.length) s.duplicate(s.selectedIds);
        } else if (lower === 'g') {
          e.preventDefault();
          if (e.shiftKey) s.ungroup();
          else s.group();
        } else if (key === '0') {
          e.preventDefault();
          resetZoom();
        } else if (key === '=' || key === '+') {
          e.preventDefault();
          zoomBy(1.2);
        } else if (key === '-') {
          e.preventDefault();
          zoomBy(1 / 1.2);
        }
        return;
      }
      if (e.altKey) return;

      if (e.shiftKey && (e.code === 'Digit1' || key === '!')) {
        e.preventDefault();
        fitToContent();
        return;
      }
      if (e.shiftKey && (e.code === 'Digit2' || key === '@')) {
        e.preventDefault();
        fitToContent(s.selectedIds);
        return;
      }

      switch (key) {
        case 'Escape':
          if (s.editingId) s.setEditing(null);
          else if (s.selectedIds.length) s.select([]);
          else s.setTool('select');
          return;
        case 'Delete':
        case 'Backspace':
          e.preventDefault();
          s.deleteElements(s.selectedIds);
          return;
        case 'Enter': {
          if (s.selectedIds.length !== 1) return;
          const el = s.elements[s.selectedIds[0]];
          if (isSolid(el) || el?.type === 'text') {
            e.preventDefault();
            s.setEditing(el.id);
          }
          return;
        }
        case 'ArrowUp':
        case 'ArrowDown':
        case 'ArrowLeft':
        case 'ArrowRight':
          e.preventDefault();
          nudge(key, e.shiftKey ? 0.1 : 1);
          return;
        case 'PageUp':
        case 'PageDown': {
          e.preventDefault();
          const d = key === 'PageUp' ? 0.25 : -0.25;
          const patches: Record<string, Partial<El>> = {};
          for (const id of s.selectedIds) patches[id] = { elevation: Math.max(0, s.elements[id].elevation + d) };
          s.patchAndCommit(patches);
          return;
        }
        case '?':
          s.setHelpOpen(!s.helpOpen);
          return;
      }

      if (e.shiftKey) return;
      if (lower === 'q') return s.rotateView(-1);
      if (lower === 'e') return s.rotateView(1);
      if (lower === 'l') return s.setToolLocked(!s.toolLocked);
      const tool = TOOLS.find((t) => t.key === lower || t.num === key);
      if (tool) s.setTool(tool.tool);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        const s = editor();
        useTransient.getState().set({ spaceDown: false, cursor: s.tool === 'hand' ? 'grab' : 'default' });
      }
    };
    const onBlur = () => useTransient.getState().set({ spaceDown: false });

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      uninstallClipboard();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);
}
