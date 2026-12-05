import { editor } from '../store/editorStore';
import { sanitizeScene } from '../store/ops';
import type { El, SceneData } from '../types';

export const FILE_TYPE = 'blockie';
export const FILE_VERSION = 1;

const stamp = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
};

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function serializeScene(scene: SceneData): string {
  return JSON.stringify(
    { type: FILE_TYPE, version: FILE_VERSION, elements: scene.order.map((id) => scene.elements[id]) },
    null,
    2,
  );
}

/** Parse a saved file. Accepts the element array format written by `serializeScene`. */
export function parseSceneFile(text: string): SceneData {
  const data = JSON.parse(text) as { type?: string; elements?: El[] };
  if (data?.type !== FILE_TYPE || !Array.isArray(data.elements)) throw new Error('Not a Blockie file');
  const elements: Record<string, El> = {};
  const order: string[] = [];
  for (const el of data.elements) {
    if (!el || typeof el.id !== 'string') continue;
    elements[el.id] = el;
    order.push(el.id);
  }
  return sanitizeScene({ elements, order });
}

export function saveToFile() {
  const s = editor();
  downloadBlob(new Blob([serializeScene(s)], { type: 'application/json' }), `blockie-${stamp()}.blockie.json`);
}

export function openFromFile(): Promise<SceneData | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,.blockie.json,application/json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      try {
        resolve(parseSceneFile(await file.text()));
      } catch (err) {
        reject(err);
      }
    };
    input.click();
  });
}

export const pngFilename = () => `blockie-${stamp()}.png`;
