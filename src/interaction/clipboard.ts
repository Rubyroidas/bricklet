import { boundsOf } from '../geometry/bounds';
import { snapVec } from '../geometry/math';
import { GRID_STEP } from '../constants';
import { editor } from '../store/editorStore';
import { cloneElements, isValidElement } from '../store/ops';
import type { El } from '../types';
import { pointerGround } from './useCanvasPointer';

const MIME_TAG = 'blockie/clipboard';

let memoryClipboard: string | null = null;

export function serializeSelection(): string | null {
  const s = editor();
  const els = s.order.filter((id) => s.selectedIds.includes(id)).map((id) => s.elements[id]);
  if (els.length === 0) return null;
  return JSON.stringify({ type: MIME_TAG, elements: els });
}

export function parseClipboard(text: string | null | undefined): El[] | null {
  if (!text) return null;
  try {
    const data = JSON.parse(text) as { type?: string; elements?: unknown[] };
    if (data?.type !== MIME_TAG || !Array.isArray(data.elements)) return null;
    const els = data.elements.filter(isValidElement);
    return els.length ? els : null;
  } catch {
    return null;
  }
}

/** Paste elements, centred on the pointer if it is over the canvas. */
export function pasteElements(els: El[]) {
  const s = editor();
  const byId: Record<string, El> = Object.fromEntries(els.map((e) => [e.id, e]));
  const b = boundsOf(els, { ...s.elements, ...byId });
  let offset = { x: 1, z: 1 };
  if (b && pointerGround.value) {
    const center = { x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2 };
    const target = s.settings.snap ? snapVec(pointerGround.value, GRID_STEP) : pointerGround.value;
    offset = { x: target.x - center.x, z: target.z - center.z };
    if (s.settings.snap) offset = snapVec(offset, GRID_STEP);
  }
  const copies = cloneElements(els, { ...s.elements, ...byId }, offset);
  s.setTool('select');
  s.addElements(copies);
}

let lastPasteEvent = 0;

/** Keyboard fallback: remember the selection even if the browser never fires a `copy` event. */
export function copyFromKeyboard(cut: boolean) {
  const data = serializeSelection();
  if (!data) return;
  memoryClipboard = data;
  void navigator.clipboard?.writeText(data).catch(() => {});
  if (cut) editor().deleteElements(editor().selectedIds);
}

/** Keyboard fallback: paste from memory if no `paste` event arrives shortly after Ctrl+V. */
export function pasteFromKeyboard() {
  const pressedAt = performance.now();
  setTimeout(() => {
    if (lastPasteEvent >= pressedAt) return;
    const els = parseClipboard(memoryClipboard);
    if (els) pasteElements(els);
  }, 60);
}

export function installClipboard(): () => void {
  const isEditable = (t: EventTarget | null) =>
    t instanceof HTMLElement && (t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA');

  const onCopy = (e: ClipboardEvent) => {
    if (isEditable(e.target)) return;
    const data = serializeSelection();
    if (!data) return;
    e.preventDefault();
    e.clipboardData?.setData('text/plain', data);
    memoryClipboard = data;
  };
  const onCut = (e: ClipboardEvent) => {
    if (isEditable(e.target)) return;
    const data = serializeSelection();
    if (!data) return;
    e.preventDefault();
    e.clipboardData?.setData('text/plain', data);
    memoryClipboard = data;
  };
  const onPaste = (e: ClipboardEvent) => {
    if (isEditable(e.target)) return;
    lastPasteEvent = performance.now();
    const text = e.clipboardData?.getData('text/plain') || memoryClipboard;
    const els = parseClipboard(text);
    if (!els) return;
    e.preventDefault();
    pasteElements(els);
  };
  document.addEventListener('copy', onCopy);
  document.addEventListener('cut', onCut);
  document.addEventListener('paste', onPaste);
  return () => {
    document.removeEventListener('copy', onCopy);
    document.removeEventListener('cut', onCut);
    document.removeEventListener('paste', onPaste);
  };
}
